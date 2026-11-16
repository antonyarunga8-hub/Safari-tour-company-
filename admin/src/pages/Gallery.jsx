import React, { useState } from 'react';
import { Plus, Trash2, Tag, Image as ImageIcon, X } from 'lucide-react';
import { useCollection, galleryService } from '../hooks/useFirestore';

export default function Gallery() {
  const { data: galleryItems, loading } = useCollection('gallery', 'order', 'asc');
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    imageUrl: '',
    caption: '',
    tags: 'wildlife, safari, landscape',
    order: 1
  });
  const [saving, setSaving] = useState(false);

  const handleAddPhoto = async (e) => {
    e.preventDefault();
    if (!formData.imageUrl || !formData.caption) {
      alert('Image URL and caption are required.');
      return;
    }

    setSaving(true);
    try {
      const tagArray = formData.tags
        .split(',')
        .map(t => t.trim())
        .filter(Boolean);

      await galleryService.add({
        imageUrl: formData.imageUrl,
        caption: formData.caption,
        tags: tagArray,
        order: Number(formData.order) || 1
      });

      setModalOpen(false);
      setFormData({
        imageUrl: '',
        caption: '',
        tags: 'wildlife, safari, landscape',
        order: (galleryItems.length || 0) + 1
      });
    } catch (err) {
      console.error('Error adding gallery image:', err);
      alert('Failed to save image.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, caption) => {
    if (window.confirm(`Delete photo "${caption}" from gallery?`)) {
      try {
        await galleryService.remove(id);
      } catch (err) {
        console.error('Error deleting photo:', err);
        alert('Failed to delete photo.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm">
        <div>
          <h2 className="font-serif font-bold text-base text-stone-900">Media Asset Library</h2>
          <p className="text-xs text-stone-500">
            {galleryItems.length} photos displayed across public gallery and homepage previews.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-safari-800 hover:bg-safari-900 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-safari-900/10 transition"
        >
          <Plus className="w-4 h-4 text-savanna-400" /> Add New Photo
        </button>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          Loading gallery photos...
        </div>
      ) : galleryItems.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          No photos found. Click "Add New Photo" to upload your first image.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {galleryItems.map((item) => (
            <div
              key={item.id}
              className="group bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
            >
              <div className="relative aspect-video sm:aspect-square bg-stone-100 overflow-hidden">
                <img
                  src={item.imageUrl}
                  alt={item.caption}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-stone-900/70 text-white text-[10px] font-mono font-bold backdrop-blur-xs">
                  #{item.order || 0}
                </span>
                <button
                  onClick={() => handleDelete(item.id, item.caption)}
                  className="absolute top-2 right-2 p-1.5 bg-rose-600/90 hover:bg-rose-700 text-white rounded-lg opacity-0 group-hover:opacity-100 transition shadow"
                  title="Delete Photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between">
                <h4 className="font-bold text-stone-900 text-xs truncate" title={item.caption}>
                  {item.caption}
                </h4>
                <div className="flex flex-wrap gap-1 mt-2">
                  {Array.isArray(item.tags) && item.tags.map((t, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 bg-stone-100 rounded text-[10px] font-medium text-stone-600"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Photo Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 overflow-hidden">
            <div className="p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
              <h3 className="font-serif font-bold text-base text-stone-900">Add Gallery Photo</h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddPhoto} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Image Direct URL *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-safari-600/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Caption / Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Majestic Lion Pride at Sunrise"
                  value={formData.caption}
                  onChange={(e) => setFormData({ ...formData, caption: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-safari-600/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="wildlife, lions, serengeti, big5"
                  value={formData.tags}
                  onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-safari-600/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  value={formData.order}
                  onChange={(e) => setFormData({ ...formData, order: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-safari-600/30"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-safari-800 hover:bg-safari-900 text-white text-xs font-bold shadow disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Add to Gallery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
