import { useState } from 'react';
import { FOLDERS, useImages } from '../components/ImagePicker';
import { RecordModal, options } from '../components/records';
import { Alert, FilterTabs, Panel, SearchBox, StatusBadge, usePaged } from '../components/ui';
import { useData, useSorted } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { CONSENT, LICENCES } from '../lib/options';

const FIELDS = [
  { name: 'alt', label: 'What is in the photo', maxLength: 300, wide: true },
  { name: 'credit', label: 'Photographer or source', maxLength: 150 },
  { name: 'licence', label: 'Right to use it', type: 'select', required: true, options: options(LICENCES) },
  { name: 'peopleConsent', label: 'People in the photo', type: 'select', required: true, options: options(CONSENT) },
  { name: 'tags', label: 'Tags', type: 'lines', hint: 'One per line.' },
];

export default function Media() {
  const images = useImages();
  const details = useSorted('media');
  const { can } = useAuth();
  const { packages, gallery } = useData();
  const destinations = useSorted('destinations', can('content'));
  const content = useSorted('contentItems', can('marketing'));
  const [pages, offers, team, drafts] = [useSorted('pages', can('content')), useSorted('offers', can('content')), useSorted('teamProfiles', can('content')), useSorted('contentDrafts', can('content'))];
  const elsewhere = [...pages.data.map((p) => [`Page: ${p.title || p.id}`, p]), ...offers.data.map((o) => [`Offer: ${o.title}`, o]), ...team.data.map((t) => [`Team: ${t.name}`, t]), ...drafts.data.map((d) => [`Draft: ${d.label}`, d])];
  const [folder, setFolder] = useState('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const infoOf = (url) => details.data.find((d) => d.url === url);
  const usedIn = (url) => [
    ...packages.data.filter((p) => p.heroImage === url || (p.images || []).includes(url)).map((p) => p.title),
    ...gallery.data.filter((g) => g.imageUrl === url).map((g) => `Gallery: ${g.caption}`),
    ...destinations.data.filter((d) => d.heroImage === url).map((d) => d.name),
    ...content.data.filter((c) => c.imageUrl === url).map((c) => `Marketing: ${c.title}`),
    ...elsewhere.filter(([, record]) => JSON.stringify(record).includes(JSON.stringify(url))).map(([name]) => name),
  ];
  const cleared = (i) => i && i.licence !== 'unknown' && i.peopleConsent !== 'not_asked';
  const views = { all: () => true, check: (m) => !cleared(infoOf(m.url)), ...Object.fromEntries(Object.keys(FOLDERS).map((f) => [f, (m) => m.folder === f])) };
  const shown = images.data.filter((m) => views[folder](m) && `${m.path} ${infoOf(m.url)?.alt || ''} ${(infoOf(m.url)?.tags || []).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
  const [page, pager] = usePaged(shown, 24);
  const image = images.data.find((m) => m.path === open);
  const info = image && infoOf(image.url);
  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <SearchBox label="Search photos" value={search} onChange={setSearch} />
        <FilterTabs label="Folder" value={folder} onChange={setFolder} options={[['all', 'All', images.data.length], ['check', 'Rights not recorded', images.data.filter(views.check).length], ...options(FOLDERS).filter(([f]) => images.data.some(views[f]))]} />
        <p className="text-sm text-stone-700">Record who took each photo and whether we may use it. Photos are uploaded where they are used: in a package, page, gallery or marketing item.</p>
      </Panel>
      {images.error && <Alert>Uploaded photos could not be loaded. Only the photos that ship with the website are shown.</Alert>}
      {images.loading && <p role="status">Loading uploaded photos...</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {page.map((m) => {
          const i = infoOf(m.url);
          const uses = usedIn(m.url).length;
          return (
            <Panel key={m.path} className="overflow-hidden">
              <img src={m.url} alt={i?.alt || ''} loading="lazy" className="w-full aspect-video object-cover bg-stone-100" />
              <div className="p-3.5 space-y-2 text-xs">
                <button type="button" className="text-sm font-bold break-all text-left text-safari-800 underline" onClick={() => setOpen(m.path)}>{m.path.split('/').pop()}</button>
                <p className="text-stone-700">{FOLDERS[m.folder]} · used {uses} time{uses === 1 ? '' : 's'}</p>
                <StatusBadge status={cleared(i) ? 'approved' : 'pending'} label={cleared(i) ? LICENCES[i.licence] : 'Rights not recorded'} />
              </div>
            </Panel>
          );
        })}
      </div>
      {pager}
      {image && !details.loading && (
        <RecordModal key={image.path} type="media" title={image.path.split('/').pop()} fields={FIELDS} record={info} defaults={{ licence: 'unknown', peopleConsent: 'none' }} extra={info ? {} : { url: image.url }} onClose={() => setOpen(null)} success="Photo details saved."
          top={<img src={image.url} alt={info?.alt || ''} className="w-full max-h-64 object-contain rounded-xl bg-stone-100" />}>
          <p className="text-xs text-stone-700">Used in: {usedIn(image.url).join(', ') || 'nothing that you can see'}.</p>
        </RecordModal>
      )}
    </div>
  );
}
