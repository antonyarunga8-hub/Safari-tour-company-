import { useEffect, useId, useState } from 'react';
import { Images, Upload } from 'lucide-react';
import { listImages, uploadImage } from '../lib/api';
import { errorMessage, isImageUrl } from '../lib/format';
import { Alert, Button, Modal, inputClass } from './ui';

/** Photos that ship with the website. */
export const SITE_PHOTOS = ['elephant-kilimanjaro', 'gorilla-trekking', 'hero-safari', 'lion-pride', 'maasai-culture', 'safari-vehicle', 'sunset-acacia', 'wildebeest-migration', 'zanzibar-beach']
  .map((name) => ({ path: `/assets/images/${name}.jpg`, folder: 'website', url: `/assets/images/${name}.jpg` }));
export const FOLDERS = { website: 'Ships with the website', packages: 'Packages', gallery: 'Gallery', content: 'Pages', marketing: 'Marketing', hero: 'Banners' };

export function useImages() {
  const [state, setState] = useState({ data: SITE_PHOTOS, loading: true, error: null });
  useEffect(() => {
    let open = true;
    listImages(['packages', 'gallery', 'content', 'marketing', 'hero']).then(
      (found) => open && setState({ data: [...found, ...SITE_PHOTOS], loading: false, error: null }),
      (error) => { console.error(error); if (open) setState({ data: SITE_PHOTOS, loading: false, error }); },
    );
    return () => { open = false; };
  }, []);
  return state;
}

function Library({ onPick, onClose }) {
  const images = useImages();
  return (
    <Modal title="Choose a photo" size="max-w-4xl" onClose={onClose}>
      {images.loading && <p role="status">Loading uploaded photos...</p>}
      {images.error && <Alert>Uploaded photos could not be loaded.</Alert>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {images.data.map((image) => (
          <button key={image.path} type="button" className="rounded-xl overflow-hidden border border-stone-300 hover:border-safari-800 text-left" onClick={() => onPick(image.url)}>
            <img src={image.url} alt="" loading="lazy" className="w-full aspect-video object-cover bg-stone-100" />
            <span className="block p-2 text-xs truncate">{image.path.split('/').pop()}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Adds an image by uploading a file, choosing one already uploaded, or giving its address. Calls onAdd with the address. */
export default function ImagePicker({ folder, onAdd }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState(false);
  const id = useId();

  const addUrl = () => {
    const value = url.trim();
    if (!isImageUrl(value)) {
      setError('Use an address that starts with https:// or with / for a file on this site.');
      return;
    }
    setError('');
    onAdd(value);
    setUrl('');
  };
  const upload = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onAdd(await uploadImage(folder, file));
    } catch (problem) {
      console.error(problem);
      setError(errorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {error && <Alert>{error}</Alert>}
      <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-stone-400 text-sm font-semibold text-stone-700 cursor-pointer hover:bg-stone-50 focus-within:outline focus-within:outline-2 focus-within:outline-savanna-600">
        <Upload className="w-4 h-4" aria-hidden="true" />{busy ? 'Uploading...' : 'Upload a photo (JPEG, PNG or WebP, under 10 MB)'}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={upload} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setChoosing(true)}><Images className="w-4 h-4" aria-hidden="true" /> Choose from library</Button>
        <label htmlFor={id} className="sr-only">Image address</label>
        <input id={id} className={`${inputClass} !w-auto flex-1 min-w-[10rem]`} value={url} placeholder="Or paste an image address" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addUrl(); } }} />
        <Button onClick={addUrl} disabled={!url.trim()}>Add</Button>
      </div>
      {choosing && <Library onClose={() => setChoosing(false)} onPick={(picked) => { onAdd(picked); setChoosing(false); }} />}
    </div>
  );
}
