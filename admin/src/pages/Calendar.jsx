import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import ContentModal from '../components/ContentModal';
import { AskModal, options, useStaffNames } from '../components/records';
import { Button, FilterTabs, Panel, Results, StatusBadge, inputClass } from '../components/ui';
import { useSorted } from '../hooks/useData';
import { importStarter } from '../lib/api';
import { addDays, downloadCsv, formatDay, mondayOf, today } from '../lib/format';
import { CHANNELS, CONTENT_STATUS, METRICS } from '../lib/options';

const WEEKS = 8;

export default function Calendar({ openId, onOpen }) {
  const items = useSorted('contentItems');
  const campaigns = useSorted('campaigns');
  const nameOf = useStaffNames();
  const [chosenStart, setChosenStart] = useState('');
  const [status, setStatus] = useState('all');
  const [channel, setChannel] = useState('');
  const [importing, setImporting] = useState(false);
  // Opens on the week with the next piece of planned content, or this week.
  const start = useMemo(() => {
    if (chosenStart) return mondayOf(chosenStart);
    const next = items.data.find((i) => i.scheduledDate >= mondayOf(today()));
    return mondayOf(next ? next.scheduledDate : today());
  }, [chosenStart, items.data]);
  const end = addDays(start, WEEKS * 7 - 1);
  const inRange = items.data.filter((i) => i.scheduledDate >= start && i.scheduledDate <= end && (!channel || i.channel === channel));
  const shown = inRange.filter((i) => status === 'all' || i.status === status);
  const current = items.data.find((i) => i.id === openId);
  const late = (i) => i.scheduledDate < today() && !['published', 'cancelled'].includes(i.status);

  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-stone-700">First week<input type="date" className={`${inputClass} mt-1`} value={start} onChange={(e) => setChosenStart(e.target.value)} /></label>
          <Button onClick={() => setChosenStart(addDays(start, -7 * WEEKS))}>Earlier 8 weeks</Button>
          <Button onClick={() => setChosenStart(addDays(start, 7 * WEEKS))}>Next 8 weeks</Button>
          <select aria-label="Channel" className={`${inputClass} !w-auto`} value={channel} onChange={(e) => setChannel(e.target.value)}><option value="">All channels</option>{options(CHANNELS).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
          <span className="flex-1" />
          <Button disabled={!shown.length} onClick={() => downloadCsv('content-calendar', ['Date', 'Time', 'Channel', 'Format', 'Weekly theme', 'Title', 'Status', 'Audience', 'Owner', 'Reviewer', 'Campaign', 'Brief', 'Caption', 'Call to action', 'Hashtags', 'Photo and video needs', 'Page', 'Published address', ...Object.values(METRICS)], shown.map((i) => [i.scheduledDate, i.scheduledTime, CHANNELS[i.channel], i.format, i.theme, i.title, CONTENT_STATUS[i.status], i.audience, nameOf(i.ownerUid), nameOf(i.reviewerUid), i.campaignName, i.brief, i.caption, i.callToAction, i.hashtags, i.creative, i.linkPath, i.publishedUrl || i.publishedNote, ...Object.keys(METRICS).map((k) => i.metrics?.[k] ?? '')]))}>Download</Button>
          <Button onClick={() => setImporting(true)}>Add 8-week plan</Button>
          <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New item</Button>
        </div>
        <FilterTabs label="Status" value={status} onChange={setStatus} options={[['all', 'All', inRange.length], ...options(CONTENT_STATUS).map(([id, text]) => [id, text, inRange.filter((i) => i.status === id).length])]} />
      </Panel>
      <Results state={items} count={shown.length} empty={`Nothing planned from ${formatDay(start)} to ${formatDay(end)}. "Add 8-week plan" adds written drafts for you to check and change.`}>
        <div className="space-y-4">
          {Array.from({ length: WEEKS }, (_, w) => {
            const monday = addDays(start, w * 7);
            const week = shown.filter((i) => i.scheduledDate >= monday && i.scheduledDate <= addDays(monday, 6));
            return (
              <section key={monday} aria-label={`Week ${w + 1}`}>
                <h2 className="font-bold mb-2">Week {w + 1}{week[0]?.theme && `: ${week[0].theme}`} <span className="font-normal text-sm text-stone-700">{formatDay(monday)} to {formatDay(addDays(monday, 6))}</span></h2>
                {week.length === 0 ? <p className="text-sm text-stone-600">Nothing planned.</p> : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                    {week.map((i) => (
                      <Panel key={i.id} className="p-3 text-xs space-y-2">
                        <p className="font-semibold text-stone-700">{new Date(`${i.scheduledDate}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} {i.scheduledTime} · {CHANNELS[i.channel]}</p>
                        <button type="button" className="text-sm font-bold text-left text-safari-800 underline" onClick={() => onOpen(i.id)}>{i.title}</button>
                        <p className="text-stone-700">{nameOf(i.ownerUid)}</p>
                        <p className="flex flex-wrap gap-1"><StatusBadge status={i.status} label={CONTENT_STATUS[i.status]} />{late(i) && <StatusBadge status="lost" label="Late" />}</p>
                      </Panel>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </Results>
      {(openId === 'new' || current) && !campaigns.loading && <ContentModal key={openId} item={current} campaigns={campaigns.data} items={items.data} defaults={{ scheduledDate: today() }} onClose={() => onOpen(null)} onSaved={onOpen} />}
      {importing && <AskModal title="Add the 8-week plan" button="Add drafts" success="The plan was added as drafts." onClose={() => setImporting(false)}
        message="Adds two campaigns and 64 drafts written for our six safaris, for Instagram, Facebook, LinkedIn, TikTok, YouTube, WhatsApp, email and the website: briefs, captions, photo needs and dates. Nothing is approved or published. Check each fact, price and photo first."
        fields={[{ name: 'startDate', label: 'First Monday', type: 'date', required: true, initial: addDays(mondayOf(today()), 7), hint: 'Must be a Monday.' }]}
        onSubmit={async (v) => { await importStarter({ kind: 'marketing', ...v }); setChosenStart(v.startDate); }} />}
    </div>
  );
}
