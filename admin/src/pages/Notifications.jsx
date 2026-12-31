import { Button, Panel, Results, useFeedback, usePaged } from '../components/ui';
import { useData } from '../hooks/useData';
import { markRead } from '../lib/api';
import { formatDateTime } from '../lib/format';

export default function Notifications() {
  const { notifications } = useData();
  const { run, busy } = useFeedback();
  const [page, pager] = usePaged(notifications.data);
  const unread = notifications.data.filter((n) => !n.readAt);
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-stone-700">{unread.length ? `${unread.length} not read yet.` : 'You have read everything.'} Old notifications are removed after 60 days. Your tasks stay on the Tasks page.</p>
        <Button disabled={busy || !unread.length} onClick={() => run(() => Promise.all(unread.map((n) => markRead(n.id))), 'All marked as read.')}>Mark all as read</Button></Panel>
      <Results state={notifications} count={notifications.data.length} empty="No notifications yet. You are told here when work is assigned to you or waits for you.">
        <Panel><ul className="divide-y divide-stone-200">{page.map((n) => (
          <li key={n.id}><a href={n.link} onClick={() => { if (!n.readAt) markRead(n.id).catch(console.error); }} className={`block px-5 py-3.5 text-sm hover:bg-stone-50 ${n.readAt ? '' : 'border-l-4 border-safari-800'}`}>
            <span className={n.readAt ? '' : 'font-bold'}>{n.title}</span>{!n.readAt && <span className="sr-only"> (new)</span>}<span className="block text-xs text-stone-600 mt-1">{formatDateTime(n.createdAt)}</span></a></li>
        ))}</ul>{pager}</Panel>
      </Results>
    </div>
  );
}
