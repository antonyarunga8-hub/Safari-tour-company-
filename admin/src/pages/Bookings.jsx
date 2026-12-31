import { useState } from 'react';
import ExportButton from '../components/ExportButton';
import { options, useStaffNames } from '../components/records';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { addDays, money, today } from '../lib/format';
import { FilterTabs, Panel, Results, SearchBox, StatusBadge, inputClass, usePaged } from '../components/ui';

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const HEADERS = ['Reference', 'Type', 'Status', 'Name', 'Email', 'Phone', 'Safari', 'Travellers', 'Dates', 'Total (USD)', 'Special requests', 'Received'];

const active = (b) => ['pending', 'confirmed'].includes(b.status);
const NEEDS = {
  all: ['Everything', () => true],
  mine: ['Looked after by me', (b, uid) => b.ownerUid === uid],
  nobody: ['Nobody looks after it', (b) => active(b) && !b.ownerUid],
  request: ['Customer asked for a change', (b) => b.changeRequest?.status === 'open'],
  accepted: ['Quote accepted, not confirmed', (b) => b.status === 'pending' && b.quote?.status === 'accepted'],
  soon: ['Leaves within 30 days', (b) => b.status === 'confirmed' && b.startDate >= today() && b.startDate <= addDays(today(), 30)],
  travellers: ['Confirmed without traveller details', (b) => b.status === 'confirmed' && b.startDate >= today() && !b.travellersAt],
};

export default function Bookings({ onOpenBooking }) {
  const { bookings } = useData();
  const { user, can } = useAuth();
  const nameOf = useStaffNames();
  const [need, setNeed] = useState('all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const term = search.trim().toLowerCase();

  const shown = bookings.data.filter((b) => (status === 'all' || b.status === status)
    && (type === 'all' || b.type === type) && NEEDS[need][1](b, user.uid)
    && [b.reference, b.name, b.email, b.phone, b.title].some((v) => String(v).toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Search reference, name, email or safari" value={search} onChange={setSearch} />
        <FilterTabs label="Status" value={status} onChange={setStatus} options={[['all', 'All', bookings.data.length], ...STATUSES.map((s) => [s, s[0].toUpperCase() + s.slice(1), bookings.data.filter((b) => b.status === s).length])]} />
        <FilterTabs label="Type" value={type} onChange={setType} options={[['all', 'All types'], ['booking', 'Bookings'], ['quote', 'Quotes']]} />
        <select aria-label="Needs" className={`${inputClass} !w-auto`} value={need} onChange={(e) => setNeed(e.target.value)}>{options(NEEDS).map(([id, [text]]) => <option key={id} value={id}>{text}</option>)}</select>
        {can('manager') && <ExportButton kind="bookings" name="bookings" headers={HEADERS} ids={shown.map((b) => b.id)} />}
      </Panel>
      <Results state={bookings} count={shown.length} empty="No bookings match.">
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Bookings table">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-700 border-b border-stone-200">
                <tr>{['Reference', 'Customer', 'Safari', 'Dates', 'Travellers', 'Total', 'Looked after by', 'Status'].map((h) => <th key={h} scope="col" className="px-4 py-3.5">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {page.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3.5"><button type="button" onClick={() => onOpenBooking(b.id)} className="font-mono text-xs font-bold text-safari-800 underline">{b.reference}</button>{b.type === 'quote' && <span className="block text-xs text-stone-600">Quote</span>}</td>
                    <td className="px-4 py-3.5"><span className="block font-bold">{b.name}</span><span className="text-xs text-stone-600">{b.email}</span></td>
                    <td className="px-4 py-3.5">{b.title}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">{b.dates}</td>
                    <td className="px-4 py-3.5">{b.guests || 'Not given'}</td>
                    <td className="px-4 py-3.5 font-semibold">{b.totalPrice ? money(b.totalPrice) : 'Not priced'}</td>
                    <td className="px-4 py-3.5">{nameOf(b.ownerUid)}</td>
                    <td className="px-4 py-3.5"><StatusBadge status={b.status} />{b.changeRequest?.status === 'open' && <span className="block text-xs font-bold text-amber-900 mt-1">Request to answer</span>}{b.status === 'pending' && b.quote?.status === 'accepted' && <span className="block text-xs font-bold text-emerald-900 mt-1">Quote accepted</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pager}
        </Panel>
      </Results>
    </div>
  );
}
