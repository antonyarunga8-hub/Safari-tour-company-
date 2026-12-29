import { useState } from 'react';
import { Star } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { deleteRecord, moderateReview } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Button, FilterTabs, Panel, Results, StatusBadge, useFeedback, usePaged } from '../components/ui';

const statusOf = (r) => r.status || 'pending';

export default function Reviews() {
  const { isAdmin } = useAuth();
  const { reviews, packages } = useData();
  const { run, confirm, busy } = useFeedback();
  const [filter, setFilter] = useState('pending');
  const count = (s) => reviews.data.filter((r) => statusOf(r) === s).length;
  const shown = reviews.data.filter((r) => filter === 'all' || statusOf(r) === filter);
  const [page, pager] = usePaged(shown, 20);

  return (
    <div className="space-y-6">
      <Panel className="p-4"><FilterTabs label="Status" value={filter} onChange={setFilter} options={[['pending', 'To check', count('pending')], ['approved', 'Approved', count('approved')], ['rejected', 'Rejected', count('rejected')], ['all', 'All', reviews.data.length]]} /></Panel>
      <Results state={reviews} count={shown.length} empty="No reviews here.">
        <div className="grid md:grid-cols-2 gap-4">
          {page.map((r) => (
            <Panel key={r.id} className="p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="font-bold">{r.name || 'Name not given'}</h2><p className="text-xs text-stone-600">{packages.data.find((p) => p.id === r.packageId)?.title || r.packageId || 'No safari given'} · {formatDateTime(r.createdAt)}</p></div>
                <span className="flex" role="img" aria-label={`${Number(r.rating) || 0} out of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${n <= Number(r.rating) ? 'text-amber-600 fill-amber-500' : 'text-stone-300'}`} />)}</span>
              </div>
              <p className="text-sm text-stone-800 whitespace-pre-line break-words flex-1">{r.comment}</p>
              <p className="text-xs text-stone-600">{r.verifiedBooking ? 'Has a completed booking for this safari.' : 'No completed booking found for this account and safari.'} {r.moderationNote}</p>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={statusOf(r)} />
                <span className="flex-1" />
                {statusOf(r) !== 'approved' && <Button variant="success" disabled={busy} onClick={() => run(() => moderateReview(r.id, 'approved'), 'Review approved and published.')}>Approve</Button>}
                {statusOf(r) !== 'rejected' && <Button disabled={busy} onClick={() => run(() => moderateReview(r.id, 'rejected'), 'Review rejected.')}>Reject</Button>}
                {isAdmin && <Button onClick={() => confirm({ title: 'Delete this review?', message: `The review by ${r.name || 'this visitor'} will be removed permanently. Rejecting hides it but keeps a record.`, button: 'Delete permanently', success: 'Review deleted.', action: () => deleteRecord('reviews', r.id) })}>Delete</Button>}
              </div>
            </Panel>
          ))}
        </div>
        {pager}
      </Results>
    </div>
  );
}
