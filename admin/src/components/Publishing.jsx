/** Draft, preview, approval, schedule, publish and earlier versions for website content. */
import { useMemo, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { useData, useLive } from '../hooks/useData';
import { contentAction, saveRecord } from '../lib/api';
import { addDays, formatDateTime, millis, today } from '../lib/format';
import { DRAFT_STATE } from '../lib/options';
import { AskModal, RecordModal, Section, useStaffNames } from './records';
import { Button, StatusBadge, useFeedback } from './ui';

export const SEO_FIELDS = [
  { name: 'seoTitle', label: 'Title in search results', maxLength: 70, wide: true, hint: 'Up to 70 letters. Leave empty to use the normal title.' },
  { name: 'seoDescription', label: 'Description in search results', type: 'textarea', rows: 2, maxLength: 170, hint: 'Up to 170 letters.' },
  { name: 'socialTitle', label: 'Title when shared', maxLength: 90, wide: true, hint: 'Shown on Facebook, WhatsApp and LinkedIn. Leave empty to use the search title.' },
  { name: 'socialDescription', label: 'Description when shared', type: 'textarea', rows: 2, maxLength: 200 },
  { name: 'socialImage', label: 'Photo when shared', type: 'image', folder: 'content' },
];
export const BODY_HINT = 'Leave an empty line between paragraphs. Start a line with "## " for a heading or "- " for a list item.';

/** The field that makes each kind of content public. */
const SWITCH = { packages: ['isActive', true, false], gallery: ['hidden', false, true] };
export const switchOf = (type) => SWITCH[type] || ['status', 'published', 'draft'];
export const isLive = (type, record) => {
  if (!record || record.fresh) return false;
  const [field, on] = switchOf(type);
  return record[field] === undefined ? Boolean(SWITCH[type]) : record[field] === on;
};
export function ContentStatus({ type, record }) {
  const { drafts } = useData();
  const draft = drafts.data.find((d) => d.id === `${type}_${record.id}`);
  return (
    <span className="inline-flex flex-wrap gap-1">
      <StatusBadge status={isLive(type, record) ? 'published' : 'draft'} label={record.fresh ? 'Original text' : isLive(type, record) ? 'Published' : record.builtIn ? 'Changes not published' : 'Not public'} />
      {draft && <StatusBadge status={draft.state === 'draft' ? 'pending' : draft.state} label={draft.state === 'draft' ? 'Unpublished changes' : DRAFT_STATE[draft.state]} />}
    </span>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => [String(h), `${String(h).padStart(2, '0')}:00`]);

/**
 * Editor for one piece of website content. Something visitors can already see is never changed by saving:
 * the changes wait in a draft until someone publishes them.
 */
export function ContentEditor({ type, title, record, fields, defaults, onClose, onSaved, preview, builtIn, remove, prepare = (r) => r, ...props }) {
  const { run, confirm, busy } = useFeedback();
  const { can } = useAuth();
  const { drafts, automation } = useData();
  const nameOf = useStaffNames();
  const [asking, setAsking] = useState(null);
  if (!record) return <RecordModal type={type} title={title} subtitle="It starts hidden. Publish it when it is ready." size="max-w-3xl" fields={fields} defaults={defaults} onClose={onClose} onSaved={onSaved} {...props} />;

  const { id } = record;
  const live = isLive(type, record);
  const draft = drafts.data.find((d) => d.id === `${type}_${id}`);
  const manager = can('manager');
  const locked = automation.contentApproval && !manager;
  const waiting = draft?.state === 'in_review';
  const act = (action, done, data) => run(() => contentAction(type, id, action, data), done);
  const send = live || draft
    ? async (data) => { await contentAction(type, id, 'save', { data }); return { id }; }
    : undefined;
  const offline = () => {
    const [field, , off] = switchOf(type);
    confirm({
      title: 'Take this off the website?', button: 'Take offline', success: 'Taken off the website.',
      message: builtIn ? 'The page goes back to its original text.' : 'Visitors will no longer be able to see it.',
      action: () => saveRecord(type, { [field]: off }, id),
    });
  };
  const actions = ({ changed }) => {
    if (record.fresh) return null;
    const button = (label, onClick, variant) => <Button key={label} variant={variant} disabled={busy || changed} title={changed ? 'Save your changes first' : undefined} onClick={onClick}>{label}</Button>;
    const ready = draft || !live;
    return [
      live && !draft && button('Take offline', offline),
      draft && button('Discard draft', () => confirm({ title: 'Throw this draft away?', message: live ? 'The website keeps showing what it shows now.' : 'The record goes back to what was saved before.', button: 'Throw away', success: 'Draft removed.', action: () => contentAction(type, id, 'discard') })),
      draft?.state === 'scheduled' && button('Cancel schedule', () => act('unschedule', 'It will not be published on its own.')),
      waiting && manager && button('Send back', () => setAsking('return')),
      ready && locked && !waiting && button('Send for review', () => act('submit', 'Sent to the managers for review.'), 'success'),
      ready && !locked && draft?.state !== 'scheduled' && button('Schedule', () => setAsking('schedule')),
      ready && !locked && button(waiting ? 'Approve and publish' : live ? 'Publish changes' : 'Publish', () => act('publish', 'Published on the website.'), 'success'),
    ].filter(Boolean);
  };
  return (
    <>
      <RecordModal key={`${draft ? millis(draft.updatedAt) : 'live'}`} type={type} title={title} size="max-w-3xl" record={prepare({ ...record, ...(draft?.data || {}) })} fields={fields} send={send}
        subtitle={<ContentStatus type={type} record={record} />} saveLabel={send ? 'Save draft' : undefined} success={send ? 'Draft saved. The website has not changed.' : 'Saved.'}
        onClose={onClose} remove={remove} actions={actions} {...props}
        top={(
          <div className="space-y-2">
            {live && !draft && <p className="text-xs text-stone-700">Visitors see this now. Your changes are kept as a draft until you publish them.</p>}
            {draft?.note && <p className="p-3 rounded-xl bg-amber-50 border border-amber-200"><strong>{draft.state === 'changes_requested' ? 'Changes requested:' : 'Please check:'}</strong> {draft.note}</p>}
            {waiting && <p className="text-xs text-stone-700">Sent for review by {nameOf(draft.submittedBy)}, {formatDateTime(draft.updatedAt)}. Saving again takes it out of review.</p>}
            {draft?.state === 'scheduled' && <p className="text-xs text-stone-700">Goes public on {formatDateTime(draft.publishAt)}, or at the first hourly check after that.</p>}
            {preview && <a className="inline-block text-safari-800 underline" href={`${preview}${preview.includes('?') ? '&' : '?'}preview=1`} target="_blank" rel="noopener noreferrer">Preview on the website</a>}
          </div>
        )}>
        {props.children}
        <Versions type={type} record={record} toDraft={Boolean(send)} onRestored={onClose} />
      </RecordModal>
      {asking === 'return' && <AskModal title="Send back" button="Send back" success="Sent back to the author." onClose={() => setAsking(null)} fields={[{ name: 'note', label: 'What needs to change?', type: 'textarea', required: true, maxLength: 1000 }]} onSubmit={(v) => contentAction(type, id, 'return', v)} />}
      {asking === 'schedule' && <AskModal title="Publish later" button="Schedule" success="Scheduled." onClose={() => setAsking(null)} message="Checked once an hour, in Nairobi time."
        fields={[{ name: 'date', label: 'Date', type: 'date', required: true, min: today(), initial: addDays(today(), 1) }, { name: 'hour', label: 'Hour', type: 'select', required: true, options: HOURS, initial: '9' }]}
        onSubmit={(v) => contentAction(type, id, 'schedule', { date: v.date, hour: Number(v.hour) })} />}
    </>
  );
}

export function Versions({ type, record, toDraft, onRestored }) {
  const { confirm } = useFeedback();
  const nameOf = useStaffNames();
  // Marketing staff may only read versions of marketing items, so the query has to say which kind it wants.
  const source = useMemo(() => query(collection(db, 'contentRevisions'), where('collection', '==', type), where('recordId', '==', record.id)), [type, record.id]);
  const live = useLive(source);
  const versions = [...live.data].sort((a, b) => millis(b.savedAt) - millis(a.savedAt)).slice(0, 20);
  if (live.error) return <Section title="Earlier versions"><p>The earlier versions could not be loaded.</p></Section>;
  if (!versions.length) return null;
  const [field] = switchOf(type);
  return (
    <Section title="Earlier versions">
      <ul className="space-y-2">
        {versions.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3">
            <span>Replaced {formatDateTime(v.savedAt)} by {nameOf(v.savedBy)}</span>
            <Button onClick={() => confirm({
              title: 'Bring this version back?', message: `The text and photos change to this version${toDraft ? ' in your draft. Publish it to show it on the website' : ''}. The current version is kept in this list.`, button: 'Bring back', variant: 'primary', success: 'Earlier version restored.',
              // Whether it is public stays as it is now.
              action: async () => { const { [field]: visible, ...content } = v.data; await (toDraft ? contentAction(type, record.id, 'save', { data: content }) : saveRecord(type, content, record.id)); onRestored(); },
            })}>Bring back</Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
