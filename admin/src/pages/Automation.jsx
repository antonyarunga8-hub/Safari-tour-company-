import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Fields, options, useRecordForm } from '../components/records';
import { Alert, Button, Panel, Results, useFeedback } from '../components/ui';
import { useSorted } from '../hooks/useData';
import { checkConnections, integrationStatus, runAutomation, syncCrm } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import { RULES } from '../lib/options';

const EMAILS = { reviewEmails: 'Review requests', digestEmails: 'Task emails', summaryEmails: 'Daily summary' };
const emailText = (r) => Object.entries(EMAILS).filter(([key]) => r[key] && (r[key].sent || r[key].queued || r[key].failed || r[key].blocked || r[key].not_configured))
  .map(([key, name]) => `${name}: ${[[r[key].sent, 'handed over'], [r[key].queued, 'waiting'], [r[key].failed, 'not accepted'], [r[key].blocked, 'not sent, the address does not take our email'], [r[key].not_configured, 'not sent, email is not connected']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`).join(', ')}`).join('. ');
const ruleName = (key) => RULES[key]?.[0] || key;
const days = (name, label, min, max) => ({ name, label, type: 'number', required: true, min, max, step: 1 });
const FIELDS = [
  { name: 'enabled', label: 'Run every day', type: 'checkbox', wide: true, hint: 'Checks the rules below, creates tasks and emails each person their due tasks. If something fails it is tried again in the next two hours.' },
  { ...days('runHour', 'Hour of the daily run (Nairobi time)', 0, 21), hint: '6 means 06:00. The latest is 21, so that two more attempts fit in the same day.' },
  days('firstReplyDays', 'Days to answer a new request', 0, 14), days('quietLeadDays', 'Days before a quiet lead gets a task', 1, 60),
  days('quoteFollowUpDays', 'Days before following up a quote', 1, 30), days('preTripDays', 'Days before departure to prepare', 1, 90),
  days('expiryWarningDays', 'Days of warning before documents expire', 1, 180), days('contentLeadDays', 'Days before publishing that content must be approved', 1, 30),
  days('escalateDays', 'Days a customer may wait before a manager is told', 1, 14), { name: 'retentionMonths', label: 'Months before inactive customers are reviewed', type: 'number', min: 1, max: 120, step: 1, hint: 'Leave empty for no review. Agree the period with your legal adviser.' },
  { name: 'salesUid', label: 'New sales work goes to', type: 'staff', area: 'sales' }, { name: 'suppliersUid', label: 'New supplier work goes to', type: 'staff', area: 'suppliers' }, { name: 'marketingUid', label: 'New marketing work goes to', type: 'staff', area: 'marketing' }, { name: 'managerUid', label: 'Escalations go to', type: 'staff', area: 'manager' },
  { name: 'contentApproval', label: 'Website changes need a manager\'s approval', type: 'checkbox', wide: true, hint: 'Website editors then send drafts for review. Managers and administrators can always publish.' },
  { name: 'dailySummaryEmail', label: 'Email the daily summary to managers and administrators', type: 'checkbox', wide: true, hint: 'Totals only, without customer details.' },
  { name: 'reviewRequestEmail', label: 'Email customers for a review after a completed trip', type: 'checkbox', wide: true, hint: 'One email per booking, sent 2 to 30 days after the trip ends.' },
  { name: 'pausedRules', label: 'Paused (tick to pause)', type: 'checks', options: options(RULES).map(([id, [name]]) => [id, name]) },
];
// The same values the server uses until these settings are saved.
const DEFAULTS = { enabled: true, runHour: 6, escalateDays: 2, pausedRules: [], contentApproval: false, dailySummaryEmail: false, firstReplyDays: 1, quietLeadDays: 5, quoteFollowUpDays: 3, preTripDays: 14, expiryWarningDays: 30, contentLeadDays: 3, reviewRequestEmail: false };

function Rules({ saved }) {
  const { run, busy } = useFeedback();
  const { form, set, save } = useRecordForm('automationSettings', FIELDS, undefined, { ...DEFAULTS, ...saved });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => save(Object.fromEntries(['salesUid', 'suppliersUid', 'marketingUid', 'managerUid', 'retentionMonths'].filter((k) => !form[k]).map((k) => [k, null]))), 'Automation settings saved.'); }}>
      <Fields fields={FIELDS} form={form} set={set} />
      <Button type="submit" variant="primary" disabled={busy}>Save settings</Button>
    </form>
  );
}

function Connections() {
  const { run, busy } = useFeedback();
  const [status, setStatus] = useState(null);
  const [health, setHealth] = useState({});
  const [error, setError] = useState('');
  useEffect(() => { integrationStatus().then(setStatus, (e) => setError(errorMessage(e))); }, []);
  useEffect(() => onSnapshot(doc(db, 'system', 'integrations'), (snap) => setHealth(snap.data() || {}), console.error), []);
  const rows = status && [
    ['Email (SendGrid)', 'email', health.email, 'Customer confirmations, team alerts and task emails.'],
    ['Email delivery reports', 'emailTracking', health.emailTracking, 'Tell us which emails arrived. Without them, an email only shows as handed over.'],
    ['WhatsApp sending', 'whatsappSend', health.whatsapp, 'Replies from the portal. Without it, staff use the WhatsApp app and record messages.'],
    ['Posting to Facebook', 'facebook', null, 'A marketing lead can post approved content with one button. Without it, staff post it themselves and add its address.'],
    ['WhatsApp receiving', 'whatsappReceive', health.whatsappReceive, 'Customer messages appear in the portal by themselves.'],
  ];
  return (
    <>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <p>Loading...</p>}
      <ul className="space-y-3">{rows?.map(([name, id, h, text]) => { const on = status[id]; const { missing = [], problems = [] } = status.details?.[id] || {}; return (
        <li key={name} className="p-3 rounded-xl bg-stone-50 border border-stone-200"><p className="font-semibold">{name}: {on ? 'credentials added' : 'not connected'}</p><p className="text-xs text-stone-700">{text}</p>
          {on && id !== 'facebook' && <p className="text-xs text-stone-700 mt-1">Last success: {h?.lastSuccess ? formatDateTime(h.lastSuccess) : 'none yet'}. Last failure: {h?.lastFailure ? formatDateTime(h.lastFailure) : 'none'}.</p>}
          {!on && missing.length > 0 && <p className="text-xs text-stone-700 mt-1">Missing settings: {missing.join(', ')}.</p>}
          {problems.map((p) => <p key={p} className="text-xs font-bold text-rose-800 mt-1">{p}</p>)}
          {['email', 'whatsappSend'].includes(id) && h?.check && <p className={`text-xs mt-1 ${h.check.ok ? 'text-stone-700' : 'font-bold text-rose-800'}`}>Checked {formatDateTime(h.check.at)}: {h.check.detail}</p>}</li>
      ); })}
        <li className="p-3 rounded-xl bg-stone-50 border border-stone-200"><p className="font-semibold">Online payments: not connected</p><p className="text-xs text-stone-700">The website takes no money. You first have to choose a payment provider.</p></li>
      </ul>
      {status && (status.email || status.whatsappSend) && <Button disabled={busy} onClick={() => run(checkConnections, 'Checked. Nothing was sent.')}>Check now</Button>}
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
      <Panel className="p-5 space-y-4"><h2 className="font-bold">Settings</h2>{saved ? <Rules key={JSON.stringify(saved)} saved={saved} /> : <p>Loading...</p>}</Panel>
      <div className="space-y-6">
        <Panel className="p-5 space-y-3"><h2 className="font-bold">Connections</h2><Connections /></Panel>
        <Panel className="p-5 space-y-3"><h2 className="font-bold">What each rule does</h2><dl className="space-y-3 text-sm">{options(RULES).map(([id, [name, text]]) => <div key={id}><dt className="font-semibold">{name}{saved?.pausedRules?.includes(id) && ' (paused)'}</dt><dd className="text-stone-700">{text}</dd></div>)}</dl></Panel>
        <Panel className="p-5 space-y-3">
          <div className="flex justify-between gap-3 items-center"><h2 className="font-bold">Recent runs</h2><Button disabled={busy} onClick={() => run(runAutomation, 'Rules checked. See the result below.')}>Run now</Button></div>
          <Results state={runs} count={runs.data.length} empty="It has not run yet.">
            <ul className="space-y-3 text-sm">{runs.data.slice(0, 7).map((r) => (
              <li key={r.id} className="border-t border-stone-200 pt-3"><p className="font-semibold">{formatDateTime(r.createdAt)}: {r.tasksCreated} new task{r.tasksCreated === 1 ? '' : 's'}{r.trigger === 'manual' && ' (run by hand)'}</p>
                <p className="text-xs text-stone-700">{Object.entries(r.rules || {}).filter(([, n]) => n > 0).map(([k, n]) => `${ruleName(k)}: ${n}`).join(', ') || 'Nothing new.'}</p>
                {emailText(r) && <p className="text-xs text-stone-700">{emailText(r)}.</p>}
                {r.failedRules?.length > 0 && <p className="text-xs font-bold text-rose-800">Failed: {r.failedRules.map(ruleName).join(', ')}{r.attempts > 0 && ` (attempt ${r.attempts} of 3)`}</p>}
                {r.pausedRules?.length > 0 && <p className="text-xs text-stone-700">Paused: {r.pausedRules.map(ruleName).join(', ')}</p>}</li>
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
