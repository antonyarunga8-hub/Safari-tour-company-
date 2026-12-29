import { useState } from 'react';
import { options, useStaffNames } from '../components/records';
import { Button, Panel, Results, inputClass } from '../components/ui';
import { useData, useSorted } from '../hooks/useData';
import { addDays, downloadCsv, millis, money, today } from '../lib/format';
import { AREAS, CONTENT_STATUS, LEAD_SOURCES, LEAD_STAGES, SUPPLIER_STATUS } from '../lib/options';

const share = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : 'No data');
const group = (rows, key) => rows.reduce((map, r) => { const k = key(r) || 'none'; (map[k] = map[k] || []).push(r); return map; }, {});

/** A plain table is readable by everyone and can be downloaded as it is. */
function Report({ title, note, head, rows }) {
  return (
    <Panel className="p-5 space-y-3 min-w-0">
      <div className="flex items-center justify-between gap-3"><h2 className="font-bold">{title}</h2><Button disabled={!rows.length} aria-label={`Download ${title}`} onClick={() => downloadCsv(title.toLowerCase().replace(/ /g, '-'), head, rows)}>Download</Button></div>
      {note && <p className="text-xs text-stone-700">{note}</p>}
      {rows.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={title}><table className="w-full text-sm text-left"><thead className="text-xs text-stone-700"><tr>{head.map((h) => <th key={h} scope="col" className="py-2 pr-4">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-200">{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`py-2 pr-4 ${i ? '' : 'font-semibold'}`}>{c}</td>)}</tr>)}</tbody></table></div>
      ) : <p className="text-sm text-stone-600">Nothing in this period.</p>}
    </Panel>
  );
}

export default function Reports() {
  const { bookings, conversations, tasks } = useData();
  const leads = useSorted('leads');
  const suppliers = useSorted('suppliers');
  const content = useSorted('contentItems');
  const nameOf = useStaffNames();
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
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
          <Report title="Marketing content" note="Planned for the period." head={['Status', 'Items']} rows={planned.length ? options(CONTENT_STATUS).map(([s, name]) => [name, planned.filter((i) => i.status === s).length]) : []} />
        </div>
      </Results>
    </div>
  );
}
