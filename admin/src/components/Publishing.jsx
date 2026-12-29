/** Draft, publish, preview and earlier versions for website content. */
import { useMemo } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useLive } from '../hooks/useData';
import { saveRecord } from '../lib/api';
import { formatDateTime, millis } from '../lib/format';
import { Section, useStaffNames } from './records';
import { Button, useFeedback } from './ui';

export const SEO_FIELDS = [
  { name: 'seoTitle', label: 'Title in search results', maxLength: 70, wide: true, hint: 'Up to 70 letters. Leave empty to use the normal title.' },
  { name: 'seoDescription', label: 'Description in search results', type: 'textarea', rows: 2, maxLength: 170, hint: 'Up to 170 letters.' },
];
export const BODY_HINT = 'Leave an empty line between paragraphs. Start a line with "## " for a heading or "- " for a list item.';

export function PublishButton({ type, record, changed, builtIn }) {
  const { run, confirm, busy } = useFeedback();
  const live = record.status === 'published';
  const go = () => run(() => saveRecord(type, { status: 'published' }, record.id), 'Published on the website.');
  const back = () => confirm({
    title: 'Take this off the website?', button: 'Take offline', success: 'Taken off the website.',
    message: builtIn ? 'The page goes back to its original text.' : 'Visitors will no longer be able to open it.',
    action: () => saveRecord(type, { status: 'draft' }, record.id),
  });
  return <Button variant={live ? 'secondary' : 'success'} disabled={busy || changed} title={changed ? 'Save your changes first' : undefined} onClick={live ? back : go}>{live ? 'Take offline' : 'Publish'}</Button>;
}

export function Versions({ type, record, onRestored }) {
  const { confirm } = useFeedback();
  const nameOf = useStaffNames();
  const source = useMemo(() => query(collection(db, 'contentRevisions'), where('recordId', '==', record.id)), [record.id]);
  const live = useLive(source);
  const versions = live.data.filter((v) => v.collection === type).sort((a, b) => millis(b.savedAt) - millis(a.savedAt)).slice(0, 20);
  if (!versions.length) return null;
  return (
    <Section title="Earlier versions">
      <ul className="space-y-2">
        {versions.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3">
            <span>Replaced {formatDateTime(v.savedAt)} by {nameOf(v.savedBy)}</span>
            <Button onClick={() => confirm({
              title: 'Bring this version back?', message: 'The text and photos change to this version. The current version is kept in this list.', button: 'Bring back', variant: 'primary', success: 'Earlier version restored.',
              // Whether it is public stays as it is now.
              action: async () => { const { status, ...content } = v.data; await saveRecord(type, content, record.id); onRestored(); },
            })}>Bring back</Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
