import { useMemo, useState } from 'react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { EmailState, SendAgain } from '../components/EmailLog';
import { RecordTable, options } from '../components/records';
import { Button, FilterTabs, Panel, Results, SearchBox, usePaged, useFeedback } from '../components/ui';
import { useLive } from '../hooks/useData';
import { emailAction } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { EMAIL_KINDS, EMAIL_STATES } from '../lib/options';

const PROBLEM = ['failed', 'refused', 'bounced', 'dropped', 'complained'];
const VIEWS = { problems: (e) => PROBLEM.includes(e.state), waiting: (e) => ['sending', 'retry', 'deferred'].includes(e.state), accepted: (e) => e.state === 'accepted', delivered: (e) => e.state === 'delivered', all: () => true };

export default function Emails() {
  const { confirm, busy } = useFeedback();
  const source = useMemo(() => query(collection(db, 'emails'), orderBy('createdAt', 'desc'), limit(500)), []);
  const live = useLive(source);
  const [view, setView] = useState('problems');
  const [search, setSearch] = useState('');
  const count = (v) => live.data.filter(VIEWS[v]).length;
  const shown = live.data.filter(VIEWS[view]).filter((e) => `${e.to} ${e.subject}`.toLowerCase().includes(search.trim().toLowerCase()));
  const [rows, pager] = usePaged(shown);
  const allow = (e) => confirm({
    title: `Write to ${e.to} again?`, message: 'Do this only when you know that the address works now. SendGrid keeps its own list: remove the address there too.', button: 'Allow', variant: 'primary', success: 'New emails to this address will be tried.',
    action: () => emailAction({ action: 'allow', email: e.to }),
  });
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs label="Show" value={view} onChange={setView} options={[['problems', 'Problems', count('problems')], ['waiting', 'Waiting', count('waiting')], ['accepted', 'No report yet', count('accepted')], ['delivered', 'Delivered', count('delivered')], ['all', 'Latest 500', live.data.length]]} />
        <SearchBox label="Search emails" value={search} onChange={setSearch} />
      </Panel>
      <Results state={live} count={shown.length} empty={live.data.length ? 'No emails here.' : 'No emails yet. They appear here once email is connected.'}>
        <RecordTable label="Emails" rows={rows} footer={pager} columns={[
          ['Email', (e) => <><strong>{EMAIL_KINDS[e.kind] || e.kind}</strong><span className="block text-xs text-stone-700">{e.subject}</span></>], ['To', (e) => <span className="break-all">{e.to}</span>], ['When', (e) => formatDateTime(e.createdAt)],
          ['Result', (e) => <><EmailState state={e.state} />{e.reason && <span className="block text-xs text-stone-700 mt-1">{e.reason}</span>}</>],
          ['Action', (e) => <span className="flex flex-wrap gap-2"><SendAgain email={e} />{['bounced', 'dropped', 'complained'].includes(e.state) && <Button disabled={busy} aria-label={`Address works now: ${e.to}`} onClick={() => allow(e)}>Address works now</Button>}</span>],
        ]} />
      </Results>
      <Panel className="p-5 space-y-3"><h2 className="font-bold">What the results mean</h2><dl className="grid md:grid-cols-2 gap-3 text-sm">{options(EMAIL_STATES).map(([id, [name, text]]) => <div key={id}><dt className="font-semibold">{name}</dt><dd className="text-stone-700">{text}</dd></div>)}</dl></Panel>
    </div>
  );
}
