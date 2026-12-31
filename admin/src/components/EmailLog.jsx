import { useMemo } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { useLive } from '../hooks/useData';
import { emailAction } from '../lib/api';
import { formatDateTime, millis } from '../lib/format';
import { EMAIL_KINDS, EMAIL_STATES } from '../lib/options';
import { Section } from './records';
import { Button, StatusBadge, useFeedback } from './ui';

const COLOR = { delivered: 'published', accepted: 'verified', sending: 'verified', retry: 'requested', deferred: 'requested', refused: 'lost', failed: 'lost', bounced: 'lost', dropped: 'lost', complained: 'lost' };
export const EmailState = ({ state }) => <StatusBadge status={COLOR[state]} label={EMAIL_STATES[state]?.[0] || state} />;

export function SendAgain({ email }) {
  const { run, busy } = useFeedback();
  const { can } = useAuth();
  if (!['retry', 'failed'].includes(email.state) || !can(email.area === 'staff' ? 'manager' : email.area)) return null;
  return <Button disabled={busy} aria-label={`Try again: ${email.subject}`} onClick={() => run(async () => {
    const { result } = await emailAction({ action: 'again', id: email.id });
    if (result !== 'sent') throw Object.assign(new Error('The email service did not accept it this time either.'), { code: 'failed-precondition' });
  }, 'Handed to the email service.')}>Try again</Button>;
}

/** Emails about one record, with what is really known about each. Hidden when there are none. */
export default function EmailLog({ relatedId, area }) {
  const source = useMemo(() => query(collection(db, 'emails'), where('relatedId', '==', relatedId), where('area', '==', area)), [relatedId, area]);
  const { data } = useLive(source);
  if (!data.length) return null;
  return (
    <Section title="Emails we sent">
      <ul className="space-y-2">{[...data].sort((a, b) => millis(b.createdAt) - millis(a.createdAt)).map((e) => (
        <li key={e.id} className="p-3 rounded-xl border border-stone-200 bg-stone-50 flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-[12rem]"><strong>{EMAIL_KINDS[e.kind] || e.subject}</strong><span className="block text-xs text-stone-700">{formatDateTime(e.createdAt)}, to {e.to}{e.reason && `. ${e.reason}`}</span></span>
          <EmailState state={e.state} /><SendAgain email={e} />
        </li>
      ))}</ul>
    </Section>
  );
}
