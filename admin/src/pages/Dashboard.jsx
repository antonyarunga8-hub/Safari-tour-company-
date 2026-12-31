import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { Due } from '../components/records';
import { formatDateTime, money, today } from '../lib/format';
import { Panel, Results, StatusBadge } from '../components/ui';

export default function Dashboard({ onOpenBooking }) {
  const { packages, bookings, reviews, inquiries, tasks, conversations } = useData();
  const { user, can } = useAuth();
  const seesBookings = can('sales') || can('operations');
  const mine = tasks.data.filter((t) => t.assigneeUid === user.uid && ['open', 'in_progress'].includes(t.status));
  const value = (state, compute) => (state.loading ? '...' : state.error ? 'Unavailable' : compute(state.data));
  const agreed = (list) => list.filter((b) => ['confirmed', 'completed'].includes(b.status));

  const cards = [
    ['Your tasks due', value(tasks, () => mine.filter((t) => t.dueDate && t.dueDate <= today()).length), 'Due today or late', '#tasks'],
    ['Customers waiting', value(conversations, (d) => d.filter((c) => c.status === 'waiting_staff').length), 'WhatsApp conversations', '#care', 'sales'],
    ['Awaiting confirmation', value(bookings, (d) => d.filter((b) => b.status === 'pending').length), 'Bookings and quotes to answer', '#bookings', 'sales'],
    ['Quotes accepted', value(bookings, (d) => d.filter((b) => b.status === 'pending' && b.quote?.status === 'accepted').length), 'Check availability, then confirm', '#bookings', 'sales'],
    ['Customer requests', value(bookings, (d) => d.filter((b) => b.changeRequest?.status === 'open').length), 'Changes and cancellations to answer', '#bookings', 'sales'],
    ['Trips to prepare', value(bookings, (d) => d.filter((b) => b.status === 'confirmed' && b.startDate >= today() && !b.tripInfo).length), 'Confirmed, without trip information', '#bookings', 'operations'],
    ['New inquiries', value(inquiries, (d) => d.filter((i) => (i.status || 'new') === 'new').length), 'Messages not answered yet', '#inquiries', 'sales'],
    ['Reviews to check', value(reviews, (d) => d.filter((r) => (r.status || 'pending') === 'pending').length), 'Hidden until approved', '#reviews', 'content'],
    ['Published packages', value(packages, (d) => d.filter((p) => p.isActive !== false).length), 'Visible on the website', '#packages', 'content'],
    ['Confirmed booking value', value(bookings, (d) => money(agreed(d).reduce((sum, b) => sum + (b.totalPrice || 0), 0))), 'Agreed totals, not payments received', '#bookings', 'sales'],
  ].filter(([, , , , area]) => !area || can(area));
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map(([title, figure, hint, href]) => (
          <a key={title} href={href} className="block p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:border-safari-700">
            <span className="block text-xs font-bold text-stone-700">{title}</span>
            <span className="block text-2xl font-bold text-stone-900 my-1">{figure}</span>
            <span className="block text-xs text-stone-600">{hint}</span>
          </a>
        ))}
      </div>
      <Panel className="overflow-hidden">
        <h2 className="p-5 font-bold border-b border-stone-200">Your next tasks</h2>
        {mine.length ? <ul className="divide-y divide-stone-200">{mine.slice(0, 6).map((t) => <li key={t.id}><a href={`#tasks/${encodeURIComponent(t.id)}`} className="px-5 py-3.5 flex justify-between gap-3 text-sm hover:bg-stone-50"><span className="font-bold">{t.title}</span><span className="shrink-0"><Due date={t.dueDate} /></span></a></li>)}</ul> : <p className="p-5 text-sm text-stone-600">Nothing is assigned to you.</p>}
      </Panel>
      {seesBookings && <Results state={bookings} count={bookings.data.length} empty="No bookings yet.">
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <Panel className="overflow-hidden"><h2 className="p-5 font-bold border-b border-stone-200">Latest requests</h2>{list(bookings.data.slice(0, 5), (b) => formatDateTime(b.createdAt))}</Panel>
          <Panel className="overflow-hidden"><h2 className="p-5 font-bold border-b border-stone-200">Next confirmed departures</h2>{upcoming.length ? list(upcoming, (b) => b.dates) : <p className="p-5 text-sm text-stone-600">No confirmed departures ahead.</p>}</Panel>
        </div>
      </Results>}
    </div>
  );
}
