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

test('an email that did not arrive shows as a problem, never as sent', async ({ page }) => {
  await db.doc('emails/problem').set({ kind: 'quote', area: 'sales', to: 'gone@example.test', subject: 'Test quote', state: 'bounced', reason: 'Unknown mailbox', relatedType: 'bookings', relatedId: 'demo1', createdAt: new Date() });
  await db.doc('emails/handed').set({ kind: 'booking_received', area: 'sales', to: 'guest@example.test', subject: 'Test receipt', state: 'accepted', relatedType: 'bookings', relatedId: 'demo1', createdAt: new Date() });
  await logInAdmin(page);
  await page.goto('/admin/#emails');
  const list = page.getByRole('group', { name: 'Emails' });
  await expect(list).toContainText('Did not arrive');
  await expect(list).not.toContainText('Test receipt');
  await page.goto('/admin/#bookings/demo1');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Handed over');
  await expect(dialog).toContainText('Unknown mailbox');
  await page.goto('/admin/#automation');
  await expect(page.getByText('Email (SendGrid): not connected')).toBeVisible();
  await expect(page.getByText(/Missing settings: SENDGRID_API_KEY, ADMIN_EMAIL, MAIL_FROM/)).toBeVisible();
  for (const id of ['problem', 'handed']) await db.doc(`emails/${id}`).delete();
});

test('care: a WhatsApp conversation is recorded honestly, assigned and resolved', async ({ page }) => {
  await db.doc('customers/care1').set({ name: 'Otto Trial', email: '', phone: '+254700333444', phoneDigits: '254700333444', tags: [], source: 'phone', notes: '' });
  await as(page, 'sales');
  await go(page, 'care');
  await page.getByRole('button', { name: /Templates/ }).click();
  await page.getByRole('button', { name: 'Add starter templates' }).click();
  await expect(page.getByRole('button', { name: 'First reply', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve: Quote follow-up' })).toHaveCount(0); // only managers
  await as2(page, 'manager');
  await go(page, 'care');
  await page.getByRole('button', { name: /Templates/ }).click();
  await page.getByRole('button', { name: 'Approve: Quote follow-up' }).click();
  await expect(page.getByText('Template approved.')).toBeVisible();
  await as2(page, 'sales');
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
  await page.getByLabel('Message', { exact: true }).fill('Prefers calls in the evening');
  await page.getByRole('button', { name: 'Save as staff note' }).click();
  await expect(page.getByRole('group', { name: 'Messages' })).toContainText('Staff note, not sent');
  await page.getByRole('button', { name: 'Ask a manager' }).click();
  await dialog(page).getByLabel('What do they need to decide?').fill('A discount for ten people');
  await dialog(page).getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByText('With a manager:')).toBeVisible();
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
  // The supplier answers a request for information on a private page.
  await dialog(page).getByRole('button', { name: 'Ask for information' }).click();
  await dialog(page).getByLabel('What do you need?').fill('Please send your operating licence.');
  await dialog(page).getByRole('button', { name: 'Create request' }).click();
  const link = await dialog(page).getByLabel('Private link for this supplier').inputValue();
  const outside = await page.context().newPage();
  await outside.goto(new URL(link).pathname + new URL(link).hash);
  await expect(outside.locator('#request-message')).toHaveText('Please send your operating licence.');
  await outside.locator('#document-files').setInputFiles({ name: 'licence.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await outside.locator('#kind-0').selectOption('licence');
  await outside.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(outside.locator('#sent-documents')).toContainText('Received, not checked yet');
  await outside.close();
  await dialog(page).getByRole('button', { name: 'Accept licence.pdf' }).click();
  await dialog(page).getByLabel('Expiry date on the document').fill('2099-01-01');
  await dialog(page).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect.poll(async () => (await find('supplierDocuments', 'fileName', 'licence.pdf')).status).toBe('accepted');
  await dialog(page).getByRole('button', { name: 'Mark verified' }).click();
  await dialog(page).getByRole('button', { name: 'Make active' }).click();
  await expect.poll(async () => (await find('suppliers', 'name', 'Trial Drivers')).status).toBe('active');
  await dialog(page).getByRole('button', { name: 'Close' }).first().click();
  await page.getByRole('button', { name: 'Export these' }).click();
  await dialog(page).getByLabel('Why do you need it?').fill('Partner contact list');
  const [file] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Download' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^wild-safari-suppliers-.*\.csv$/);

  await as2(page, 'sales');
  await go(page, 'bookings/demo1');
  await dialog(page).getByRole('button', { name: 'Request a supplier' }).click();
  await dialog(page).getByLabel('Active supplier').selectOption({ label: 'Trial Drivers (Transport company)' });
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
  await dialog(page).getByRole('button', { name: 'Publish', exact: true }).click();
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
  await expect(page.getByRole('region', { name: 'Week 8' }).getByRole('button')).toHaveCount(8);
  await page.getByRole('button', { name: 'How a safari request works' }).click();
  await dialog(page).getByLabel('Owner').selectOption({ label: 'Demo marketing' });
  await dialog(page).getByLabel('Caption or text').fill('A trial caption that replaces the starter text.');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Content saved.')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Bring back' })).toHaveCount(1); // the version it replaced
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
  await expect(page.getByRole('row', { name: /Plan with confidence/ })).toContainText(/1 of \d+/);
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

test('customer: a quote is sent, accepted, confirmed, changed and prepared', async ({ page }) => {
  await db.doc('bookings/journey').set({
    type: 'quote', reference: 'WST-JOURNEY1', packageId: 'package-kenya-big-five', packageTitle: 'Kenya Big Five Safari', customer: { name: 'Nia Trial', email: 'nia@example.test', phone: '+254700777888' },
    guests: 2, startDate: '2027-08-01', endDate: '2027-08-05', roomType: 'lodge', specialRequests: '', totalPrice: null, status: 'pending', createdAt: new Date(), notifications: { customer: 'not_configured' },
  });
  await as(page, 'sales');
  await go(page, 'bookings/journey');
  await dialog(page).getByRole('button', { name: 'Send quote' }).click();
  await dialog(page).getByLabel('Total for the group (USD)').fill('3400');
  await dialog(page).getByLabel('Message').fill('Two rooms at the lodge.');
  await dialog(page).getByRole('button', { name: 'Send quote' }).click();
  const link = new URL(await dialog(page).getByLabel('Private link for this customer').inputValue());

  const customer = await page.context().browser().newPage();
  await customer.route('https://www.gstatic.com/firebasejs/**', (route) => route.fulfill({ path: require('path').join(require('./setup').SDK_CACHE, ...new URL(route.request().url()).pathname.split('/').slice(2)), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await customer.goto(`http://127.0.0.1:5200/trip.html#journey.wrong-key`);
  await expect(customer.getByRole('alert')).toContainText('This link is not valid');
  await customer.goto('about:blank');
  await customer.goto(`http://127.0.0.1:5200${link.pathname}${link.hash}`);
  await expect(customer.locator('#trip')).toContainText('$3,400');
  await customer.getByRole('button', { name: 'Accept quote' }).click();
  await expect(customer.locator('.field-error')).toBeVisible();
  await customer.locator('#terms').check();
  await customer.getByRole('button', { name: 'Accept quote' }).click();
  await expect(customer.locator('#trip')).toContainText('You accepted this quote.');
  await expect(customer.locator('.badge')).toHaveText('Awaiting confirmation');

  await dialog(page).getByRole('button', { name: 'Confirm', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Booking confirmed.')).toBeVisible();
  await customer.reload();
  await expect(customer.locator('.badge')).toHaveText('Confirmed');
  await customer.getByLabel('Diet, health or access needs (optional)').first().fill('Vegetarian');
  await customer.getByRole('button', { name: 'Save travellers' }).click();
  await expect(customer.locator('.field-error')).toContainText('Add the name of this traveller');
  await customer.getByLabel('Full name').first().fill('Nia Trial');
  await customer.getByRole('button', { name: 'Save travellers' }).click();
  await expect(customer.getByText('Travellers saved.')).toBeVisible();
  await customer.getByText('Ask for a change', { exact: true }).click();
  await customer.getByLabel('What would you like to change?').fill('One more person please');
  await customer.getByLabel('Travellers (optional)').fill('3');
  await customer.getByRole('button', { name: 'Send request' }).click();
  await expect(customer.locator('#trip')).toContainText('We are looking at it');

  await expect(dialog(page)).toContainText('One more person please');
  await expect(dialog(page)).toContainText('Vegetarian');
  await dialog(page).getByRole('button', { name: 'Agree and change' }).click();
  await expect(dialog(page).getByLabel('Travellers')).toHaveValue('3');
  await dialog(page).getByLabel('New total (USD)').fill('5100');
  await dialog(page).getByLabel('What changed').fill('Added one traveller');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await db.doc('bookings/journey').get()).data()).toMatchObject({ guests: 3, totalPrice: 5100, changeRequest: { status: 'approved' } });

  await as2(page, 'operations');
  await go(page, 'bookings/journey');
  await expect(dialog(page).getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByLabel('Meeting point').fill('Hotel lobby');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await customer.reload();
  await expect(customer.locator('#trip')).toContainText('Hotel lobby');

  await as2(page, 'sales');
  await go(page, 'bookings/journey');
  await dialog(page).getByRole('button', { name: "Customer's private link" }).click();
  await dialog(page).getByRole('button', { name: 'Replace link' }).click();
  await dialog(page).getByRole('button', { name: 'Replace link' }).click();
  await expect(page.getByText('The old link no longer works.')).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole('alert')).toContainText('This link is not valid');
  await customer.close();
});

test('manager: duplicates are merged, content waits for approval, and reports open', async ({ page }) => {
  const person = (over) => ({ name: 'Ida Double', tags: [], source: 'phone', notes: '', createdAt: new Date(), ...over });
  await db.doc('customers/dup1').set(person({ email: 'ida@example.test', phone: '', phoneDigits: '' }));
  await db.doc('customers/dup2').set(person({ email: '', phone: '+254700999000', phoneDigits: '254700999000', createdAt: new Date(Date.now() + 1000) }));
  await db.doc('leads/dup').set({ title: 'Second lead', customerId: 'dup2', customerName: 'Ida Double', stage: 'new', source: 'phone', createdAt: new Date() });
  await db.doc('settings/automation').set({ contentApproval: true }, { merge: true });
  await as(page, 'content');
  await go(page, 'faqs');
  await page.getByRole('button', { name: 'Add current questions' }).click();
  await page.getByRole('button', { name: 'What should I pack?' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Publish', exact: true })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Sent to the managers for review.')).toBeVisible();

  await as2(page, 'manager');
  await expect(page.getByRole('link', { name: /Notifications, \d+ new/ })).toBeVisible();
  await go(page, 'publishing');
  await page.getByRole('button', { name: 'What should I pack?' }).or(page.getByRole('link', { name: 'What should I pack?' })).click();
  await dialog(page).getByRole('button', { name: 'Approve and publish' }).click();
  await expect(page.getByText('Published on the website.')).toBeVisible();
  const site = await page.context().newPage();
  await site.goto('/faq.html');
  await expect(site.locator('#faq-list details')).toHaveCount(1);
  await site.close();

  await go(page, 'customers');
  await page.getByRole('listitem').filter({ hasText: 'Ida Double' }).getByRole('button', { name: 'Compare' }).click();
  await dialog(page).getByRole('button', { name: 'Merge into the chosen profile' }).click();
  await expect.poll(async () => (await db.doc('leads/dup').get()).data().customerId).toBe('dup1');
  expect((await db.doc('customers/dup2').get()).exists).toBe(false);
  await go(page, 'reports');
  await expect(page.getByRole('heading', { name: 'Where leads come from' })).toBeVisible();
  await expect(menu(page).getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await db.doc('settings/automation').delete();
  await db.recursiveDelete(db.collection('faqs'));
  for (const path of ['customers/dup1', 'leads/dup']) await db.doc(path).delete();
});
