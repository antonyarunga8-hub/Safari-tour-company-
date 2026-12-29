import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { deleteRecord, setInquiryStatus } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Button, FilterTabs, Panel, Results, SearchBox, StatusBadge, useFeedback, usePaged } from '../components/ui';

const SUBJECTS = { booking: 'Booking question', custom: 'Custom safari', support: 'Support', other: 'Other' };
const NEXT = { new: ['responded', 'closed'], responded: ['closed', 'new'], closed: ['new'] };
const LABELS = { new: 'Reopen', responded: 'Mark answered', closed: 'Close' };
const statusOf = (i) => (NEXT[i.status] ? i.status : 'new');
const subjectOf = (i) => SUBJECTS[i.subject] || i.subject || 'No subject';

export default function Inquiries() {
  const { isAdmin } = useAuth();
  const { inquiries } = useData();
  const { run, confirm, busy } = useFeedback();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const count = (s) => inquiries.data.filter((i) => statusOf(i) === s).length;
  const shown = inquiries.data.filter((i) => (filter === 'all' || statusOf(i) === filter)
    && [i.name, i.email, i.message, subjectOf(i)].some((v) => String(v || '').toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown, 20);

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Search messages" value={search} onChange={setSearch} />
        <FilterTabs label="Status" value={filter} onChange={setFilter} options={[['all', 'All', inquiries.data.length], ['new', 'New', count('new')], ['responded', 'Answered', count('responded')], ['closed', 'Closed', count('closed')]]} />
      </Panel>
      <Results state={inquiries} count={shown.length} empty="No messages here.">
        <div className="space-y-4">
          {page.map((i) => (
            <Panel key={i.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0"><h2 className="font-bold">{i.name || 'Name not given'}</h2><p className="text-xs text-stone-600 break-words">{i.email}{i.phone && ` · ${i.phone}`} · {formatDateTime(i.createdAt)}</p></div>
                <StatusBadge status={statusOf(i)} />
              </div>
              <div className="bg-stone-50 p-4 rounded-xl text-sm"><p className="font-bold">{subjectOf(i)}</p><p className="whitespace-pre-line break-words">{i.message}</p></div>
              <div className="flex flex-wrap gap-2">
                <a className="inline-flex items-center px-4 py-2.5 rounded-xl text-xs font-bold bg-safari-800 hover:bg-safari-900 text-white" href={`mailto:${encodeURIComponent(i.email || '')}?subject=${encodeURIComponent(`Re: ${subjectOf(i)} - Wild Safari Tours`)}`}>Reply by email</a>
                {NEXT[statusOf(i)].map((s) => <Button key={s} disabled={busy} onClick={() => run(() => setInquiryStatus(i.id, s), 'Message updated.')}>{LABELS[s]}</Button>)}
                {isAdmin && <Button onClick={() => confirm({ title: 'Delete this message?', message: `The message from ${i.name || 'this visitor'} will be removed permanently.`, button: 'Delete permanently', success: 'Message deleted.', action: () => deleteRecord('inquiries', i.id) })}>Delete</Button>}
              </div>
            </Panel>
          ))}
        </div>
        {pager}
      </Results>
    </div>
  );
}
