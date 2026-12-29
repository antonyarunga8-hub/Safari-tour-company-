import { useState } from 'react';
import { Plus } from 'lucide-react';
import { BODY_HINT, PublishButton, SEO_FIELDS, Versions } from '../components/Publishing';
import { OpenLink, RecordModal, RecordTable } from '../components/records';
import { Button, Panel, Results, SearchBox, StatusBadge, useFeedback, usePaged } from '../components/ui';
import { useData, useSorted } from '../hooks/useData';
import { importStarter } from '../lib/api';

const FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 120 },
  { name: 'country', label: 'Country', required: true, maxLength: 80 },
  { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, maxLength: 300, hint: 'Shown on the destinations page.' },
  { name: 'body', label: 'Description', type: 'textarea', rows: 10, maxLength: 20000, hint: BODY_HINT },
  { name: 'highlights', label: 'Highlights', type: 'lines', hint: 'One per line.' },
  { name: 'bestTime', label: 'Best time to visit', maxLength: 300, wide: true },
  { name: 'heroImage', label: 'Main photo', type: 'image', folder: 'content' },
  { name: 'searchTerm', label: 'Word that finds its safaris', maxLength: 80, hint: 'Safaris with this word in their destination, title or itinerary are listed on the page.' },
  { name: 'order', label: 'Position in the list', type: 'number', min: 0, max: 1000 },
  ...SEO_FIELDS,
];

export default function Destinations({ openId, onOpen }) {
  const destinations = useSorted('destinations');
  const { packages } = useData();
  const { run, busy } = useFeedback();
  const [search, setSearch] = useState('');
  const shown = destinations.data.filter((d) => `${d.name} ${d.country}`.toLowerCase().includes(search.trim().toLowerCase()));
  const [page, pager] = usePaged(shown);
  const current = destinations.data.find((d) => d.id === openId);
  const matches = (d) => packages.data.filter((p) => p.isActive !== false && JSON.stringify([p.location, p.destination, p.title, p.itinerary]).toLowerCase().includes((d.searchTerm || d.name).toLowerCase())).length;
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap gap-3"><SearchBox label="Search destinations" value={search} onChange={setSearch} /><Button disabled={busy} onClick={() => run(() => importStarter({ kind: 'destinations' }), 'Drafts are in place for five destinations. Your own changes were kept.')}>Add starter drafts</Button><Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New destination</Button></Panel>
      <Results state={destinations} count={shown.length} empty="No destinations yet. The website shows its destinations page once the first one is published.">
        <RecordTable label="Destinations" rows={page} onOpen={onOpen} footer={pager} columns={[
          ['Name', (d) => d.name], ['Country', (d) => d.country], ['Safaris shown', matches], ['Status', (d) => <StatusBadge status={d.status} />],
          ['Website', (d) => (d.status === 'published' ? <OpenLink href={`/destination.html?slug=${d.id}`}>View</OpenLink> : 'Not public')],
        ]} />
      </Results>
      {(openId === 'new' || current) && (
        <RecordModal key={openId} type="destinations" title={current ? current.name : 'New destination'} subtitle={current ? <StatusBadge status={current.status} /> : 'It starts as a draft.'} size="max-w-3xl"
          record={current} defaults={{ order: 0 }} fields={FIELDS} onClose={() => onOpen(null)} onSaved={current ? undefined : onOpen} remove={{ name: current?.name }}
          actions={({ changed }) => current && <PublishButton type="destinations" record={current} changed={changed} />}>
          {current && <Versions type="destinations" record={current} onRestored={() => onOpen(null)} />}
        </RecordModal>
      )}
    </div>
  );
}
