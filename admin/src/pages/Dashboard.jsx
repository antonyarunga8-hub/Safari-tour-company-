import { useData } from '../hooks/useData';
import { formatDateTime, money } from '../lib/format';
import { Panel, Results, StatusBadge } from '../components/ui';

const today = () => new Date().toISOString().slice(0, 10);

export default function Dashboard({ onOpenBooking }) {
  const { packages, bookings, reviews, inquiries } = useData();
  const value = (state, compute) => (state.loading ? '...' : state.error ? 'Unavailable' : compute(state.data));
  const agreed = (list) => list.filter((b) => ['confirmed', 'completed'].includes(b.status));

  const cards = [
    ['Awaiting confirmation', value(bookings, (d) => d.filter((b) => b.status === 'pending').length), 'Bookings and quotes to answer', '#bookings'],
    ['New inquiries', value(inquiries, (d) => d.filter((i) => (i.status || 'new') === 'new').length), 'Messages not answered yet', '#inquiries'],
    ['Reviews to check', value(reviews, (d) => d.filter((r) => (r.status || 'pending') === 'pending').length), 'Hidden until approved', '#reviews'],
    ['Published packages', value(packages, (d) => d.filter((p) => p.isActive !== false).length), 'Visible on the website', '#packages'],
    ['Confirmed booking value', value(bookings, (d) => money(agreed(d).reduce((sum, b) => sum + (b.totalPrice || 0), 0))), 'Agreed totals, not payments received', '#bookings'],
  ];
  const upcoming = bookings.data.filter((b) => b.status === 'confirmed' && b.startDate >= today()).sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 5);
  const list = (items, detail) => (
    <ul className="divide-y divide-stone-200">
      {items.map((b) => (
        <li key={b.id}>
          <button type="button" onClick={() => onOpenBooking(b.id)} className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-stone-50">
            <span className="min-w-0"><span className="block text-sm font-bold text-stone-900 truncate">{b.name}</span><span className="block text-xs text-stone-600 truncate">{b.title} · {detail(b)}</span></span>
            <StatusBadge status={b.status} />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {cards.map(([title, figure, hint, href]) => (
          <a key={title} href={href} className="block p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:border-safari-700">
            <span className="block text-xs font-bold text-stone-700">{title}</span>
            <span className="block text-2xl font-bold text-stone-900 my-1">{figure}</span>
            <span className="block text-xs text-stone-600">{hint}</span>
          </a>
        ))}
      </div>
      <Results state={bookings} count={bookings.data.length} empty="No bookings yet.">
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <Panel className="overflow-hidden"><h2 className="p-5 font-bold border-b border-stone-200">Latest requests</h2>{list(bookings.data.slice(0, 5), (b) => formatDateTime(b.createdAt))}</Panel>
          <Panel className="overflow-hidden"><h2 className="p-5 font-bold border-b border-stone-200">Next confirmed departures</h2>{upcoming.length ? list(upcoming, (b) => b.dates) : <p className="p-5 text-sm text-stone-600">No confirmed departures ahead.</p>}</Panel>
        </div>
      </Results>
    </div>
  );
}
