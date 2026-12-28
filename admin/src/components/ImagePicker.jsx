import { useId, useState } from 'react';
import { Upload } from 'lucide-react';
import { uploadImage } from '../lib/api';
import { errorMessage, isImageUrl } from '../lib/format';
import { Alert, Button, inputClass } from './ui';

/** Adds an image by uploading a file or giving its address. Calls onAdd with the address. */
export default function ImagePicker({ folder, onAdd }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">Image address</label>
        <input id={id} className={inputClass} value={url} placeholder="Or paste an image address" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addUrl(); } }} />
        <Button onClick={addUrl} disabled={!url.trim()}>Add</Button>
      </div>
    </div>
  );
}
