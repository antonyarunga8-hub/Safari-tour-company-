import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { createPackage, updatePackage } from '../lib/api';
import ImagePicker from './ImagePicker';
import { Alert, Button, Field, IconButton, Modal, inputClass, useFeedback } from './ui';

const lines = (value) => (Array.isArray(value) ? value.join('\n') : '');
const toList = (value) => value.split('\n').map((line) => line.trim()).filter(Boolean);

const toForm = (pkg) => ({
  title: pkg?.title || '',
  location: pkg?.location || pkg?.destination || '',
  description: pkg?.description || '',
  priceFrom: pkg?.priceFrom || '',
  durationDays: pkg?.durationDays || '',
  maxGuests: pkg?.maxGuests || '',
  highlights: lines(pkg?.highlights),
  inclusions: lines(pkg?.inclusions),
  exclusions: lines(pkg?.exclusions),
  itinerary: (pkg?.itinerary || []).map((d) => ({ title: d.title || '', description: d.description || d.content || '' })),
  seoTitle: pkg?.seoTitle || '',
  seoDescription: pkg?.seoDescription || '',
  images: [...new Set([pkg?.heroImage, ...(pkg?.images || [])].filter(Boolean))],
  // A new package starts hidden, so a half-finished one is never public.
  isActive: pkg ? pkg.isActive !== false : false,
});

export default function PackageModal({ pkg, onClose }) {
  const { run, busy } = useFeedback();
  const [form, setForm] = useState(() => toForm(pkg));
  const [error, setError] = useState('');
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const setDay = (index, field, value) => setForm({ ...form, itinerary: form.itinerary.map((d, i) => (i === index ? { ...d, [field]: value } : d)) });

  const save = async (e) => {
    e.preventDefault();
    const days = Number(form.durationDays);
    const itinerary = form.itinerary
      .map((d, i) => ({ day: i + 1, title: d.title.trim(), description: d.description.trim() }))
      .filter((d) => d.title || d.description);
    if (itinerary.length > days) {
      setError(`The itinerary has ${itinerary.length} days but the safari lasts ${days}.`);
      return;
    }
    if (form.isActive && form.images.length === 0) {
      setError('Add at least one photo before publishing.');
      return;
    }
    setError('');
    const data = {
      title: form.title.trim(),
      location: form.location.trim(),
      description: form.description.trim(),
      priceFrom: Number(form.priceFrom),
      durationDays: days,
      ...(form.maxGuests ? { maxGuests: Number(form.maxGuests) } : {}),
      highlights: toList(form.highlights),
      inclusions: toList(form.inclusions),
      exclusions: toList(form.exclusions),
      itinerary,
      seoTitle: form.seoTitle.trim(),
      seoDescription: form.seoDescription.trim(),
      images: form.images,
      heroImage: form.images[0] || '',
      isActive: form.isActive,
    };
    if (await run(() => (pkg ? updatePackage(pkg.id, data) : createPackage(data)), 'Package saved.')) onClose();
  };

  return (
    <Modal title={pkg ? 'Edit safari package' : 'New safari package'} subtitle="Changes to a published package show on the website straight away." size="max-w-3xl" onClose={onClose}
      footer={<><Button onClick={onClose}>Discard</Button><Button type="submit" form="package-form" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Save package'}</Button></>}>
      <form id="package-form" onSubmit={save} className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Title" className="sm:col-span-2">{(p) => <input {...p} required maxLength="200" value={form.title} onChange={set('title')} />}</Field>
          <Field label="Destination">{(p) => <input {...p} required maxLength="200" value={form.location} onChange={set('location')} />}</Field>
          <Field label="Price per person from (USD)" hint="New booking requests use this price.">{(p) => <input {...p} type="number" required min="1" step="0.01" value={form.priceFrom} onChange={set('priceFrom')} />}</Field>
          <Field label="Duration (days)">{(p) => <input {...p} type="number" required min="1" max="60" step="1" value={form.durationDays} onChange={set('durationDays')} />}</Field>
          <Field label="Largest group" hint="Leave empty for the standard limit of 20.">{(p) => <input {...p} type="number" min="1" max="50" step="1" value={form.maxGuests} onChange={set('maxGuests')} />}</Field>
          <Field label="Description" className="sm:col-span-2">{(p) => <textarea {...p} rows="4" maxLength="5000" value={form.description} onChange={set('description')} />}</Field>
          <Field label="Highlights" hint="One per line." className="sm:col-span-2">{(p) => <textarea {...p} rows="4" value={form.highlights} onChange={set('highlights')} />}</Field>
          <Field label="Included in the price" hint="One per line.">{(p) => <textarea {...p} rows="4" value={form.inclusions} onChange={set('inclusions')} />}</Field>
          <Field label="Not included" hint="One per line.">{(p) => <textarea {...p} rows="4" value={form.exclusions} onChange={set('exclusions')} />}</Field>
          <Field label="Title in search results" hint="Leave empty to use the normal title." className="sm:col-span-2">{(p) => <input {...p} maxLength="70" value={form.seoTitle} onChange={set('seoTitle')} />}</Field>
          <Field label="Description in search results" hint="Up to 170 letters." className="sm:col-span-2">{(p) => <textarea {...p} rows="2" maxLength="170" value={form.seoDescription} onChange={set('seoDescription')} />}</Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-stone-700 mb-1.5">Itinerary</legend>
          {form.itinerary.map((d, i) => (
            <div key={i} className="flex gap-2 items-start bg-stone-50 p-3 rounded-xl border border-stone-200">
              <span className="text-xs font-bold pt-3 w-12 shrink-0">Day {i + 1}</span>
              <div className="flex-1 space-y-2">
                <input aria-label={`Day ${i + 1} title`} placeholder="Title" maxLength="200" className={inputClass} value={d.title} onChange={(e) => setDay(i, 'title', e.target.value)} />
                <textarea aria-label={`Day ${i + 1} description`} placeholder="What happens this day" rows="2" maxLength="2000" className={inputClass} value={d.description} onChange={(e) => setDay(i, 'description', e.target.value)} />
              </div>
              <IconButton label={`Remove day ${i + 1}`} onClick={() => setForm({ ...form, itinerary: form.itinerary.filter((_, n) => n !== i) })}><Trash2 className="w-4 h-4" /></IconButton>
            </div>
          ))}
          <Button onClick={() => setForm({ ...form, itinerary: [...form.itinerary, { title: '', description: '' }] })}><Plus className="w-4 h-4" /> Add a day</Button>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-stone-700 mb-1.5">Photos (the first is the main photo)</legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {form.images.map((url, i) => (
              <div key={url} className="relative rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100">
                <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                {i > 0 && <button type="button" className="absolute bottom-1 left-1 px-2 py-1 rounded-lg bg-stone-900 text-white text-[11px] font-bold" onClick={() => setForm({ ...form, images: [url, ...form.images.filter((u) => u !== url)] })}>Make main</button>}
                <button type="button" aria-label={`Remove photo ${i + 1}`} className="absolute top-1 right-1 p-1.5 rounded-lg bg-stone-900 text-white" onClick={() => setForm({ ...form, images: form.images.filter((u) => u !== url) })}><X className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
          <ImagePicker folder="packages" onAdd={(url) => setForm((f) => ({ ...f, images: [...new Set([...f.images, url])] }))} />
        </fieldset>

        <label className="flex items-center gap-3 p-4 rounded-xl bg-stone-50 border border-stone-200 font-semibold">
          <input type="checkbox" className="w-5 h-5 accent-safari-800" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
          Published on the website
        </label>
      </form>
    </Modal>
  );
}
