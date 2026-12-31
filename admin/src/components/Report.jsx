import { downloadCsv } from '../lib/format';
import { Button, Panel } from './ui';

export const share = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : 'No data');

/** A plain table is readable by everyone and can be downloaded as it is. */
export default function Report({ title, note, head, rows, empty = 'Nothing in this period.' }) {
  return (
    <Panel className="p-5 space-y-3 min-w-0">
      <div className="flex items-center justify-between gap-3"><h2 className="font-bold">{title}</h2><Button disabled={!rows.length} aria-label={`Download ${title}`} onClick={() => downloadCsv(title.toLowerCase().replace(/ /g, '-'), head, rows)}>Download</Button></div>
      {note && <p className="text-xs text-stone-700">{note}</p>}
      {rows.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={title}><table className="w-full text-sm text-left"><thead className="text-xs text-stone-700"><tr>{head.map((h) => <th key={h} scope="col" className="py-2 pr-4">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-200">{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={`py-2 pr-4 ${i ? '' : 'font-semibold'}`}>{c}</td>)}</tr>)}</tbody></table></div>
      ) : <p className="text-sm text-stone-600">{empty}</p>}
    </Panel>
  );
}
