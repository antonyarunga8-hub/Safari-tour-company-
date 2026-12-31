import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { integrationStatus, publishSocial, saveRecord } from '../lib/api';
import { useSetting } from '../hooks/useData';
import { formatDateTime } from '../lib/format';
import { CHANNELS, CONTENT_STATUS, METRICS, STEPS } from '../lib/options';
import { AskModal, RecordModal, Section, options, useStaffNames } from './records';
import { Versions } from './Publishing';
import { Alert, Button, StatusBadge, useFeedback } from './ui';

const SITE = 'https://safari-tour-701eb.web.app';
/** Tagged so that requests from this post are counted for its campaign. */
export const trackedLink = (item) => {
  const url = new URL(item.linkPath || '/', SITE);
  const medium = { email: 'email', whatsapp: 'chat', website: 'site' }[item.channel] || 'social';
  Object.entries({ source: item.channel, medium, campaign: item.campaignId, content: item.id }).forEach(([key, value]) => url.searchParams.set(`utm_${key}`, value));
  return url.href;
};
const fields = (campaigns, items, id) => [
  { name: 'title', label: 'Title', required: true, maxLength: 200, wide: true },
  { name: 'campaignId', label: 'Campaign', type: 'select', required: true, options: campaigns.map((c) => [c.id, c.name]) },
  { name: 'channel', label: 'Channel', type: 'select', required: true, options: options(CHANNELS) },
  { name: 'scheduledDate', label: 'Publishing date', type: 'date', required: true },
  { name: 'scheduledTime', label: 'Time (Nairobi)', type: 'time' },
  { name: 'format', label: 'Format', maxLength: 60, hint: 'For example photo post, carousel or short video.' },
  { name: 'theme', label: 'Weekly theme', maxLength: 120 },
  { name: 'audience', label: 'Target audience', maxLength: 300, wide: true },
  { name: 'ownerUid', label: 'Owner', type: 'staff', area: 'marketing' },
  { name: 'reviewerUid', label: 'Reviewer', type: 'staff', area: 'marketing_lead' },
  { name: 'copyUid', label: 'Copywriter', type: 'staff', area: 'marketing' },
  { name: 'copyDue', label: 'Text due', type: 'date' },
  { name: 'visualUid', label: 'Designer or photographer', type: 'staff', area: 'marketing' },
  { name: 'visualDue', label: 'Photo or video due', type: 'date' },
  { name: 'dependsOnId', label: 'Has to follow', type: 'select', wide: true, blank: 'Nothing', options: items.filter((i) => i.id !== id).map((i) => [i.id, `${i.scheduledDate} ${CHANNELS[i.channel]}: ${i.title}`]) },
  { name: 'brief', label: 'Brief', type: 'textarea', maxLength: 3000 },
  { name: 'caption', label: 'Caption or text', type: 'textarea', rows: 7, maxLength: 5000 },
  { name: 'callToAction', label: 'Call to action', maxLength: 200 },
  { name: 'hashtags', label: 'Hashtags', maxLength: 300 },
  { name: 'linkPath', label: 'Website page it links to', maxLength: 300, hint: 'Starts with /, for example /packages.html' },
  { name: 'creative', label: 'Photo and video needs', type: 'textarea', maxLength: 3000 },
  { name: 'imageUrl', label: 'Photo', type: 'image', folder: 'marketing' },
];
const ASK = {
  changes_requested: { title: 'Ask for changes', button: 'Send back', fields: [{ name: 'reviewNote', label: 'What needs to change?', type: 'textarea', required: true, maxLength: 1000 }] },
  published: {
    title: 'Mark as published', button: 'Mark published', message: 'Post it on the channel first.',
    fields: [{ name: 'publishedUrl', label: 'Address of the live post', type: 'url', hint: 'Starts with https://. Needed for social posts and web pages.' }, { name: 'publishedNote', label: 'Where it was sent', maxLength: 300, hint: 'For WhatsApp and email, for example "WhatsApp status" or "Newsletter, 120 addresses".' }],
  },
};
const LABELS = { in_review: 'Send for review', approved: 'Approve', changes_requested: 'Ask for changes', published: 'Mark as published', draft: 'Back to draft', cancelled: 'Cancel item' };

/** Only for a connected channel that an administrator switched on. Everything else stays as it was. */
function PostNow({ item }) {
  const { run, confirm, busy } = useFeedback();
  const social = useSetting('social');
  const [connected, setConnected] = useState(false);
  const state = item.posting?.state;
  const wanted = social?.posting && item.channel === 'facebook';
  useEffect(() => { if (wanted) integrationStatus().then((s) => setConnected(s.facebook), () => {}); }, [wanted]);
  const unclear = ['sending', 'unknown'].includes(state);
  const post = async () => {
    const { result, reason } = await publishSocial({ id: item.id, ...(unclear ? { notPosted: true } : {}) });
    if (result !== 'posted') throw Object.assign(new Error(reason || 'Facebook gave no clear answer. Look on the Page before you post again.'), { code: 'failed-precondition' });
  };
  return (
    <>
      {unclear && <Alert>Facebook gave no clear answer. Look on the Page. If the post is there, press "Mark as published" and add its address.</Alert>}
      {state === 'refused' && <Alert>Not posted. {item.posting.reason}</Alert>}
      {wanted && connected && <Button variant="primary" disabled={busy} onClick={() => confirm({
        title: unclear ? 'Is it really not on the Page?' : 'Post to Facebook now?', message: `"${item.title}" becomes public on your Facebook Page at once.`, button: 'Post now', variant: 'primary', success: 'Posted. Its address was saved.', action: post,
      })}>{unclear ? 'It is not there, post again' : 'Post to Facebook'}</Button>}
    </>
  );
}

export default function ContentModal({ item, items, campaigns, defaults, onClose, onSaved }) {
  const { run, busy } = useFeedback();
  const { can } = useAuth();
  const canApprove = can('marketing_lead');
  const nameOf = useStaffNames();
  const [asking, setAsking] = useState(null);
  if (!item) return <RecordModal type="contentItems" title="New content item" fields={fields(campaigns, items)} defaults={defaults} onClose={onClose} onSaved={onSaved} size="max-w-3xl" />;
  const published = item.status === 'published';
  const steps = STEPS.contentItems[item.status].filter((s) => canApprove || !['approved', 'changes_requested'].includes(s));
  const move = (status) => (ASK[status] ? setAsking(status) : run(() => saveRecord('contentItems', { status }, item.id), `Now: ${CONTENT_STATUS[status]}.`));
  const copy = () => run(() => navigator.clipboard.writeText([item.caption, item.hashtags, trackedLink(item)].filter(Boolean).join('\n\n')), 'Text and link copied.');
  return (
    <>
      <RecordModal key={item.status} type="contentItems" title={item.title} subtitle={<StatusBadge status={item.status} label={CONTENT_STATUS[item.status]} />} size="max-w-3xl" record={item} fields={fields(campaigns, items, item.id)} readOnly={published}
        onClose={onClose} success="Content saved." remove={{ name: 'this content item' }}
        actions={({ changed }) => steps.map((s) => <Button key={s} disabled={busy || changed} title={changed ? 'Save your changes first' : undefined} variant={{ approved: 'success', published: 'success', in_review: 'info', cancelled: 'danger' }[s] || 'secondary'} onClick={() => move(s)}>{LABELS[s]}</Button>)}
        top={(
          <div className="space-y-2">
            {item.reviewNote && item.status === 'changes_requested' && <p className="p-3 rounded-xl bg-amber-50 border border-amber-200"><strong>Changes requested:</strong> {item.reviewNote}</p>}
            {item.approvedBy && <p className="text-xs text-stone-700">Approved by {nameOf(item.approvedBy)}, {formatDateTime(item.approvedAt)}. Changing the text, photo, link or channel needs a new approval.</p>}
            {published && <p className="text-xs text-stone-700">Published by {nameOf(item.publishedBy)}, {formatDateTime(item.publishedAt)}. {item.publishedUrl ? <a className="underline text-safari-800" href={item.publishedUrl} target="_blank" rel="noopener noreferrer">Open the post</a> : item.publishedNote}</p>}
            {item.status === 'approved' && canApprove && <PostNow item={item} />}
            {['approved', 'published'].includes(item.status) && <Button onClick={copy}>Copy text and link</Button>}
          </div>
        )}>
        {published && <Section title="Results" action={<Button onClick={() => setAsking('metrics')}>Enter results</Button>}>
          <p className="text-xs text-stone-600">Copied by hand from the channel's own statistics.{item.metricsAt && ` Last entered by ${nameOf(item.metricsBy)}, ${formatDateTime(item.metricsAt)}.`}</p>
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2">{options(METRICS).map(([key, label]) => <div key={key} className="p-3 bg-stone-50 rounded-xl border border-stone-200"><dt className="text-xs text-stone-600">{label}</dt><dd className="font-bold">{item.metrics?.[key] ?? 'Not entered'}</dd></div>)}</dl>
        </Section>}
        {!published && <Versions type="contentItems" record={item} onRestored={onClose} />}
      </RecordModal>
      {asking && asking !== 'metrics' && <AskModal {...ASK[asking]} success={`Now: ${CONTENT_STATUS[asking]}.`} onClose={() => setAsking(null)} onSubmit={(v) => saveRecord('contentItems', { ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)), status: asking }, item.id)} />}
      {asking === 'metrics' && <AskModal title="Enter results" button="Save results" success="Results saved." onClose={() => setAsking(null)}
        fields={options(METRICS).map(([name, label]) => ({ name, label, type: 'number', min: 0, step: name === 'spendUsd' ? '0.01' : 1, initial: item.metrics?.[name] }))}
        onSubmit={(v) => saveRecord('contentItems', { metrics: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)) }, item.id)} />}
    </>
  );
}
