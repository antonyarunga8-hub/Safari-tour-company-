import { useState } from 'react';
import { Plus } from 'lucide-react';
import { History, LogContact } from '../components/CustomerModal';
import TaskModal from '../components/TaskModal';
import { AskModal, Due, OpenLink, RecordModal, Section, options, useStaffNames } from '../components/records';
import { Button, FilterTabs, Panel, Results, SearchBox, inputClass, useFeedback } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData, useSorted } from '../hooks/useData';
import { saveRecord } from '../lib/api';
import { downloadCsv, money, today } from '../lib/format';
import { LEAD_SOURCES, LEAD_STAGES } from '../lib/options';

const LOST = [{ name: 'lostReason', label: 'Why was this lead lost?', type: 'textarea', required: true, maxLength: 500 }];

function LeadModal({ lead, customers, defaults, onClose, onSaved }) {
  const { packages } = useData();
  const [dialog, setDialog] = useState(null);
  const fields = [
    { name: 'title', label: 'What they want', required: true, maxLength: 200, wide: true },
    { name: 'customerId', label: 'Customer', type: 'select', required: true, options: customers.map((c) => [c.id, `${c.name} (${c.email || c.phone})`]) },
    { name: 'source', label: 'Came through', type: 'select', required: true, options: options(LEAD_SOURCES) },
    { name: 'packageId', label: 'Safari', type: 'select', blank: 'Not decided', options: packages.data.map((p) => [p.id, p.title]) },
    { name: 'valueUsd', label: 'Expected value (USD)', type: 'number', min: 0, step: '0.01' },
    { name: 'travelDate', label: 'Travel date', type: 'date' },
    { name: 'guests', label: 'Travellers', type: 'number', min: 1, max: 200 },
    { name: 'ownerUid', label: 'Owner', type: 'staff', area: 'sales' },
    { name: 'nextFollowUp', label: 'Next follow-up', type: 'date', hint: 'A task is created on this day.' },
    { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 5000 },
  ];
  return (
    <>
      <RecordModal type="leads" title={lead ? lead.title : 'New lead'} size="max-w-3xl" record={lead} defaults={{ source: 'phone', ...defaults }} fields={fields} onClose={onClose} onSaved={onSaved} success="Lead saved."
        subtitle={lead && <span className="flex flex-wrap gap-4"><OpenLink href={`#customers/${lead.customerId}`}>{lead.customerName}</OpenLink>{lead.bookingId && <OpenLink href={`#bookings/${lead.bookingId}`}>Booking</OpenLink>}{lead.campaign && <span>Campaign: {lead.campaign}</span>}</span>}
        remove={{ name: 'this lead', message: 'The lead will be removed permanently. To keep its history, move it to Lost instead.' }}>
        {lead && (
          <>
            <Section title={`Stage: ${LEAD_STAGES[lead.stage]}`}>
              {lead.lostReason && lead.stage === 'lost' && <p>Reason: {lead.lostReason}</p>}
              <StageButtons lead={lead} onLost={() => setDialog('lost')} />
            </Section>
            <Section title="Contact history" action={<span className="flex gap-2"><Button onClick={() => setDialog('task')}>Add task</Button><Button onClick={() => setDialog('contact')}>Record a contact</Button></span>}><History customerId={lead.customerId} /></Section>
          </>
        )}
      </RecordModal>
      {dialog === 'contact' && <LogContact customerId={lead.customerId} leadId={lead.id} onClose={() => setDialog(null)} />}
      {dialog === 'task' && <TaskModal defaults={{ area: 'sales', relatedType: 'leads', relatedId: lead.id, assigneeUid: lead.ownerUid }} onClose={() => setDialog(null)} />}
      {dialog === 'lost' && <AskModal title="Move to Lost" button="Move to Lost" variant="danger" fields={LOST} success="Lead closed." onClose={() => setDialog(null)} onSubmit={(v) => saveRecord('leads', { ...v, stage: 'lost' }, lead.id)} />}
    </>
  );
}

function StageButtons({ lead, onLost }) {
  const { run, busy } = useFeedback();
  return (
    <div className="flex flex-wrap gap-2">
      {options(LEAD_STAGES).filter(([stage]) => stage !== lead.stage).map(([stage, label]) => (
        <Button key={stage} disabled={busy} onClick={() => (stage === 'lost' ? onLost() : run(() => saveRecord('leads', { stage }, lead.id), `Moved to ${label}.`))}>{label}</Button>
      ))}
    </div>
  );
}

export default function Leads({ openId, onOpen }) {
  const leads = useSorted('leads');
  const customers = useSorted('customers');
  const { user } = useAuth();
  const { run, busy } = useFeedback();
  const nameOf = useStaffNames();
  const [view, setView] = useState('all');
  const [search, setSearch] = useState('');
  const [losing, setLosing] = useState(null);
  const VIEWS = { all: () => true, mine: (l) => l.ownerUid === user.uid, due: (l) => l.nextFollowUp && l.nextFollowUp <= today() && !['won', 'lost'].includes(l.stage), unassigned: (l) => !l.ownerUid && !['won', 'lost'].includes(l.stage) };
  const term = search.trim().toLowerCase();
  const shown = leads.data.filter((l) => VIEWS[view](l) && [l.title, l.customerName, l.notes].some((v) => String(v || '').toLowerCase().includes(term)));
  const adding = openId?.startsWith('new');
  const current = leads.data.find((l) => l.id === openId);
  const move = (lead, stage) => (stage === 'lost' ? setLosing(lead) : run(() => saveRecord('leads', { stage }, lead.id), `Moved to ${LEAD_STAGES[stage]}.`));
  const closed = leads.data.filter((l) => ['won', 'lost'].includes(l.stage));
  const won = closed.filter((l) => l.stage === 'won').length;

  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <SearchBox label="Search leads" value={search} onChange={setSearch} />
          <Button disabled={!shown.length} onClick={() => downloadCsv('leads', ['Title', 'Customer', 'Stage', 'Value USD', 'Travel date', 'Owner', 'Source', 'Campaign', 'Reason lost'], shown.map((l) => [l.title, l.customerName, LEAD_STAGES[l.stage], l.valueUsd, l.travelDate, nameOf(l.ownerUid), LEAD_SOURCES[l.source], l.campaign, l.lostReason]))}>Download</Button>
          <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New lead</Button>
        </div>
        <FilterTabs label="Show" value={view} onChange={setView} options={[['all', 'All', leads.data.length], ['mine', 'Mine', leads.data.filter(VIEWS.mine).length], ['due', 'Follow-up due', leads.data.filter(VIEWS.due).length], ['unassigned', 'Not assigned', leads.data.filter(VIEWS.unassigned).length]]} />
        {closed.length > 0 && <p className="text-xs text-stone-700">{won} of {closed.length} closed leads were won ({Math.round((won / closed.length) * 100)}%).</p>}
      </Panel>
      <Results state={leads} count={leads.data.length} empty="No leads yet. They are added automatically when someone books or sends a message.">
        <div className="relative overflow-x-auto pb-3" tabIndex={0} role="group" aria-label="Lead pipeline">
          <div className="grid grid-cols-[repeat(6,minmax(15rem,1fr))] gap-4 min-w-max">
            {options(LEAD_STAGES).map(([stage, label]) => {
              const column = shown.filter((l) => l.stage === stage);
              const total = column.reduce((sum, l) => sum + (l.valueUsd || 0), 0);
              return (
                <section key={stage} aria-label={label} className="bg-stone-200/60 rounded-2xl p-3 space-y-3 w-60">
                  <h2 className="text-sm font-bold flex justify-between"><span>{label} ({column.length})</span>{total > 0 && <span className="font-semibold text-stone-700">{money(total)}</span>}</h2>
                  {column.slice(0, 50).map((l) => (
                    <Panel key={l.id} className="p-3 text-xs space-y-2">
                      <button type="button" className="text-sm font-bold text-left text-safari-800 underline" onClick={() => onOpen(l.id)}>{l.title}</button>
                      <p>{l.customerName}{l.valueUsd ? `, ${money(l.valueUsd)}` : ''}</p>
                      <p className="text-stone-700">{nameOf(l.ownerUid)}{l.nextFollowUp && <> · Follow up <Due date={l.nextFollowUp} closed={['won', 'lost'].includes(stage)} /></>}</p>
                      <select aria-label={`Stage of ${l.title}`} disabled={busy} className={`${inputClass} !py-1.5 !text-xs`} value={stage} onChange={(e) => move(l, e.target.value)}>{options(LEAD_STAGES).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
                    </Panel>
                  ))}
                  {column.length > 50 && <p className="text-xs">Search to see {column.length - 50} more.</p>}
                </section>
              );
            })}
          </div>
        </div>
      </Results>
      {adding && !customers.loading && <LeadModal key={openId} customers={customers.data} defaults={{ customerId: openId.split(':')[1] || '', ownerUid: user.uid }} onClose={() => onOpen(null)} onSaved={onOpen} />}
      {current && !customers.loading && <LeadModal key={current.id} lead={current} customers={customers.data} onClose={() => onOpen(null)} />}
      {losing && <AskModal title="Move to Lost" button="Move to Lost" variant="danger" fields={LOST} success="Lead closed." onClose={() => setLosing(null)} onSubmit={(v) => saveRecord('leads', { ...v, stage: 'lost' }, losing.id)} />}
    </div>
  );
}
