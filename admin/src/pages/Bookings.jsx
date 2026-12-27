import { useState } from 'react';
import { Download } from 'lucide-react';
import { useData } from '../hooks/useData';
import { downloadCsv, money } from '../lib/format';
import { Button, FilterTabs, Panel, Results, SearchBox, StatusBadge, usePaged } from '../components/ui';

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const HEADERS = ['Reference', 'Type', 'Status', 'Name', 'Email', 'Phone', 'Safari', 'Travellers', 'Dates', 'Total (USD)', 'Special requests', 'Received'];

export default function Bookings({ onOpenBooking }) {
  const { bookings } = useData();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const term = search.trim().toLowerCase();

  const shown = bookings.data.filter((b) => (status === 'all' || b.status === status)
    && (type === 'all' || b.type === type)
    && [b.reference, b.name, b.email, b.phone, b.title].some((v) => String(v).toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);

  const exportCsv = () => downloadCsv('bookings', HEADERS, shown.map((b) => [
    b.reference, b.type, b.status, b.name, b.email, b.phone, b.title, b.guests, b.dates, b.totalPrice, b.specialRequests, b.createdMs ? new Date(b.createdMs).toISOString() : '',
  ]));

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Search reference, name, email or safari" value={search} onChange={setSearch} />
        <FilterTabs label="Status" value={status} onChange={setStatus} options={[['all', 'All', bookings.data.length], ...STATUSES.map((s) => [s, s[0].toUpperCase() + s.slice(1), bookings.data.filter((b) => b.status === s).length])]} />
        <FilterTabs label="Type" value={type} onChange={setType} options={[['all', 'All types'], ['booking', 'Bookings'], ['quote', 'Quotes']]} />
        <Button onClick={exportCsv} disabled={shown.length === 0}><Download className="w-4 h-4" aria-hidden="true" /> Export these</Button>
      </Panel>
      <Results state={bookings} count={shown.length} empty="No bookings match.">
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Bookings table">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-700 border-b border-stone-200">
                <tr>{['Reference', 'Customer', 'Safari', 'Dates', 'Travellers', 'Total', 'Status'].map((h) => <th key={h} scope="col" className="px-4 py-3.5">{h}</th>)}</tr>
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
                    <td className="px-4 py-3.5"><StatusBadge status={b.status} /></td>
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
