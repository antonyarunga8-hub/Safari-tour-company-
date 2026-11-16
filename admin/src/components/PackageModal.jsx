import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Image as ImageIcon, MapPin, Clock, DollarSign, Users } from 'lucide-react';
import { packagesService } from '../hooks/useFirestore';

export default function PackageModal({ pkg, onClose, onSaved }) {
  const isEdit = !!pkg;

  const [formData, setFormData] = useState({
    title: '',
    location: '',
    durationDays: 5,
    priceFrom: 1500,
    maxGuests: 10,
    rating: 4.8,
    reviewCount: 12,
    highlights: ['Big Five game drives', 'Sunset hot air balloon'],
    itinerary: [
      { day: 1, description: 'Arrival and transfer to safari lodge.' },
      { day: 2, description: 'Morning and afternoon game drives.' }
    ],
    images: ['https://placehold.co/800x600/2D5016/FFFFFF?text=Safari+Tour'],
    heroImage: '',
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (pkg) {
      setFormData({
        title: pkg.title || '',
        location: pkg.location || pkg.destination || '',
        durationDays: Number(pkg.durationDays) || 5,
        priceFrom: Number(pkg.priceFrom) || 1500,
        maxGuests: Number(pkg.maxGuests) || 10,
        rating: Number(pkg.rating) || 4.8,
        reviewCount: Number(pkg.reviewCount) || 0,
        highlights: Array.isArray(pkg.highlights) ? pkg.highlights : [],
        itinerary: Array.isArray(pkg.itinerary) && pkg.itinerary.length > 0 ? pkg.itinerary : [
          { day: 1, description: 'Arrival and game drive.' }
        ],
        images: Array.isArray(pkg.images) && pkg.images.length > 0 ? pkg.images : [
          'https://placehold.co/800x600/2D5016/FFFFFF?text=Safari'
        ],
        heroImage: pkg.heroImage || '',
        isActive: pkg.isActive !== false,
      });
    }
  }, [pkg]);

  // Itinerary helpers
  const handleItineraryChange = (index, field, value) => {
    const updated = [...formData.itinerary];
    updated[index][field] = field === 'day' ? Number(value) : value;
    setFormData({ ...formData, itinerary: updated });
  };

  const addItineraryDay = () => {
    setFormData({
      ...formData,
      itinerary: [
        ...formData.itinerary,
        { day: formData.itinerary.length + 1, description: '' }
      ]
    });
  };

  const removeItineraryDay = (index) => {
    const updated = formData.itinerary.filter((_, i) => i !== index);
    setFormData({ ...formData, itinerary: updated });
  };

  // Highlights helpers
  const [highlightInput, setHighlightInput] = useState('');
  const addHighlight = () => {
    if (highlightInput.trim()) {
      setFormData({
        ...formData,
        highlights: [...formData.highlights, highlightInput.trim()]
      });
      setHighlightInput('');
    }
  };

  const removeHighlight = (idx) => {
    setFormData({
      ...formData,
      highlights: formData.highlights.filter((_, i) => i !== idx)
    });
  };

  // Images helpers
  const [imageInput, setImageInput] = useState('');
  const addImage = () => {
    if (imageInput.trim()) {
      setFormData({
        ...formData,
        images: [...formData.images, imageInput.trim()]
      });
      setImageInput('');
    }
  };

  const removeImage = (idx) => {
    setFormData({
      ...formData,
      images: formData.images.filter((_, i) => i !== idx)
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.location) {
      setError('Title and location are required.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (isEdit) {
        await packagesService.update(pkg.id, formData);
      } else {
        await packagesService.create(formData);
      }
      onSaved?.();
      onClose();
    } catch (err) {
      console.error('Error saving package:', err);
      setError(err.message || 'Failed to save package.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-stone-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-stone-200 overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
          <div>
            <h2 className="text-xl font-bold text-stone-900 font-serif">
              {isEdit ? 'Edit Safari Package' : 'Create New Safari Package'}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Configure itinerary, pricing, media, and destination specifics.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Basic Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                Package Title *
              </label>
              <input
                type="text"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g. Serengeti Explorer & Ngorongoro Crater"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-safari-600/30 focus:border-safari-700 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                Destination / Location *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="text"
                  required
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="e.g. Tanzania (Serengeti)"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-safari-600/30 focus:border-safari-700 text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                Price From ($ USD) *
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="number"
                  required
                  min="1"
                  value={formData.priceFrom}
                  onChange={(e) => setFormData({ ...formData, priceFrom: Number(e.target.value) })}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-safari-600/30 focus:border-safari-700 text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                Duration (Days) *
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="number"
                  required
                  min="1"
                  value={formData.durationDays}
                  onChange={(e) => setFormData({ ...formData, durationDays: Number(e.target.value) })}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-safari-600/30 focus:border-safari-700 text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                Max Guests *
              </label>
              <div className="relative">
                <Users className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="number"
                  required
                  min="1"
                  value={formData.maxGuests}
                  onChange={(e) => setFormData({ ...formData, maxGuests: Number(e.target.value) })}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-safari-600/30 focus:border-safari-700 text-sm font-medium"
                />
              </div>
            </div>
          </div>

          {/* Status Toggle */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-stone-50 border border-stone-200">
            <div>
              <p className="text-sm font-bold text-stone-800">Publish Status</p>
              <p className="text-xs text-stone-500">Live packages appear in searches and booking forms immediately.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-safari-700"></div>
            </label>
          </div>

          {/* Highlights Section */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
              Highlights & Experiences
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={highlightInput}
                onChange={(e) => setHighlightInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addHighlight(); } }}
                placeholder="Add a highlight (e.g. Luxury Tented Camps)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-safari-600/30"
              />
              <button
                type="button"
                onClick={addHighlight}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {formData.highlights.map((h, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-stone-100 border border-stone-200 rounded-lg text-xs font-medium text-stone-700"
                >
                  {h}
                  <button
                    type="button"
                    onClick={() => removeHighlight(i)}
                    className="text-stone-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Itinerary Builder */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Day-by-Day Itinerary ({formData.itinerary.length} Days)
              </label>
              <button
                type="button"
                onClick={addItineraryDay}
                className="text-xs font-bold text-safari-700 hover:text-safari-800 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Day
              </button>
            </div>
            <div className="space-y-2.5">
              {formData.itinerary.map((dayItem, index) => (
                <div key={index} className="flex gap-2 items-start bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="w-16 px-2 py-1.5 bg-stone-200 text-stone-800 rounded-lg text-xs font-bold text-center">
                    Day {dayItem.day || index + 1}
                  </span>
                  <input
                    type="text"
                    required
                    value={dayItem.description}
                    onChange={(e) => handleItineraryChange(index, 'description', e.target.value)}
                    placeholder="Activity description (e.g. Serengeti migration game drive and bush dinner)"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 text-xs focus:outline-none focus:ring-1 focus:ring-safari-600"
                  />
                  <button
                    type="button"
                    onClick={() => removeItineraryDay(index)}
                    className="p-1.5 text-stone-400 hover:text-rose-600 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Images Section */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
              Media & Photos URLs
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="url"
                value={imageInput}
                onChange={(e) => setImageInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addImage(); } }}
                placeholder="https://images.unsplash.com/... or storage URL"
                className="flex-1 px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-safari-600/30"
              />
              <button
                type="button"
                onClick={addImage}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Image
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {formData.images.map((imgUrl, i) => (
                <div key={i} className="relative group rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100">
                  <img src={imgUrl} alt={`preview ${i}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute top-1.5 right-1.5 p-1 bg-stone-900/80 hover:bg-rose-600 text-white rounded-lg transition opacity-90"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="p-4 sm:p-6 border-t border-stone-100 flex items-center justify-end gap-3 bg-stone-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-100 text-sm font-semibold transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-safari-800 hover:bg-safari-900 text-white text-sm font-bold shadow-lg shadow-safari-900/20 disabled:opacity-50 transition"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Package'}
          </button>
        </div>
      </div>
    </div>
  );
}
