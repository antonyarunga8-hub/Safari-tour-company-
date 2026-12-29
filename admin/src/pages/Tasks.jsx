import { useState } from 'react';
import { Plus } from 'lucide-react';
import TaskModal, { RelatedLink } from '../components/TaskModal';
import { Due, options, useStaffNames } from '../components/records';
import { Button, FilterTabs, Panel, Results, SearchBox, StatusBadge, inputClass, useFeedback, usePaged } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { saveRecord } from '../lib/api';
import { today } from '../lib/format';
import { AREAS, TASK_STATUS } from '../lib/options';

const isOpen = (t) => ['open', 'in_progress'].includes(t.status);

export default function Tasks({ openId, onOpen }) {
  const { tasks } = useData();
  const { user } = useAuth();
  const { run, busy } = useFeedback();
  const nameOf = useStaffNames();
  const [view, setView] = useState('mine');
  const [area, setArea] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const VIEWS = {
    mine: (t) => isOpen(t) && t.assigneeUid === user.uid,
    unassigned: (t) => isOpen(t) && !t.assigneeUid,
    late: (t) => isOpen(t) && t.dueDate && t.dueDate < today(),
    open: isOpen,
    closed: (t) => !isOpen(t),
  };
  const count = (v) => tasks.data.filter(VIEWS[v]).length;
  const shown = tasks.data.filter((t) => VIEWS[view](t) && (!area || t.area === area) && t.title.toLowerCase().includes(search.trim().toLowerCase()));
  const [page, pager] = usePaged(shown, 20);
  const current = tasks.data.find((t) => t.id === openId);

  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <SearchBox label="Search tasks" value={search} onChange={setSearch} />
          <select aria-label="Team" className={`${inputClass} !w-auto`} value={area} onChange={(e) => setArea(e.target.value)}><option value="">All teams</option>{options(AREAS).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
          <Button variant="primary" onClick={() => setAdding(true)}><Plus className="w-4 h-4" aria-hidden="true" /> New task</Button>
        </div>
        <FilterTabs label="Show" value={view} onChange={setView} options={[['mine', 'My tasks', count('mine')], ['unassigned', 'Not assigned', count('unassigned')], ['late', 'Late', count('late')], ['open', 'All open', count('open')], ['closed', 'Closed']]} />
      </Panel>
      <Results state={tasks} count={shown.length} empty="No tasks here.">
        <Panel>
          <ul className="divide-y divide-stone-200">
            {page.map((t) => (
              <li key={t.id} className="p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex-1 min-w-[14rem]">
                  <button type="button" className="font-bold text-left text-stone-900 underline decoration-stone-400" onClick={() => onOpen(t.id)}>{t.title}</button>
                  <p className="text-xs text-stone-600 mt-1">{AREAS[t.area]} · {nameOf(t.assigneeUid)} · Due <Due date={t.dueDate} closed={!isOpen(t)} />{t.origin === 'automation' && ' · Added automatically'}</p>
                </div>
                <div className="text-xs"><RelatedLink task={t} /></div>
                {t.priority === 'high' && <StatusBadge status="high" label="High priority" />}
                <StatusBadge status={t.status} label={TASK_STATUS[t.status]} />
                {isOpen(t) && <Button disabled={busy} aria-label={`Mark done: ${t.title}`} onClick={() => run(() => saveRecord('tasks', { status: 'done' }, t.id), 'Task done.')}>Mark done</Button>}
              </li>
            ))}
          </ul>
          {pager}
        </Panel>
      </Results>
      {current && <TaskModal key={current.id} task={current} onClose={() => onOpen(null)} />}
      {adding && <TaskModal defaults={{ assigneeUid: user.uid }} onClose={() => setAdding(false)} />}
    </div>
  );
}
