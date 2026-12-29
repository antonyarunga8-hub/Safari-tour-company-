import { Plus } from 'lucide-react';
import { BODY_HINT, PublishButton, SEO_FIELDS, Versions } from '../components/Publishing';
import { OpenLink, RecordModal, RecordTable } from '../components/records';
import { Button, Panel, Results, StatusBadge } from '../components/ui';
import { useSorted } from '../hooks/useData';

/** Pages that ship with the website. The third value says whether their main text can be replaced. */
const BUILT_IN = [
  ['home', 'Home', false], ['packages', 'Safari packages', false], ['destinations', 'Destinations', false], ['gallery', 'Gallery', false], ['reviews', 'Reviews', false],
  ['about', 'About us', true], ['contact', 'Contact', false], ['partners', 'Partner application', false], ['privacy', 'Privacy policy', true], ['terms', 'Terms and conditions', true],
];
const HERO = [
  { name: 'heroTitle', label: 'Heading', maxLength: 120, wide: true },
  { name: 'heroText', label: 'Introduction', type: 'textarea', rows: 2, maxLength: 400 },
];
const body = (builtIn) => ({ name: 'body', label: 'Text', type: 'textarea', rows: 12, maxLength: 50000, hint: builtIn ? `Leave empty to keep the current text. ${BODY_HINT}` : BODY_HINT });
const title = { name: 'title', label: 'Title', required: true, maxLength: 120, wide: true };

export default function Pages({ openId, onOpen }) {
  const pages = useSorted('pages');
  const saved = (id) => pages.data.find((p) => p.id === id);
  const rows = [
    ...BUILT_IN.map(([id, name]) => ({ title: name, status: 'original', ...saved(id), id, builtIn: true })),
    ...pages.data.filter((p) => !p.builtIn),
  ];
  const definition = BUILT_IN.find(([id]) => id === openId);
  const current = saved(openId);
  // An untouched built-in page has no record yet; saving creates it under its own id.
  const record = current || (definition && { id: definition[0], title: definition[1], fresh: true });
  const fields = definition
    ? [title, ...HERO, ...(definition[2] ? [body(true)] : []), ...SEO_FIELDS]
    : [title, ...HERO, { name: 'heroImage', label: 'Main photo', type: 'image', folder: 'content' }, body(false), { name: 'showInFooter', label: 'Link to this page in the footer', type: 'checkbox', wide: true }, ...SEO_FIELDS];
  const address = (p) => (p.builtIn ? (p.id === 'home' ? '/' : `/${p.id}.html`) : `/page.html?slug=${p.id}`);

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-700 max-w-2xl">Built-in pages keep their design. Here you can change their heading, introduction, search details and, for some, the text. New pages are for things like travel tips or questions and answers.</p>
        <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New page</Button>
      </Panel>
      <Results state={pages} count={rows.length} empty="">
        <RecordTable label="Pages" rows={rows} onOpen={onOpen} columns={[
          ['Page', (p) => p.title], ['Kind', (p) => (p.builtIn ? 'Built in' : 'Added')],
          ['Status', (p) => <StatusBadge status={p.status} label={p.status === 'original' ? 'Original text' : p.builtIn && p.status === 'draft' ? 'Changes not published' : undefined} />],
          ['Website', (p) => (p.builtIn || p.status === 'published' ? <OpenLink href={address(p)}>View</OpenLink> : 'Not public')],
        ]} />
      </Results>
      {(openId === 'new' || (record && !pages.loading)) && (
        <RecordModal key={`${openId}${Boolean(current)}`} type="pages" title={record ? record.title : 'New page'} size="max-w-3xl" record={openId === 'new' ? undefined : record} fields={fields}
          subtitle={current ? <StatusBadge status={current.status} /> : 'Changes start as a draft. Publish them when they are ready.'}
          onClose={() => onOpen(null)} onSaved={openId === 'new' ? onOpen : undefined}
          extra={record?.fresh ? { title: record.title } : {}}
          remove={current && { name: current.title, message: definition ? 'Your changes are removed and the page shows its original text.' : undefined }}
          actions={({ changed }) => current && <PublishButton type="pages" record={current} changed={changed} builtIn={Boolean(definition)} />}>
          {current && <Versions type="pages" record={current} onRestored={() => onOpen(null)} />}
        </RecordModal>
      )}
    </div>
  );
}
