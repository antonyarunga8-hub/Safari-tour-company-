import React, { useState } from 'react';
import { 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  MapPin, 
  Clock, 
  DollarSign, 
  Star, 
  CheckCircle2, 
  XCircle,
  ExternalLink
} from 'lucide-react';
import { useCollection, packagesService } from '../hooks/useFirestore';

export default function Packages({ onOpenEdit, onOpenCreate }) {
  const { data: packages, loading } = useCollection('packages');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = packages.filter((pkg) => {
    const matchesSearch = 
      (pkg.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (pkg.location || pkg.destination || '').toLowerCase().includes(searchTerm.toLowerCase());
    
    if (statusFilter === 'active') return matchesSearch && pkg.isActive !== false;
    if (statusFilter === 'inactive') return matchesSearch && pkg.isActive === false;
    return matchesSearch;
  });

  const handleToggleActive = async (pkg) => {
    try {
      await packagesService.update(pkg.id, { isActive: !pkg.isActive });
    } catch (err) {
      console.error('Error toggling package status:', err);
      alert('Failed to toggle status.');
    }
  };

  const handleDelete = async (pkg) => {
    if (window.confirm(`Are you sure you want to delete "${pkg.title}"? This cannot be undone.`)) {
      try {
        await packagesService.remove(pkg.id);
      } catch (err) {
        console.error('Error deleting package:', err);
        alert('Failed to delete package.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
            <input
              type="text"
              placeholder="Search by title or destination..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-stone-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-safari-600/30"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 focus:outline-none bg-stone-50"
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        <button
          onClick={onOpenCreate}
          className="px-5 py-2.5 rounded-xl bg-safari-800 hover:bg-safari-900 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-safari-900/10 transition"
        >
          <Plus className="w-4 h-4 text-savanna-400" /> Add New Package
        </button>
      </div>

      {/* Packages Table Card */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
              <tr>
                <th className="px-5 py-3.5">Tour Package</th>
                <th className="px-4 py-3.5">Destination</th>
                <th className="px-4 py-3.5">Duration</th>
                <th className="px-4 py-3.5">Starting Price</th>
                <th className="px-4 py-3.5">Rating / Reviews</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-stone-400 font-medium">
                    Loading package inventory from Firestore...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-stone-400 font-medium">
                    No packages match your search filter.
                  </td>
                </tr>
              ) : (
                filtered.map((pkg) => {
                  const hero = (pkg.images && pkg.images[0]) || pkg.heroImage || 'https://placehold.co/100x100?text=Tour';
                  const active = pkg.isActive !== false;
                  return (
                    <tr key={pkg.id} className="hover:bg-stone-50/70 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={hero}
                            alt=""
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0 bg-stone-100"
                          />
                          <div>
                            <span className="font-bold text-stone-900 block text-sm">{pkg.title}</span>
                            <span className="text-[11px] text-stone-400 font-mono">ID: {pkg.id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        <span className="flex items-center gap-1.5 text-stone-700">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          {pkg.location || pkg.destination || 'East Africa'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        <span className="flex items-center gap-1 text-stone-700">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          {pkg.durationDays || '5'} Days
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-safari-800 text-sm">
                        ${Number(pkg.priceFrom || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1 text-amber-500 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-400" />
                          <span>{pkg.rating || 5.0}</span>
                          <span className="text-stone-400 font-normal">({pkg.reviewCount || 0})</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          onClick={() => handleToggleActive(pkg)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
                            active
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                          }`}
                        >
                          {active ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <XCircle className="w-3 h-3 text-stone-400" />}
                          {active ? 'Active' : 'Draft'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={`/package-detail.html?id=${pkg.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition"
                            title="Preview on Public Site"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            onClick={() => onOpenEdit(pkg)}
                            className="p-1.5 text-stone-600 hover:text-safari-800 hover:bg-safari-50 rounded-lg transition"
                            title="Edit Package"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(pkg)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Delete Package"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
