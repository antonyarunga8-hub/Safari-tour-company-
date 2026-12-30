import { Due, OpenLink, options, roleHolds } from '../components/records';
import { Panel, Results, StatusBadge } from '../components/ui';
import { useData, useSorted } from '../hooks/useData';
import { addDays, today } from '../lib/format';
import { CHANNELS, CONTENT_STATUS, FUNCTIONS } from '../lib/options';

const ROLES_ON_ITEM = [['ownerUid', 'scheduledDate', 'Owner'], ['copyUid', 'copyDue', 'Text'], ['visualUid', 'visualDue', 'Photo or video'], ['reviewerUid', 'scheduledDate', 'Review']];

/** Text and photos are finished once an item is sent for review. */
const stillToDo = (item, who) => !(['copyUid', 'visualUid'].includes(who) && ['in_review', 'approved'].includes(item.status));

export default function Department() {
  const { staff, tasks } = useData();
  const items = useSorted('contentItems');
  const people = staff.data.filter((p) => roleHolds(p, 'marketing') && (!p.admin || p.functions?.length));
  const open = items.data.filter((i) => !['published', 'cancelled'].includes(i.status));
  const workOf = (uid) => open.flatMap((i) => ROLES_ON_ITEM.filter(([who]) => i[who] === uid && stillToDo(i, who)).map(([, date, part]) => ({ item: i, part, due: i[date] || i.scheduledDate }))).sort((a, b) => a.due.localeCompare(b.due));
  const soon = addDays(today(), 7);
  const gaps = open.filter((i) => i.scheduledDate <= addDays(today(), 14) && ROLES_ON_ITEM.some(([who]) => !i[who]));
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-bold">Functions</h2>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
          {options(FUNCTIONS).map(([id, [name, text]]) => {
            const holders = staff.data.filter((p) => p.active && p.functions?.includes(id));
            return <Panel key={id} className="p-4 space-y-2 text-sm"><h3 className="font-bold">{name}</h3><p className="text-stone-700">{text}</p>{holders.length ? <p className="font-semibold">{holders.map((p) => p.name).join(', ')}</p> : <StatusBadge status="pending" label="Not filled" />}</Panel>;
          })}
        </div>
        <p className="text-xs text-stone-700">An administrator assigns functions on the <a className="underline text-safari-800" href="#team">Team page</a>. One person can hold several.</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-bold">Workload</h2>
        <Results state={staff} count={people.length} empty="Nobody is on the marketing team yet.">
          <div className="grid lg:grid-cols-2 gap-4">
            {people.map((p) => {
              const work = workOf(p.id);
              const late = work.filter((w) => w.due < today()).length;
              const chores = tasks.data.filter((t) => t.assigneeUid === p.id && t.area === 'marketing' && ['open', 'in_progress'].includes(t.status)).length;
              return (
                <Panel key={p.id} className="p-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-2"><h3 className="font-bold">{p.name}</h3><span>{work.length} content job{work.length === 1 ? '' : 's'}, {chores} task{chores === 1 ? '' : 's'}</span></div>
                  <p className="text-xs">{work.filter((w) => w.due >= today() && w.due <= soon).length} due in 7 days{late > 0 && <strong className="text-rose-800">, {late} late</strong>}</p>
                  <ul className="space-y-1">{work.slice(0, 5).map((w) => <li key={`${w.item.id}${w.part}`} className="flex flex-wrap justify-between gap-2"><OpenLink href={`#calendar/${w.item.id}`}>{w.item.title}</OpenLink><span className="text-xs">{w.part}, <Due date={w.due} /></span></li>)}</ul>
                </Panel>
              );
            })}
          </div>
        </Results>
      </section>
      <section className="space-y-3">
        <h2 className="font-bold">Due in 14 days, with a job nobody has ({gaps.length})</h2>
        <Results state={items} count={gaps.length} empty="Everything due soon has an owner, writer, designer and reviewer.">
          <Panel><ul className="divide-y divide-stone-200">{gaps.slice(0, 20).map((i) => <li key={i.id} className="p-4 flex flex-wrap justify-between gap-2 text-sm"><span><OpenLink href={`#calendar/${i.id}`}>{i.title}</OpenLink> <span className="text-xs text-stone-700">{CHANNELS[i.channel]}, <Due date={i.scheduledDate} /></span></span><span className="text-xs">Missing: {ROLES_ON_ITEM.filter(([who]) => !i[who]).map(([, , part]) => part.toLowerCase()).join(', ')} · {CONTENT_STATUS[i.status]}</span></li>)}</ul></Panel>
        </Results>
      </section>
    </div>
  );
}
