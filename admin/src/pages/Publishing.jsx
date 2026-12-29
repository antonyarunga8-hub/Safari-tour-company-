import { useMemo } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { OpenLink, useStaffNames } from '../components/records';
import { Button, Panel, Results, StatusBadge, useFeedback } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData, useLive } from '../hooks/useData';
import { restoreContent } from '../lib/api';
import { formatDateTime, millis } from '../lib/format';
import { DRAFT_STATE } from '../lib/options';

const KINDS = { packages: ['packages', 'Package'], destinations: ['destinations', 'Destination'], pages: ['pages', 'Page'], gallery: ['gallery', 'Photo'], faqs: ['faqs', 'Question'], teamProfiles: ['people', 'Profile'], offers: ['offers', 'Offer'] };

export default function Publishing() {
  const { drafts, automation } = useData();
  const { isAdmin } = useAuth();
  const { confirm } = useFeedback();
  const nameOf = useStaffNames();
  const source = useMemo(() => (isAdmin ? query(collection(db, 'contentRevisions'), where('deleted', '==', true)) : null), [isAdmin]);
  const deleted = useLive(source);
  return (
    <div className="space-y-6">
      <Panel className="p-4 text-sm text-stone-700">{automation.contentApproval ? 'Website changes need a manager\'s approval before they are published.' : 'Website editors can publish by themselves. An administrator can ask for a manager\'s approval on the Automation page.'}</Panel>
      {['in_review', 'scheduled', 'changes_requested', 'draft'].map((state) => {
        const list = drafts.data.filter((d) => d.state === state);
        if (!list.length && state !== 'in_review') return null;
        return (
          <section key={state} className="space-y-3">
            <h2 className="font-bold">{DRAFT_STATE[state]} ({list.length})</h2>
            <Results state={drafts} count={list.length} empty="Nothing is waiting.">
              <Panel><ul className="divide-y divide-stone-200">{list.map((d) => (
                <li key={d.id} className="p-4 flex flex-wrap items-center gap-3 text-sm">
                  <span className="flex-1 min-w-[14rem]"><OpenLink href={`#${KINDS[d.type][0]}/${d.recordId}`}>{d.label}</OpenLink><span className="block text-xs text-stone-600 mt-1">{KINDS[d.type][1]} · {nameOf(d.submittedBy || d.updatedBy)}, {formatDateTime(d.updatedAt)}{d.publishAt && ` · Goes public ${formatDateTime(d.publishAt)}`}</span>{d.note && <span className="block text-xs mt-1">{d.note}</span>}</span>
                  <StatusBadge status={d.live ? 'published' : 'draft'} label={d.live ? 'Older version is public' : 'Not public yet'} />
                </li>
              ))}</ul></Panel>
            </Results>
          </section>
        );
      })}
      {isAdmin && (
        <section className="space-y-3">
          <h2 className="font-bold">Deleted content ({deleted.data.length})</h2>
          <Results state={deleted} count={deleted.data.length} empty="Nothing was deleted.">
            <Panel><ul className="divide-y divide-stone-200">{[...deleted.data].sort((a, b) => millis(b.savedAt) - millis(a.savedAt)).map((v) => (
              <li key={v.id} className="p-4 flex flex-wrap items-center gap-3 text-sm">
                <span className="flex-1 min-w-[14rem]"><strong>{v.label}</strong><span className="block text-xs text-stone-600 mt-1">{KINDS[v.collection]?.[1]} · deleted {formatDateTime(v.savedAt)} by {nameOf(v.savedBy)}</span></span>
                <Button onClick={() => confirm({ title: `Bring back ${v.label}?`, message: 'It comes back hidden, so you can check it before publishing.', button: 'Bring back', variant: 'primary', success: 'It is back, and hidden from visitors.', action: () => restoreContent(v.id) })}>Bring back</Button>
              </li>
            ))}</ul></Panel>
          </Results>
        </section>
      )}
    </div>
  );
}
