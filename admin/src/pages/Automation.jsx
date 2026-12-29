import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Fields, useRecordForm } from '../components/records';
import { Alert, Button, Panel, Results, useFeedback } from '../components/ui';
import { useSorted } from '../hooks/useData';
import { integrationStatus, runAutomation, syncCrm } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';

const RULES = {
  lead_follow_up: 'Lead follow-ups due', quiet_lead: 'Leads without activity', quote_follow_up: 'Quotes without an answer', trips: 'Departures and finished trips', waiting_conversation: 'Customers waiting for a reply',
  conversation_follow_up: 'Conversation follow-ups', supplier_documents: 'Supplier documents expiring', content: 'Content to approve or publish',
};
const days = (name, label, min, max) => ({ name, label, type: 'number', required: true, min, max, step: 1 });
const FIELDS = [
  { name: 'enabled', label: 'Run every day at 06:00 Nairobi time', type: 'checkbox', wide: true, hint: 'Checks the rules below, creates tasks and emails each person their due tasks.' },
  days('firstReplyDays', 'Days to answer a new request', 0, 14), days('quietLeadDays', 'Days before a quiet lead gets a task', 1, 60),
  days('quoteFollowUpDays', 'Days before following up a quote', 1, 30), days('preTripDays', 'Days before departure to prepare', 1, 90),
  days('expiryWarningDays', 'Days of warning before documents expire', 1, 180), days('contentLeadDays', 'Days before publishing that content must be approved', 1, 30),
  { name: 'salesUid', label: 'New sales work goes to', type: 'staff', area: 'sales' }, { name: 'suppliersUid', label: 'New supplier work goes to', type: 'staff', area: 'suppliers' }, { name: 'marketingUid', label: 'New marketing work goes to', type: 'staff', area: 'marketing' },
  { name: 'reviewRequestEmail', label: 'Email customers for a review after a completed trip', type: 'checkbox', wide: true, hint: 'One email per booking, sent 2 to 30 days after the trip ends.' },
];
// The same values the server uses until these settings are saved.
const DEFAULTS = { enabled: true, firstReplyDays: 1, quietLeadDays: 5, quoteFollowUpDays: 3, preTripDays: 14, expiryWarningDays: 30, contentLeadDays: 3, reviewRequestEmail: false };

function Rules({ saved }) {
  const { run, busy } = useFeedback();
  const { form, set, save } = useRecordForm('automationSettings', FIELDS, undefined, { ...DEFAULTS, ...saved });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => save(Object.fromEntries(['salesUid', 'suppliersUid', 'marketingUid'].filter((k) => !form[k]).map((k) => [k, null]))), 'Automation settings saved.'); }}>
      <Fields fields={FIELDS} form={form} set={set} />
      <Button type="submit" variant="primary" disabled={busy}>Save settings</Button>
    </form>
  );
}

function Connections() {
  const [status, setStatus] = useState(null);
  const [health, setHealth] = useState({});
  const [error, setError] = useState('');
  useEffect(() => { integrationStatus().then(setStatus, (e) => setError(errorMessage(e))); }, []);
  useEffect(() => onSnapshot(doc(db, 'system', 'integrations'), (snap) => setHealth(snap.data() || {}), console.error), []);
  const rows = status && [
    ['Email (SendGrid)', status.email, health.email, 'Customer confirmations, team alerts and task emails.'],
    ['WhatsApp sending', status.whatsappSend, health.whatsapp, 'Replies from the portal. Without it, staff use the WhatsApp app and record messages.'],
    ['WhatsApp receiving', status.whatsappReceive, health.whatsapp, 'Customer messages appear in the portal by themselves.'],
  ];
  return (
    <>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <p>Loading...</p>}
      <ul className="space-y-3">{rows?.map(([name, on, h, text]) => (
        <li key={name} className="p-3 rounded-xl bg-stone-50 border border-stone-200"><p className="font-semibold">{name}: {on ? 'credentials added' : 'not connected'}</p><p className="text-xs text-stone-700">{text}</p>
          {on && <p className="text-xs text-stone-700 mt-1">Last success: {h?.lastSuccess ? formatDateTime(h.lastSuccess) : 'none yet'}. Last failure: {h?.lastFailure ? formatDateTime(h.lastFailure) : 'none'}.</p>}</li>
      ))}
        <li className="p-3 rounded-xl bg-stone-50 border border-stone-200"><p className="font-semibold">Posting to social networks: not built</p><p className="text-xs text-stone-700">Staff post approved content themselves, then add its address.</p></li>
      </ul>
    </>
  );
}

export default function Automation() {
  const { run, confirm, busy } = useFeedback();
  const runs = useSorted('automationRuns');
  const [saved, setSaved] = useState(null);
  const source = useMemo(() => doc(db, 'settings', 'automation'), []);
  useEffect(() => onSnapshot(source, (snap) => setSaved(snap.data() || {}), console.error), [source]);
  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <Panel className="p-5 space-y-4"><h2 className="font-bold">Rules</h2>{saved ? <Rules key={JSON.stringify(saved)} saved={saved} /> : <p>Loading...</p>}</Panel>
      <div className="space-y-6">
        <Panel className="p-5 space-y-3"><h2 className="font-bold">Connections</h2><Connections /></Panel>
        <Panel className="p-5 space-y-3">
          <div className="flex justify-between gap-3 items-center"><h2 className="font-bold">Recent runs</h2><Button disabled={busy} onClick={() => run(runAutomation, 'Rules checked. See the result below.')}>Run now</Button></div>
          <Results state={runs} count={runs.data.length} empty="It has not run yet.">
            <ul className="space-y-3 text-sm">{runs.data.slice(0, 7).map((r) => (
              <li key={r.id} className="border-t border-stone-200 pt-3"><p className="font-semibold">{formatDateTime(r.createdAt)}: {r.tasksCreated} new task{r.tasksCreated === 1 ? '' : 's'}{r.trigger === 'manual' && ' (run by hand)'}</p>
                <p className="text-xs text-stone-700">{Object.entries(r.rules || {}).filter(([, n]) => n > 0).map(([k, n]) => `${RULES[k] || k}: ${n}`).join(', ') || 'Nothing new.'}</p>
                {r.failedRules?.length > 0 && <p className="text-xs font-bold text-rose-800">Failed: {r.failedRules.map((k) => RULES[k] || k).join(', ')}</p>}</li>
            ))}</ul>
          </Results>
        </Panel>
        <Panel className="p-5 space-y-3">
          <h2 className="font-bold">Older requests</h2>
          <p className="text-sm text-stone-700">Creates customers and leads from bookings and messages that came in before the customer pages existed. It can be repeated safely and creates no tasks.</p>
          <Button disabled={busy} onClick={() => confirm({ title: 'Bring in older requests?', message: 'Every booking and message is checked. Existing customers and leads are kept.', button: 'Bring in', variant: 'primary', success: 'Customers and leads are up to date.', action: syncCrm })}>Bring in older requests</Button>
        </Panel>
      </div>
    </div>
  );
}
