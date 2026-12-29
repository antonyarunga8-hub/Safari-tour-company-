import { useState } from 'react';
import { Plus } from 'lucide-react';
import CustomerModal from '../components/CustomerModal';
import { RecordTable, useStaffNames } from '../components/records';
import { Button, Panel, Results, SearchBox, usePaged } from '../components/ui';
import { useSorted } from '../hooks/useData';
import { downloadCsv, formatDateTime } from '../lib/format';
import { LEAD_SOURCES } from '../lib/options';

export default function Customers({ openId, onOpen }) {
  const customers = useSorted('customers');
  const leads = useSorted('leads');
  const nameOf = useStaffNames();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const term = search.trim().toLowerCase();
  const shown = customers.data.filter((c) => [c.name, c.email, c.phone, c.country, ...(c.tags || [])].some((v) => String(v || '').toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);
  const current = customers.data.find((c) => c.id === openId);
  const openLeads = (c) => leads.data.filter((l) => l.customerId === c.id && !['won', 'lost'].includes(l.stage)).length;

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap gap-3">
        <SearchBox label="Search by name, email, phone, country or tag" value={search} onChange={setSearch} />
        <Button disabled={!shown.length} onClick={() => downloadCsv('customers', ['Name', 'Email', 'Phone', 'Country', 'Source', 'Marketing consent', 'Tags'], shown.map((c) => [c.name, c.email, c.phone, c.country, LEAD_SOURCES[c.source], c.marketingConsent ? 'Yes' : 'No', (c.tags || []).join('; ')]))}>Download</Button>
        <Button variant="primary" onClick={() => setAdding(true)}><Plus className="w-4 h-4" aria-hidden="true" /> New customer</Button>
      </Panel>
      <Results state={customers} count={shown.length} empty="No customers here. They are added automatically when someone books or sends a message.">
        <RecordTable label="Customers" rows={page} onOpen={onOpen} footer={pager} columns={[
          ['Name', (c) => c.name],
          ['Contact', (c) => <>{c.email && <span className="block break-all">{c.email}</span>}{c.phone}</>],
          ['Country', (c) => c.country || 'Not given'],
          ['Open leads', openLeads],
          ['Looked after by', (c) => nameOf(c.ownerUid)],
          ['Last contact', (c) => (c.lastContactAt ? formatDateTime(c.lastContactAt) : 'Not recorded')],
        ]} />
      </Results>
      {current && <CustomerModal key={current.id} customer={current} leads={leads.data} onClose={() => onOpen(null)} />}
      {adding && <CustomerModal onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); onOpen(id); }} />}
    </div>
  );
}
