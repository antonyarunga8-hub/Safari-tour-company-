import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { RecordModal, RecordTable, Section, options, useStaffNames } from '../components/records';
import { Alert, Button, Panel, Results, StatusBadge, useFeedback } from '../components/ui';
import VisitReports, { useCounting, useVisits } from '../components/VisitReports';
import { useSorted } from '../hooks/useData';
import { campaignReport, saveRecord } from '../lib/api';
import { downloadCsv, errorMessage, formatDay, millis, money, today } from '../lib/format';
import { CAMPAIGN_STATUS, CHANNELS, METRICS, OBJECTIVES, STEPS } from '../lib/options';

const FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 120, wide: true },
  { name: 'objective', label: 'Objective', type: 'select', required: true, options: options(OBJECTIVES) },
  { name: 'ownerUid', label: 'Campaign owner', type: 'staff', area: 'marketing' },
  { name: 'startDate', label: 'Start date', type: 'date', required: true },
  { name: 'endDate', label: 'End date', type: 'date', required: true },
  { name: 'budgetUsd', label: 'Budget (USD)', type: 'number', min: 0, step: '0.01' },
  { name: 'targetLeads', label: 'Lead target', type: 'number', min: 0, step: 1 },
  { name: 'channels', label: 'Channels', type: 'checks', options: options(CHANNELS) },
  { name: 'audience', label: 'Audience', type: 'textarea', rows: 2, maxLength: 500 },
  { name: 'goal', label: 'Goal', type: 'textarea', rows: 2, maxLength: 500 },
  { name: 'results', label: 'Results and lessons', type: 'textarea', maxLength: 5000 },
];
const LABELS = { active: 'Start', completed: 'Complete', cancelled: 'Cancel campaign', planned: 'Plan again' };

/** Null when nobody entered a figure, so the page never shows a zero that was not measured. */
const entered = (items, key) => {
  const values = items.map((i) => i.metrics?.[key]).filter((v) => typeof v === 'number');
  return values.length ? values.reduce((n, v) => n + v, 0) : null;
};
const MISSING = 'Not entered';

export default function Campaigns({ openId, onOpen }) {
  const campaigns = useSorted('campaigns');
  const items = useSorted('contentItems');
  const nameOf = useStaffNames();
  const { run, busy } = useFeedback();
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [channels, setChannels] = useState({});
  useEffect(() => { campaignReport().then((r) => { setReport(r.report); setChannels(r.channels); }, (e) => setError(errorMessage(e))); }, []);

  // Everything since the first campaign, the same period as the figures above it.
  const visits = useVisits(campaigns.data.map((c) => c.startDate).sort()[0] || today(), today());
  const counting = useCounting();
  const totals = (c) => {
    const own = items.data.filter((i) => i.campaignId === c.id && i.status !== 'cancelled');
    return {
      planned: own.length, published: own.filter((i) => i.status === 'published').length,
      late: own.filter((i) => i.scheduledDate < today() && i.status !== 'published').length,
      ...Object.fromEntries(Object.keys(METRICS).map((key) => [key, entered(own, key)])),
      ...(report ? { leads: 0, won: 0, wonUsd: 0, ...report[c.id] } : {}),
    };
  };
  const rows = campaigns.data.map((c) => ({ ...c, t: totals(c) }));
  const byChannel = options(CHANNELS).map(([id, name]) => {
    const own = items.data.filter((i) => i.channel === id && i.status !== 'cancelled');
    const done = own.filter((i) => i.status === 'published');
    const onTime = done.filter((i) => new Date(millis(i.publishedAt) + 3 * 3600000).toISOString().slice(0, 10) <= i.scheduledDate).length;
    return { id, name, planned: own.length, published: done.length, onTime, reach: entered(done, 'reach'), engagements: entered(done, 'engagements'), clicks: entered(done, 'clicks'), leads: 0, won: 0, wonUsd: 0, ...channels[id] };
  }).filter((c) => c.planned || c.leads);
  const leadText = (t) => (report ? t.leads : '...');
  const current = rows.find((c) => c.id === openId);

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-700 max-w-2xl">Reach, clicks and spend are entered by hand on each content item. Visits, leads and won bookings are counted by this website from campaign links.</p>
        <span className="flex flex-wrap gap-2">
          <Button disabled={!rows.length || !report} onClick={() => downloadCsv('campaign-report', ['Campaign', 'Status', 'Start', 'End', 'Owner', 'Planned', 'Published', 'Late', ...Object.values(METRICS), 'Budget USD', 'Lead target', 'Counted visits', 'Website leads', 'Won', 'Won value USD'], rows.map((c) => [c.name, CAMPAIGN_STATUS[c.status], c.startDate, c.endDate, nameOf(c.ownerUid), c.t.planned, c.t.published, c.t.late, ...Object.keys(METRICS).map((k) => c.t[k]), c.budgetUsd, c.targetLeads, visits.total.campaigns[c.id] ?? (counting ? 0 : null), c.t.leads, c.t.won, c.t.wonUsd]))}>Download report</Button>
          <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New campaign</Button>
        </span>
      </Panel>
      {error && <Alert>{error}</Alert>}
      <Results state={campaigns} count={rows.length} empty="No campaigns yet.">
        <RecordTable label="Campaigns" rows={rows} onOpen={onOpen} columns={[
          ['Campaign', (c) => c.name], ['Status', (c) => <StatusBadge status={c.status} label={CAMPAIGN_STATUS[c.status]} />], ['Dates', (c) => `${formatDay(c.startDate)} to ${formatDay(c.endDate)}`], ['Owner', (c) => nameOf(c.ownerUid)],
          ['Published', (c) => <>{c.t.published} of {c.t.planned}{c.t.late > 0 && <strong className="block text-rose-800">{c.t.late} late</strong>}</>],
          ['Reach', (c) => c.t.reach ?? MISSING], ['Clicks', (c) => c.t.clicks ?? MISSING], ['Spend', (c) => `${c.t.spendUsd === null ? MISSING : money(c.t.spendUsd)}${c.budgetUsd ? ` of ${money(c.budgetUsd)}` : ''}`],
          ['Counted visits', (c) => visits.total.campaigns[c.id] ?? (counting ? 0 : 'Not counted')], ['Website leads', (c) => <>{leadText(c.t)}{c.targetLeads ? ` of ${c.targetLeads}` : ''}</>], ['Won', (c) => (report ? `${c.t.won} (${money(c.t.wonUsd)})` : '...')],
        ]} />
      </Results>
      <Panel className="p-5 space-y-3">
        <h2 className="font-bold">Results by channel</h2>
        <RecordTable label="Channels" rows={byChannel} columns={[
          ['Channel', (c) => c.name], ['Published', (c) => `${c.published} of ${c.planned}`], ['On time', (c) => (c.published ? `${Math.round((c.onTime / c.published) * 100)}%` : 'Nothing published')], ['Reach', (c) => c.reach ?? MISSING], ['Engagements', (c) => c.engagements ?? MISSING], ['Clicks', (c) => c.clicks ?? MISSING],
          ['Website leads', (c) => (report ? c.leads : '...')], ['Won', (c) => (report ? `${c.won} (${money(c.wonUsd)})` : '...')],
        ]} />
      </Panel>
      <div className="grid xl:grid-cols-2 gap-6 items-start"><VisitReports visits={visits} requests={report && channels} /></div>
      {(openId === 'new' || current) && (
        <RecordModal key={openId} type="campaigns" title={current ? current.name : 'New campaign'} subtitle={current && <StatusBadge status={current.status} label={CAMPAIGN_STATUS[current.status]} />} size="max-w-3xl" record={current} fields={FIELDS}
          onClose={() => onOpen(null)} onSaved={current ? undefined : onOpen} remove={{ name: current?.name }}
          actions={({ changed }) => current && STEPS.campaigns[current.status].map((s) => <Button key={s} disabled={busy || changed} variant={s === 'cancelled' ? 'danger' : 'success'} onClick={() => run(() => saveRecord('campaigns', { status: s }, current.id), `Campaign is now ${CAMPAIGN_STATUS[s].toLowerCase()}.`)}>{LABELS[s]}</Button>)}>
          {current && current.t.reach > 0 && current.t.spendUsd > 0 && current.t.leads > 0 && <Section title="Cost per lead"><p>{money(current.t.spendUsd / current.t.leads)}</p></Section>}
        </RecordModal>
      )}
    </div>
  );
}
