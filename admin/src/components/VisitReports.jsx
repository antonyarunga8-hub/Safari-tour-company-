import { useMemo } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useLive, useSetting } from '../hooks/useData';
import { CHANNELS, VISIT_PAGES, VISIT_SOURCES } from '../lib/options';
import Report, { share } from './Report';
import { Alert, Panel } from './ui';

/** Whether an administrator switched visit counting on. Null until known. */
export function useCounting() {
  const site = useSetting('site');
  return site ? site.visitorStats === true : null;
}

const add = (into, from) => Object.entries(from || {}).forEach(([k, v]) => { into[k] = (into[k] || 0) + v; });
/** Totals for a period. One day is spread over several documents. */
export function useVisits(from, to) {
  const source = useMemo(() => query(collection(db, 'visitStats'), where('date', '>=', from), where('date', '<=', to)), [from, to]);
  const live = useLive(source);
  return useMemo(() => {
    const total = { views: 0, visits: 0, pages: {}, safaris: {}, sources: {}, devices: {}, campaigns: {}, steps: {} };
    live.data.forEach((d) => {
      total.views += d.views || 0;
      total.visits += d.visits || 0;
      ['pages', 'safaris', 'sources', 'devices', 'campaigns', 'steps'].forEach((k) => add(total[k], d[k]));
    });
    return { ...live, total };
  }, [live]);
}

const ranked = (counts, names = {}) => Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => [names[id] || id, n]);

/** `requests`: website requests per source from campaignReport, or null while loading. */
export default function VisitReports({ visits: { total, error }, requests }) {
  const counting = useCounting();
  if (error) return <Alert>Visits could not be loaded.</Alert>;
  const names = { ...CHANNELS, ...VISIT_SOURCES };
  const sources = [...new Set([...Object.keys(total.sources), ...Object.keys(requests || {})])]
    .map((id) => [names[id] || id, total.sources[id] || 0, requests ? requests[id]?.leads || 0 : '...', requests ? requests[id]?.won || 0 : '...']).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
  return (
    <>
      <Panel className="p-4 xl:col-span-2">
        <p className="text-sm text-stone-700">{counting === false ? 'Visits are not being counted now. An administrator can switch it on under Settings. ' : ''}Visits include only people who agreed to be counted, so the real number is higher. Requests include everyone, so do not divide one by the other. The steps table compares the same people.</p>
      </Panel>
      <Report title="Where visitors come from" note="Requests are bookings, quotes and messages sent on the website." head={['Source', 'Counted visits', 'Requests', 'Won']} rows={sources} />
      <Report title="From visit to request" note="Counted visitors only. Somebody who sends two requests counts twice." head={['Step', 'Number', 'Share of visits']}
        rows={total.visits ? [['Visited the website', total.visits, '100%'], ['Opened the booking form', total.steps.request_opened || 0, share(total.steps.request_opened || 0, total.visits)], ['Sent a request or message', total.steps.request_sent || 0, share(total.steps.request_sent || 0, total.visits)]] : []} />
      <Report title="Pages viewed" note={total.views ? `${total.views} page views. ${total.devices.phone || 0} of ${total.visits} visits were on a phone.` : undefined} head={['Page', 'Views']} rows={ranked(total.pages, VISIT_PAGES)} />
      <Report title="Safaris viewed" head={['Safari', 'Views']} rows={ranked(total.safaris)} />
    </>
  );
}
