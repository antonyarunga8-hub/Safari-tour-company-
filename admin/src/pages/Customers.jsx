import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import CustomerModal from '../components/CustomerModal';
import ExportButton from '../components/ExportButton';
import MergeModal, { findDuplicates } from '../components/MergeModal';
import { RecordTable, options, useStaffNames } from '../components/records';
import { Button, Panel, Results, SearchBox, inputClass, usePaged } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData, useSorted } from '../hooks/useData';
import { db } from '../firebase';
import { formatDateTime, millis, money, today } from '../lib/format';
import { LEAD_SOURCES } from '../lib/options';

const MONTH = 30.4 * 86400000;
/** Groups are worked out from live records, so nobody has to keep them up to date. */
const SEGMENTS = {
  all: ['All customers', () => true],
  new: ['New: enquired, never travelled', (f) => f.trips === 0 && f.openLeads > 0],
  upcoming: ['Has a trip coming up', (f) => f.upcoming > 0],
  past: ['Has travelled with us', (f) => f.trips > 0],
  repeat: ['Travelled more than once', (f) => f.trips > 1],
  consent: ['Agreed to marketing', (f, c) => c.marketingConsent],
  mine: ['Looked after by me', (f, c, uid) => c.ownerUid === uid],
  nobody: ['Nobody looks after them', (f, c) => !c.ownerUid],
  inactive: ['Inactive', (f, c, uid, months) => f.upcoming === 0 && f.openLeads === 0 && f.last > 0 && Date.now() - f.last > months * MONTH],
};
export const LIFECYCLE = (f) => (f.upcoming ? 'Booked' : f.trips > 1 ? 'Repeat customer' : f.trips ? 'Past customer' : f.openLeads ? 'Enquiring' : 'Contact');

export default function Customers({ openId, onOpen }) {
  const customers = useSorted('customers');
  const leads = useSorted('leads');
  const { bookings } = useData();
  const { user, can } = useAuth();
  const nameOf = useStaffNames();
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('all');
  const [source, setSource] = useState('');
  const [tag, setTag] = useState('');
  const [adding, setAdding] = useState(false);
  const [merging, setMerging] = useState(null);
  const term = search.trim().toLowerCase();

  const facts = useMemo(() => {
    const map = new Map(customers.data.map((c) => [c.id, { trips: 0, upcoming: 0, openLeads: 0, spent: 0, last: Math.max(millis(c.lastContactAt), millis(c.updatedAt), millis(c.createdAt)) }]));
    for (const b of bookings.data) {
      const f = map.get(b.customerId);
      if (!f) continue;
      if (b.status === 'completed') { f.trips++; f.spent += b.totalPrice || 0; }
      if (b.status === 'confirmed' && b.startDate >= today()) f.upcoming++;
    }
    for (const l of leads.data) if (map.has(l.customerId) && !['won', 'lost'].includes(l.stage)) map.get(l.customerId).openLeads++;
    return map;
  }, [customers.data, bookings.data, leads.data]);
  const duplicates = useMemo(() => findDuplicates(customers.data), [customers.data]);
  const tags = [...new Set(customers.data.flatMap((c) => c.tags || []))].sort();
  // The same period as the automation rule that lists old customer data. One year until it is chosen.
  const [months, setMonths] = useState(12);
  useEffect(() => onSnapshot(doc(db, 'settings', 'automation'), (snap) => setMonths(snap.data()?.retentionMonths || 12), console.error), []);
  const inSegment = (id) => customers.data.filter((c) => SEGMENTS[id][1](facts.get(c.id), c, user.uid, months));
  const shown = inSegment(segment).filter((c) => (!source || c.source === source) && (!tag || (c.tags || []).includes(tag))
    && [c.name, c.email, c.phone, c.country, ...(c.tags || []), ...(c.otherEmails || [])].some((v) => String(v || '').toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);
  const current = customers.data.find((c) => c.id === openId);
  const select = `${inputClass} !w-auto`;

  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <SearchBox label="Search by name, email, phone, country or tag" value={search} onChange={setSearch} />
          {can('manager') && <ExportButton kind="customers" name="customers" headers={['Name', 'Email', 'Phone', 'Country', 'Source', 'Marketing consent', 'Tags']} ids={shown.map((c) => c.id)} />}
          <Button variant="primary" onClick={() => setAdding(true)}><Plus className="w-4 h-4" aria-hidden="true" /> New customer</Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <select aria-label="Group" className={select} value={segment} onChange={(e) => setSegment(e.target.value)}>{options(SEGMENTS).map(([id, [text]]) => <option key={id} value={id}>{text}{id === 'inactive' && ` for ${months} months`} ({inSegment(id).length})</option>)}</select>
          <select aria-label="Source" className={select} value={source} onChange={(e) => setSource(e.target.value)}><option value="">All sources</option>{options(LEAD_SOURCES).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
          {tags.length > 0 && <select aria-label="Tag" className={select} value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
        </div>
      </Panel>
      {duplicates.length > 0 && (
        <Panel className="p-4 space-y-3 border-amber-300 bg-amber-50">
          <h2 className="font-bold">Possible duplicates ({duplicates.length})</h2>
          <ul className="space-y-2 text-sm">{duplicates.slice(0, 5).map(({ a, b, why }) => (
            <li key={`${a.id}${b.id}`} className="flex flex-wrap items-center justify-between gap-2"><span><strong>{a.name}</strong> and <strong>{b.name}</strong>: {why}</span><Button onClick={() => setMerging([a, b])}>Compare</Button></li>
          ))}</ul>
        </Panel>
      )}
      <Results state={customers} count={shown.length} empty="No customers here. They are added automatically when someone books or sends a message.">
        <RecordTable label="Customers" rows={page} onOpen={onOpen} footer={pager} columns={[
          ['Name', (c) => c.name],
          ['Contact', (c) => <>{c.email && <span className="block break-all">{c.email}</span>}{c.phone}</>],
          ['Country', (c) => c.country || 'Not given'],
          ['Stage', (c) => LIFECYCLE(facts.get(c.id))],
          ['Open leads', (c) => facts.get(c.id).openLeads],
          ['Completed trips', (c) => { const f = facts.get(c.id); return f.trips ? `${f.trips} (${money(f.spent)})` : 0; }],
          ['Looked after by', (c) => nameOf(c.ownerUid)],
          ['Last contact', (c) => (c.lastContactAt ? formatDateTime(c.lastContactAt) : 'Not recorded')],
        ]} />
      </Results>
      {current && <CustomerModal key={current.id} customer={current} leads={leads.data} others={customers.data} onClose={() => onOpen(null)} onMerge={(other) => { onOpen(null); setMerging([current, other]); }} />}
      {adding && <CustomerModal onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); onOpen(id); }} />}
      {merging && <MergeModal pair={merging} onClose={() => setMerging(null)} />}
    </div>
  );
}
