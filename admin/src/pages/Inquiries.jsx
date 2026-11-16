import React, { useState } from 'react';
import { Mail, Clock, CheckCircle, Trash2, User, MessageSquare, Phone } from 'lucide-react';
import { useCollection, inquiriesService } from '../hooks/useFirestore';

export default function Inquiries() {
  const { data: inquiries, loading } = useCollection('inquiries');
  const [filter, setFilter] = useState('all');

  const filtered = inquiries.filter((inq) => {
    if (filter === 'all') return true;
    return (inq.status || 'new') === filter;
  });

  const handleStatus = async (id, status) => {
    try {
      await inquiriesService.updateStatus(id, status);
    } catch (err) {
      console.error('Error updating inquiry status:', err);
      alert('Failed to update status.');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this inquiry message?')) {
      try {
        await inquiriesService.remove(id);
      } catch (err) {
        console.error('Error removing inquiry:', err);
        alert('Failed to delete inquiry.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="flex items-center justify-between bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-2">
          {['all', 'new', 'responded', 'closed'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                filter === f
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <span className="text-xs text-stone-500 font-medium">
          {inquiries.length} total traveler inquiries recorded
        </span>
      </div>

      {/* Messages List */}
      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          Loading inquiries from Firestore...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          No inquiries found.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((inq) => {
            const isNew = (inq.status || 'new') === 'new';
            const isResponded = inq.status === 'responded';

            return (
              <div
                key={inq.id}
                className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm hover:shadow-md transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center text-xs">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-stone-900 text-sm">{inq.name || 'Traveler'}</h4>
                      <p className="text-xs text-stone-500 flex items-center gap-2">
                        <span>{inq.email}</span>
                        {inq.phone && <span>• {inq.phone}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      isNew ? 'bg-amber-100 text-amber-800 border-amber-300' :
                      isResponded ? 'bg-blue-100 text-blue-800 border-blue-300' :
                      'bg-stone-100 text-stone-700 border-stone-300'
                    }`}>
                      {inq.status || 'new'}
                    </span>
                  </div>
                </div>

                <div className="bg-stone-50 p-4 rounded-xl border border-stone-100 text-xs text-stone-800 space-y-1">
                  <p className="font-bold text-stone-900">{inq.subject || 'Safari Inquiry'}</p>
                  <p className="whitespace-pre-line leading-relaxed text-stone-700">{inq.message}</p>
                </div>

                <div className="mt-3.5 flex items-center justify-between pt-2 border-t border-stone-100">
                  <span className="text-[11px] text-stone-400 font-mono">
                    Ref ID: {inq.id}
                  </span>

                  <div className="flex items-center gap-2">
                    <a
                      href={`mailto:${inq.email}?subject=Re: ${encodeURIComponent(inq.subject || 'Wild Safari Tours')}`}
                      className="px-3 py-1 bg-safari-800 hover:bg-safari-900 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Mail className="w-3.5 h-3.5" /> Reply Email
                    </a>

                    {isNew && (
                      <button
                        onClick={() => handleStatus(inq.id, 'responded')}
                        className="px-3 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-semibold transition"
                      >
                        Mark Responded
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(inq.id)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg transition"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
