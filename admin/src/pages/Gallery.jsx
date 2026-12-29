import { Plus } from 'lucide-react';
import { ContentEditor, ContentStatus } from '../components/Publishing';
import { Button, Panel, Results, usePaged } from '../components/ui';
import { useData } from '../hooks/useData';

const FIELDS = [
  { name: 'imageUrl', label: 'Photo', type: 'image', folder: 'gallery' },
  { name: 'caption', label: 'Caption', required: true, maxLength: 300, wide: true },
  { name: 'alt', label: 'Description for people who cannot see it', maxLength: 300, wide: true, hint: 'Say what is in the photo. Leave empty to use the caption.' },
  { name: 'credit', label: 'Photographer or source', maxLength: 150 },
  { name: 'order', label: 'Position', type: 'number', min: 0, step: 1, hint: 'Lower numbers come first.' },
  { name: 'tags', label: 'Categories', type: 'lines', hint: 'One per line. The website filters by wildlife, landscape, culture and safari.' },
];

export default function Gallery({ openId, onOpen }) {
  const { gallery } = useData();
  const [page, pager] = usePaged(gallery.data, 24);
  const current = gallery.data.find((g) => g.id === openId);
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-stone-700">{gallery.data.length} photos. The website shows the first 100 that are published.</p><Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> Add photo</Button></Panel>
      <Results state={gallery} count={gallery.data.length} empty="No photos in the database. The website is showing its built-in photos.">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {page.map((g) => (
            <Panel key={g.id} className="overflow-hidden">
              <img src={g.imageUrl} alt={g.alt || g.caption || ''} loading="lazy" className="w-full aspect-video object-cover bg-stone-100" />
              <div className="p-3.5 space-y-2">
                <button type="button" className="text-sm font-bold break-words text-left text-safari-800 underline" onClick={() => onOpen(g.id)}>{g.caption || 'No caption'}</button>
                <p className="text-xs text-stone-600">{(g.tags || []).join(', ')}</p>
                <ContentStatus type="gallery" record={g} />
              </div>
            </Panel>
          ))}
        </div>
        {pager}
      </Results>
      {(openId === 'new' || current) && (
        <ContentEditor key={openId} type="gallery" title={current ? 'Edit photo' : 'Add photo'} record={current} fields={FIELDS} defaults={{ order: Math.max(0, ...gallery.data.map((g) => Number(g.order) || 0)) + 1 }}
          extra={current ? {} : { hidden: true }} onClose={() => onOpen(null)} onSaved={onOpen}
          remove={{ name: current?.caption, message: 'It disappears from the website. An administrator can bring it back from the Publishing page.' }} />
      )}
    </div>
  );
}
