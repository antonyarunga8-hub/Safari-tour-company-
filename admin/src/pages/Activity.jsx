import { useMemo } from 'react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { useLive } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { formatDateTime } from '../lib/format';
import { Panel, Results, usePaged } from '../components/ui';

const LIMIT = 500;
const detail = ({ reference, label, email, from, to, fields }) => [
  reference || label || email, from && to && `${from} to ${to}`, !to && fields?.length && `changed ${fields.join(', ')}`,
].filter(Boolean).join(' · ');

export default function Activity() {
  const { user } = useAuth();
  const source = useMemo(() => query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(LIMIT)), []);
  const logs = useLive(source);
  const [page, pager] = usePaged(logs.data, 50);
  return (
    <Results state={logs} count={logs.data.length} empty="Nothing recorded yet.">
      <Panel className="overflow-hidden">
        <p className="p-4 text-sm text-stone-700 border-b border-stone-200">The latest {LIMIT} administrator actions. Entries are written by the server and cannot be edited here.</p>
        <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Activity table">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="bg-stone-50 text-xs text-stone-700 border-b border-stone-200"><tr>{['When', 'Who', 'Action', 'Record', 'Details'].map((h) => <th key={h} scope="col" className="px-4 py-3">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-stone-200">
              {page.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3 break-all">{l.actorEmail || (l.actorUid === user.uid ? user.email : l.actorUid)}</td>
                  <td className="px-4 py-3 font-semibold">{l.action}</td>
                  <td className="px-4 py-3 font-mono text-xs break-all">{l.target}</td>
                  <td className="px-4 py-3 text-xs">{detail(l.details || {})}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pager}
      </Panel>
    </Results>
  );
}
