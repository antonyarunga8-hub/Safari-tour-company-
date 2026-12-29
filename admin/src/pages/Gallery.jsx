import { useState } from 'react';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { deleteRecord, savePhoto } from '../lib/api';
import ImagePicker from '../components/ImagePicker';
import { Alert, Button, Field, IconButton, Modal, Panel, Results, useFeedback, usePaged } from '../components/ui';

function PhotoModal({ photo, nextOrder, onClose }) {
  const { run, busy } = useFeedback();
  const [form, setForm] = useState({ imageUrl: photo.imageUrl || '', caption: photo.caption || '', tags: (photo.tags || []).join(', '), order: photo.order ?? nextOrder });
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!form.imageUrl) {
      setError('Add a photo first.');
      return;
    }
    const data = { imageUrl: form.imageUrl, caption: form.caption.trim(), order: Number(form.order) || 0, tags: [...new Set(form.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))] };
    if (await run(() => savePhoto(photo.id, data), 'Photo saved.')) onClose();
  };
  return (
    <Modal title={photo.id ? 'Edit photo' : 'Add photo'} onClose={onClose} footer={<><Button onClick={onClose}>Discard</Button><Button type="submit" form="photo-form" variant="primary" disabled={busy}>Save photo</Button></>}>
      {error && <Alert>{error}</Alert>}
      {form.imageUrl && <img src={form.imageUrl} alt="Selected" className="w-full max-h-56 object-contain rounded-xl bg-stone-100" />}
      <ImagePicker folder="gallery" onAdd={(imageUrl) => { setError(''); setForm((f) => ({ ...f, imageUrl })); }} />
      <form id="photo-form" onSubmit={save} className="space-y-4">
        <Field label="Caption" hint="Also read out to visitors who cannot see the photo.">{(p) => <input {...p} required maxLength="300" value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} />}</Field>
        <Field label="Categories" hint="Separate with commas. The website filters by wildlife, landscape, culture and safari.">{(p) => <input {...p} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />}</Field>
        <Field label="Position" hint="Lower numbers come first.">{(p) => <input {...p} type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />}</Field>
      </form>
    </Modal>
  );
}

export default function Gallery() {
  const { isAdmin } = useAuth();
  const { gallery } = useData();
  const { confirm } = useFeedback();
  const [editing, setEditing] = useState(null);
  const [page, pager] = usePaged(gallery.data, 24);
  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-stone-700">{gallery.data.length} photos. The website shows the first 100.</p><Button variant="primary" onClick={() => setEditing({})}><Plus className="w-4 h-4" aria-hidden="true" /> Add photo</Button></Panel>
      <Results state={gallery} count={gallery.data.length} empty="No photos in the database. The website is showing its built-in photos.">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {page.map((g) => (
            <Panel key={g.id} className="overflow-hidden">
              <img src={g.imageUrl} alt={g.caption || ''} loading="lazy" className="w-full aspect-video object-cover bg-stone-100" />
              <div className="p-3.5 flex items-start gap-1">
                <div className="flex-1 min-w-0"><h2 className="text-sm font-bold break-words">{g.caption}</h2><p className="text-xs text-stone-600">{(g.tags || []).join(', ')}</p></div>
                <IconButton label={`Edit ${g.caption}`} onClick={() => setEditing(g)}><Edit className="w-4 h-4" /></IconButton>
                {isAdmin && <IconButton label={`Delete ${g.caption}`} onClick={() => confirm({ title: `Delete ${g.caption}?`, message: 'It will be removed from the website gallery permanently.', button: 'Delete permanently', success: 'Photo deleted.', action: () => deleteRecord('gallery', g.id) })}><Trash2 className="w-4 h-4" /></IconButton>}
              </div>
            </Panel>
          ))}
        </div>
        {pager}
      </Results>
      {editing && <PhotoModal photo={editing} nextOrder={Math.max(0, ...gallery.data.map((g) => Number(g.order) || 0)) + 1} onClose={() => setEditing(null)} />}
    </div>
  );
}
