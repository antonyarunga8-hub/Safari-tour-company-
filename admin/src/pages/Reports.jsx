import { useEffect, useMemo, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { options, useStaffNames } from '../components/records';
import Report, { share } from '../components/Report';
import { Alert, Panel, Results, inputClass } from '../components/ui';
import VisitReports, { useVisits } from '../components/VisitReports';
import { useData, useLive, useSorted } from '../hooks/useData';
import { campaignReport } from '../lib/api';
import { addDays, errorMessage, millis, money, today } from '../lib/format';
import { AREAS, CONTENT_STATUS, EMAIL_KINDS, LEAD_SOURCES, LEAD_STAGES, SUPPLIER_STATUS } from '../lib/options';

const group = (rows, key) => rows.reduce((map, r) => { const k = key(r) || 'none'; (map[k] = map[k] || []).push(r); return map; }, {});

export default function Reports() {
  const { bookings, conversations, tasks } = useData();
  const leads = useSorted('leads');
  const suppliers = useSorted('suppliers');
  const content = useSorted('contentItems');
  const nameOf = useStaffNames();
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const visits = useVisits(from, to);
  const [requests, setRequests] = useState(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let current = true;
    setRequests(null);
    campaignReport({ from, to }).then((r) => { if (current) { setRequests(r.channels); setProblem(''); } }, (e) => current && setProblem(errorMessage(e)));
    return () => { current = false; };
  }, [from, to]);
  const emailSource = useMemo(() => query(collection(db, 'emails'), where('createdAt', '>=', new Date(`${from}T00:00:00+03:00`))), [from]);
  const emails = useLive(emailSource);
  const within = (value) => { const day = new Date(millis(value) + 3 * 3600000).toISOString().slice(0, 10); return day >= from && day <= to; };
  const newLeads = leads.data.filter((l) => within(l.createdAt));
  const asked = bookings.data.filter((b) => within(b.createdAt));
  const quotes = asked.filter((b) => b.quote);
  const planned = content.data.filter((i) => i.scheduledDate >= from && i.scheduledDate <= to);
  const won = (rows) => rows.filter((l) => l.stage === 'won');
  const value = (rows) => rows.reduce((sum, r) => sum + (r.valueUsd || r.totalPrice || 0), 0);
  const open = tasks.data.filter((t) => ['open', 'in_progress'].includes(t.status));
  const state = [bookings, leads, suppliers, content].find((s) => s.loading || s.error) || bookings;
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-end gap-3">
        <label className="text-xs font-bold text-stone-700">From<input type="date" className={`${inputClass} mt-1`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label className="text-xs font-bold text-stone-700">To<input type="date" className={`${inputClass} mt-1`} value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        <p className="text-sm text-stone-700 flex-1 min-w-[14rem]">Counted from the records in this portal. Amounts are agreed totals, not payments received.</p>
      </Panel>
      <Results state={state} count={1}>
        <div className="grid xl:grid-cols-2 gap-6 items-start">
          <Report title="Requests by month" note="Bookings and quotes received in the period." head={['Month', 'Bookings', 'Quotes', 'Confirmed or completed', 'Cancelled', 'Agreed total']}
            rows={options(group(asked, (b) => new Date(b.createdMs).toISOString().slice(0, 7))).sort().map(([month, r]) => { const agreed = r.filter((b) => ['confirmed', 'completed'].includes(b.status)); return [month, r.filter((b) => b.type === 'booking').length, r.filter((b) => b.type === 'quote').length, agreed.length, r.filter((b) => b.status === 'cancelled').length, money(value(agreed))]; })} />
          <Report title="Where leads come from" note="Leads created in the period." head={['Source', 'Leads', 'Won', 'Won share', 'Won value']}
            rows={options(group(newLeads, (l) => l.source)).sort((a, b) => b[1].length - a[1].length).map(([s, r]) => [LEAD_SOURCES[s] || 'Not given', r.length, won(r).length, share(won(r).length, r.length), money(value(won(r)))])} />
          <Report title="Pipeline now" head={['Stage', 'Leads', 'Expected value']} rows={options(LEAD_STAGES).map(([s, name]) => { const r = leads.data.filter((l) => l.stage === s); return [name, r.length, money(value(r))]; })} />
          <Report title="Quotes" note="Quotes sent for requests received in the period." head={['Answer', 'Quotes', 'Share']}
            rows={quotes.length ? [['accepted', 'Accepted'], ['declined', 'Declined'], ['sent', 'No answer yet'], ['replaced', 'Out of date']].map(([s, name]) => { const n = quotes.filter((b) => b.quote.status === s).length; return [name, n, share(n, quotes.length)]; }) : []} />
          <Report title="Sales by person" note="Leads created in the period." head={['Person', 'Leads', 'Won', 'Won share', 'Won value']}
            rows={options(group(newLeads, (l) => l.ownerUid)).map(([uid, r]) => [uid === 'none' ? 'Nobody' : nameOf(uid), r.length, won(r).length, share(won(r).length, r.length), money(value(won(r)))])} />
          <Report title="Customer care now" head={['Conversations', 'Number']} rows={[['Waiting for us', conversations.data.filter((c) => c.status === 'waiting_staff').length], ['Waiting for the customer', conversations.data.filter((c) => c.status === 'waiting_customer').length], ['With a manager', conversations.data.filter((c) => c.escalated && c.status !== 'resolved').length], ['Resolved', conversations.data.filter((c) => c.status === 'resolved').length]]} />
          <Report title="Open tasks by team" head={['Team', 'Open', 'Late', 'Not assigned']} rows={options(AREAS).map(([a, name]) => { const r = open.filter((t) => t.area === a); return [name, r.length, r.filter((t) => t.dueDate && t.dueDate < today()).length, r.filter((t) => !t.assigneeUid).length]; })} />
          <Report title="Suppliers now" head={['Status', 'Suppliers']} rows={options(SUPPLIER_STATUS).map(([s, name]) => [name, suppliers.data.filter((x) => x.status === s).length])} />
          <Report title="Emails" note="Only a delivery report counts as delivered. An email without a report may or may not have arrived." head={['Email', 'Written', 'Delivered', 'No report yet', 'Did not arrive or not sent']}
            rows={options(group(emails.data.filter((e) => within(e.createdAt)), (e) => e.kind)).map(([kind, r]) => { const is = (...states) => r.filter((e) => states.includes(e.state)).length; return [EMAIL_KINDS[kind] || kind, r.length, is('delivered'), is('accepted', 'sending', 'retry', 'deferred'), is('failed', 'refused', 'bounced', 'dropped', 'complained')]; })} />
          <Report title="Marketing content" note="Planned for the period." head={['Status', 'Items']} rows={planned.length ? options(CONTENT_STATUS).map(([s, name]) => [name, planned.filter((i) => i.status === s).length]) : []} />
          <h2 className="text-lg font-bold xl:col-span-2 mt-2">Website visitors</h2>
          {problem && <Alert>{problem}</Alert>}
          <VisitReports visits={visits} requests={requests} />
        </div>
      </Results>
    </div>
  );
}
