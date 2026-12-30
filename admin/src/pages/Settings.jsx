import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { useSetting } from '../hooks/useData';
import { saveKesRate, saveRecord, setAdminRole } from '../lib/api';
import { formatDateTime } from '../lib/format';
import ExportButton from '../components/ExportButton';
import { Fields, useRecordForm } from '../components/records';
import { Button, Field, Panel, useFeedback } from '../components/ui';

const CONTACT = [
  { name: 'phoneDisplay', label: 'Phone number', type: 'tel', maxLength: 20 }, { name: 'whatsapp', label: 'WhatsApp number', type: 'tel', maxLength: 20, hint: 'With country code.' },
  { name: 'email', label: 'Public email address', type: 'email', maxLength: 254 }, { name: 'address', label: 'Office address', type: 'textarea', rows: 2, maxLength: 300 },
  ...['Facebook', 'Instagram', 'LinkedIn', 'X', 'TikTok', 'YouTube'].map((label) => ({ name: label.toLowerCase(), label: `${label} page`, type: 'url', maxLength: 300, hint: 'Full address. Leave empty to hide the icon.' })),
  { name: 'announcement', label: 'Announcement at the top of every page', maxLength: 200, wide: true, hint: 'Leave empty to show nothing.' },
];
function ContactDetails({ saved }) {
  const { run, busy } = useFeedback();
  const { form, set, save, changed } = useRecordForm('siteSettings', CONTACT, { id: 'site', ...saved });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => save(), 'Contact details saved. The website shows them now.'); }}>
      <Fields fields={CONTACT} form={form} set={set} />
      <Button type="submit" variant="primary" disabled={busy || !changed}>Save contact details</Button>
    </form>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const { run, confirm, busy } = useFeedback();
  const [settings, setSettings] = useState(null);
  const [rate, setRate] = useState('');
  const [email, setEmail] = useState('');
  const site = useSetting('site');
  const finance = useSetting('finance');
  const social = useSetting('social');

  useEffect(() => onSnapshot(doc(db, 'settings', 'public'), (snap) => {
    setSettings(snap.data() || {});
    setRate(snap.data()?.usdToKes || '');
  }, console.error), []);

  const access = (grant) => confirm({
    title: grant ? 'Give administrator access?' : 'Remove administrator access?',
    message: grant ? `${email} will be able to see customer details and change everything in this portal.` : `${email} will lose access to this portal within an hour.`,
    button: grant ? 'Give access' : 'Remove access',
    variant: grant ? 'primary' : 'danger',
    success: grant ? `${email} is now an administrator.` : `${email} is no longer an administrator.`,
    action: async () => { await setAdminRole(email, grant); setEmail(''); },
  });

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <Panel className="p-5 space-y-4 lg:col-span-2">
        <h2 className="font-bold">Contact details on the website</h2>
        <p className="text-sm text-stone-700">Empty fields keep what the website shows now.</p>
        {site ? <ContactDetails key={JSON.stringify(site)} saved={site} /> : <p>Loading...</p>}
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Kenya shilling estimate</h2>
        <p className="text-sm text-stone-700">When set, safari pages show an approximate price in KES beside the US dollar price. Leave it empty to show dollars only.</p>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => saveKesRate(rate === '' ? null : Number(rate)), 'Exchange rate saved.'); }}>
          <Field label="KES for 1 USD" className="flex-1">{(p) => <input {...p} type="number" min="0.01" max="9999" step="0.01" disabled={!settings} value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
          <Button type="submit" variant="primary" disabled={busy || !settings}>Save</Button>
        </form>
        {settings?.updatedAt && <p className="text-xs text-stone-600">Last changed {formatDateTime(settings.updatedAt)}.</p>}
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Administrators</h2>
        <p className="text-sm text-stone-700">The person needs an account on the website with a verified email address. You cannot remove your own access. To give someone only part of the portal, use the <a className="underline text-safari-800" href="#team">Team page</a>.</p>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); access(true); }}>
          <Field label="Email address">{(p) => <input {...p} type="email" required value={email} onChange={(e) => setEmail(e.target.value.trim().toLowerCase())} />}</Field>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={busy || !email}>Give access</Button>
            <Button disabled={busy || !email || email === user.email} onClick={() => access(false)}>Remove access</Button>
          </div>
        </form>
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Count website visits</h2>
        <p className="text-sm text-stone-700">Now: <strong>{site?.visitorStats ? 'on' : 'off'}</strong>. When on, the website asks each visitor for permission and counts only those who agree. It keeps daily totals and nothing that identifies a person. The figures appear under Reports and Campaigns.</p>
        <Button disabled={busy || !site} onClick={() => confirm(site.visitorStats
          ? { title: 'Stop counting visits?', message: 'The website stops asking and counting. Figures you already have stay.', button: 'Stop counting', success: 'Visits are no longer counted.', action: () => saveRecord('siteSettings', { visitorStats: false }, 'site') }
          : { title: 'Start counting visits?', message: 'Every visitor will be asked first. Ask your adviser whether the privacy page says enough for your business.', button: 'Start counting', variant: 'primary', success: 'The website now asks visitors before it counts them.', action: () => saveRecord('siteSettings', { visitorStats: true }, 'site') })}>{site?.visitorStats ? 'Stop counting' : 'Start counting'}</Button>
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Payment records</h2>
        <p className="text-sm text-stone-700">Now: <strong>{finance?.records ? 'on' : 'off'}</strong>. When on, sales can write down money you received by bank, M-Pesa or cash, and managers decide about refunds. It does not take or send money, and customers do not see it.</p>
        <Button disabled={busy || !finance} onClick={() => confirm(finance.records
          ? { title: 'Switch payment records off?', message: 'Nothing can be added or changed while it is off. Records you already have stay.', button: 'Switch off', success: 'Payment records are off.', action: () => saveRecord('financeSettings', { records: false }, 'finance') }
          : { title: 'Switch payment records on?', message: 'Agree with your accountant first that you want to keep these records here.', button: 'Switch on', variant: 'primary', success: 'Payment records are on.', action: () => saveRecord('financeSettings', { records: true }, 'finance') })}>{finance?.records ? 'Switch records off' : 'Switch records on'}</Button>
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Posting to social networks</h2>
        <p className="text-sm text-stone-700">Now: <strong>{social?.posting ? 'on' : 'off'}</strong>. When on, and once your Facebook Page is connected, a marketing lead can post approved content from the calendar. Nothing is posted by itself. Your team can always post by hand.</p>
        <Button disabled={busy || !social} onClick={() => confirm(social.posting
          ? { title: 'Switch posting off?', message: 'Your team posts by hand again. Posts that are online stay online.', button: 'Switch off', success: 'Posting is off.', action: () => saveRecord('socialSettings', { posting: false }, 'social') }
          : { title: 'Switch posting on?', message: 'A marketing lead can then publish approved content to your public Page with one button.', button: 'Switch on', variant: 'primary', success: 'Posting is on.', action: () => saveRecord('socialSettings', { posting: true }, 'social') })}>{social?.posting ? 'Switch posting off' : 'Switch posting on'}</Button>
      </Panel>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Newsletter</h2>
        <p className="text-sm text-stone-700">Addresses collected from the website. Newsletters are not sent from here.</p>
        <ExportButton kind="newsletterSubscribers" name="newsletter" headers={['Email', 'Subscribed']} label="Download subscribers" />
      </Panel>
    </div>
  );
}
