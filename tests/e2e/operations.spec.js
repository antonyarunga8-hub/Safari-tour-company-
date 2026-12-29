/** Complete workflows through the portal and website, one per business area. */
const { test, expect, db, logInAdmin } = require('./helpers');

const as = (page, role) => logInAdmin(page, `${role}@example.test`);
const go = async (page, hash) => { await page.goto(`/admin/#${hash}`); await expect(page.getByText('Loading...')).toHaveCount(0); };
const menu = (page) => page.getByRole('navigation', { name: 'Pages' });
const dialog = (page) => page.getByRole('dialog').last();
const find = async (collection, field, value) => { const [d] = (await db.collection(collection).where(field, '==', value).get()).docs; return d && { id: d.id, ...d.data() }; };

test.describe.configure({ timeout: 300000 });

test('each role sees only its own pages', async ({ page }) => {
  await as(page, 'suppliers');
  await expect(menu(page).getByRole('link', { name: 'Suppliers' })).toBeVisible();
  for (const name of ['Customers', 'Campaigns', 'Pages', 'Settings', 'Automation', /Bookings/]) await expect(menu(page).getByRole('link', { name, exact: true })).toHaveCount(0);
  await go(page, 'customers');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');
});

test('sales: a website message becomes a lead that is contacted, followed up and won', async ({ page }) => {
  await page.goto('/contact.html?utm_source=instagram&utm_campaign=plan-test');
  await page.locator('#inquiry-name').fill('Lena Trial');
  await page.locator('#inquiry-email').fill('lena@example.test');
  await page.locator('#inquiry-phone').fill('0700 111 222');
  await page.locator('#inquiry-subject').selectOption('custom');
  await page.locator('#inquiry-message').fill('Could you plan a quiet week in Amboseli?');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.getByText('Message received')).toBeVisible();

  await as(page, 'sales');
  await go(page, 'leads');
  await page.getByLabel('Search leads').fill('Lena');
  await page.getByRole('button', { name: 'Custom safari' }).click();
  await expect(dialog(page)).toContainText('Campaign: plan-test');
  await expect(dialog(page)).toContainText('Could you plan a quiet week');
  await dialog(page).getByRole('button', { name: 'Record a contact' }).click();
  await dialog(page).getByLabel('What was said or agreed').fill('Called Lena. Wants July.');
  await dialog(page).getByLabel('Next follow-up').fill('2027-03-01');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Contact recorded.')).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Stage: Contacted' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Lost', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Keep as it is' }).click();
  await dialog(page).getByRole('button', { name: 'Won', exact: true }).click();
  await expect(dialog(page).getByRole('heading', { name: 'Stage: Won' })).toBeVisible();
  const lead = await find('leads', 'customerName', 'Lena Trial');
  expect([lead.stage, lead.nextFollowUp, lead.campaign]).toEqual(['won', '2027-03-01', 'plan-test']);

  await go(page, 'customers');
  await page.getByRole('button', { name: 'Lena Trial' }).click();
  await expect(dialog(page)).toContainText('Called Lena. Wants July.');
  await dialog(page).getByLabel('Country').fill('Kenya');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Customer saved.')).toBeVisible();
  expect((await find('customers', 'email', 'lena@example.test')).country).toBe('Kenya');
});

test('care: a WhatsApp conversation is recorded honestly, assigned and resolved', async ({ page }) => {
  await db.doc('customers/care1').set({ name: 'Otto Trial', email: '', phone: '+254700333444', phoneDigits: '254700333444', tags: [], source: 'phone', notes: '' });
  await as(page, 'sales');
  await go(page, 'care');
  await page.getByRole('button', { name: /Templates/ }).click();
  await page.getByRole('button', { name: 'Add starter templates' }).click();
  await expect(page.getByRole('button', { name: 'First reply', exact: true })).toBeVisible();
  await go(page, 'care/new:care1');
  await expect(page.getByText('Sending from here is not connected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send now' })).toHaveCount(0);
  await page.getByLabel('Start from a template').selectOption({ label: 'Quote follow-up' });
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue(/Hello Otto/);
  await expect(page.getByRole('button', { name: 'I sent this' })).toBeDisabled();
  await expect(page.getByText('Fill in {date} first.')).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('Hello Otto, how can we help?');
  await expect(page.getByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/254700333444\?text=Hello%20Otto/);
  await page.getByRole('button', { name: 'I sent this' }).click();
  await expect(page.getByRole('group', { name: 'Messages' })).toContainText('Recorded by staff');
  await page.getByLabel('Assigned to').selectOption({ label: 'Demo sales' });
  await expect.poll(async () => (await db.doc('conversations/wa_254700333444').get()).data().assigneeUid).toBe('demo-sales');
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('resolved');
  await expect.poll(async () => (await db.doc('conversations/wa_254700333444').get()).data().status).toBe('resolved');
});

test('suppliers: an application is checked, verified, activated and used for a trip', async ({ page }) => {
  await page.goto('/partners.html');
  await page.getByRole('button', { name: 'Send Application' }).click();
  await expect(page.locator('#partner-name')).toBeFocused();
  for (const [id, value] of Object.entries({ name: 'Trial Drivers', contactName: 'Sam Trial', email: 'sam@example.test', phone: '+254700555666', country: 'Kenya', location: 'Nairobi', services: 'Two safari vehicles with drivers.' })) await page.locator(`#partner-${id}`).fill(value);
  await page.locator('#partner-type').selectOption('transport');
  await page.locator('#partner-consent').check();
  await page.getByRole('button', { name: 'Send Application' }).click();
  await expect(page.getByText('This is not an approval yet.')).toBeVisible();

  await as(page, 'suppliers');
  await go(page, 'suppliers');
  await page.getByRole('button', { name: 'Trial Drivers' }).click();
  await dialog(page).getByRole('button', { name: 'Start review' }).click();
  await dialog(page).getByRole('button', { name: 'Mark verified' }).click();
  await expect(page.getByText('Finish these onboarding steps first')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss message' }).click();
  for (const step of [/registration/, /licence seen/, /certificate/, /references/, /Agreement/, /Rates agreed/]) {
    await dialog(page).getByRole('checkbox', { name: step }).click();
    await expect(dialog(page).getByRole('checkbox', { name: step })).toBeChecked();
    await expect(dialog(page).getByRole('checkbox', { name: step })).toBeEnabled();
  }
  await dialog(page).getByLabel('Licence expiry').fill('2099-01-01');
  await dialog(page).getByLabel('Insurance expiry').fill('2099-01-01');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Supplier saved.')).toBeVisible();
  await dialog(page).locator('input[type=file]').setInputFiles({ name: 'licence.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await expect(dialog(page).getByRole('button', { name: /licence\.pdf/ })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Mark verified' }).click();
  await dialog(page).getByRole('button', { name: 'Make active' }).click();
  await expect.poll(async () => (await find('suppliers', 'name', 'Trial Drivers')).status).toBe('active');

  await as2(page, 'sales');
  await go(page, 'bookings/demo1');
  await dialog(page).getByRole('button', { name: 'Request a supplier' }).click();
  await dialog(page).getByLabel('Active supplier').selectOption({ label: 'Trial Drivers (Transport)' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await dialog(page).getByRole('button', { name: 'Trial Drivers: Confirmed' }).click();
  await expect.poll(async () => (await find('bookingServices', 'supplierName', 'Trial Drivers'))?.status).toBe('confirmed');
});

/** Changes to another person in the same browser. */
const as2 = async (page, role) => {
  await page.goto('/admin/#dashboard');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Password')).toBeVisible();
  await as(page, role);
};

test('website: destinations, page text and contact details appear on the site', async ({ page }) => {
  await page.goto('/destinations.html');
  await expect(page.locator('#destinations-grid .card')).toHaveCount(6);
  await as(page, 'content');
  await go(page, 'destinations');
  await page.getByRole('button', { name: 'Add starter drafts' }).click();
  await page.getByRole('button', { name: 'Amboseli', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published on the website.')).toBeVisible();
  await go(page, 'pages/about');
  await dialog(page).getByLabel('Heading', { exact: true }).fill('Who We Are');
  await dialog(page).getByLabel('Text', { exact: true }).fill('## A trial heading\n\n<script>window.__xss=1</script> **Bold** text.');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await dialog(page).getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published on the website.')).toBeVisible();

  await page.goto('/destinations.html');
  await expect(page.locator('#destinations-grid .card')).toHaveCount(1);
  await page.getByRole('link', { name: 'Amboseli', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Amboseli');
  await expect(page.locator('#destination-packages')).toContainText('Amboseli Elephant Safari');
  await expect(page).toHaveTitle(/Amboseli Safaris, Kenya/);
  await page.goto('/destination.html?slug=serengeti');
  await expect(page.getByText('We could not find this destination.')).toBeVisible();
  await page.goto('/about.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Who We Are');
  await expect(page.getByRole('heading', { name: 'A trial heading' })).toBeVisible();
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();

  await as2(page, 'admin');
  await go(page, 'settings');
  await page.getByLabel('Phone number', { exact: true }).fill('+254 711 000 111');
  await page.getByLabel('Instagram page').fill('https://example.test/safari');
  await page.getByRole('button', { name: 'Save contact details' }).click();
  await expect(page.getByText('Contact details saved.')).toBeVisible();
  await page.goto('/contact.html');
  await expect(page.locator('main a[href="tel:+254711000111"]')).toHaveText('+254 711 000 111');
  await expect(page.locator('[data-social="instagram"]')).toBeVisible();
  await db.recursiveDelete(db.collection('destinations'));
  for (const path of ['pages/about', 'settings/site']) await db.doc(path).delete();
});

test('marketing: the eight-week plan is reviewed, approved, published and reported', async ({ page }) => {
  await as(page, 'marketing');
  await go(page, 'calendar');
  await page.getByRole('button', { name: 'Add 8-week plan' }).click();
  await dialog(page).getByRole('button', { name: 'Add drafts' }).click();
  await expect(page.getByRole('region', { name: 'Week 8' }).getByRole('button')).toHaveCount(5);
  await page.getByRole('button', { name: 'How a safari request works' }).click();
  await dialog(page).getByLabel('Owner').selectOption({ label: 'Demo marketing' });
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Content saved.')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Send for review' }).click();
  await expect(dialog(page)).toContainText('In review');
  await expect(dialog(page).getByRole('button', { name: 'Approve' })).toHaveCount(0);

  await as2(page, 'marketing_lead');
  await go(page, 'calendar');
  await page.getByRole('button', { name: 'How a safari request works' }).click();
  await dialog(page).getByRole('button', { name: 'Approve' }).click();
  await dialog(page).getByRole('button', { name: 'Mark as published' }).click();
  await dialog(page).getByRole('button', { name: 'Mark published' }).click();
  await expect(page.getByText('Add the address of the live post')).toBeVisible();
  await dialog(page).getByLabel('Address of the live post').fill('https://example.test/p/1');
  await dialog(page).getByRole('button', { name: 'Mark published' }).click();
  await dialog(page).getByRole('button', { name: 'Enter results' }).click();
  await dialog(page).getByLabel('Reach').fill('120');
  await dialog(page).getByRole('button', { name: 'Save results' }).click();
  await expect(page.getByText('Results saved.')).toBeVisible();
  await go(page, 'campaigns');
  await expect(page.getByRole('row', { name: /Plan with confidence/ })).toContainText('1 of 10');
  await expect(page.getByRole('row', { name: /Plan with confidence/ })).toContainText('120');
});

test('company: access, tasks and automation work together', async ({ page }) => {
  await logInAdmin(page);
  await go(page, 'team');
  await page.getByRole('button', { name: 'Add a team member' }).click();
  await dialog(page).getByLabel('Email address').fill('customer@example.test');
  await dialog(page).getByRole('checkbox', { name: 'Supplier manager' }).check();
  await dialog(page).getByRole('button', { name: 'Save access' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Customer' })).toBeVisible();
  await go(page, 'tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  await dialog(page).getByLabel('What needs to be done').fill('Trial task');
  await dialog(page).getByLabel('Team', { exact: true }).selectOption('suppliers');
  await dialog(page).getByLabel('Assigned to').selectOption({ label: 'Demo Customer' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await find('tasks', 'title', 'Trial task'))?.assigneeEmail).toBe('not_configured');
  await go(page, 'automation');
  await expect(page.getByText('Email (SendGrid): not connected')).toBeVisible();
  await page.getByLabel('Days to answer a new request').fill('2');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Automation settings saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByText(/run by hand/)).toBeVisible();

  await as2(page, 'customer');
  await go(page, 'tasks');
  await page.getByRole('button', { name: 'Mark done: Trial task' }).click();
  await expect.poll(async () => (await find('tasks', 'title', 'Trial task')).status).toBe('done');
  await db.doc('staff/demo-customer').delete();
  await require('firebase-admin').auth().setCustomUserClaims('demo-customer', {});
});
