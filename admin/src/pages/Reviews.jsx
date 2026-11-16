import React, { useState } from 'react';
import { 
  Star, 
  CheckCircle, 
  XCircle, 
  Trash2, 
  AlertCircle, 
  Clock, 
  User, 
  Calendar 
} from 'lucide-react';
import { useCollection, reviewsService } from '../hooks/useFirestore';

export default function Reviews() {
  const { data: reviews, loading } = useCollection('reviews');
  const [tab, setTab] = useState('pending');

  const pendingCount = reviews.filter(r => r.status === 'pending').length;
  const approvedCount = reviews.filter(r => r.status === 'approved').length;
  const rejectedCount = reviews.filter(r => r.status === 'rejected').length;

  const filtered = reviews.filter(r => {
    if (tab === 'all') return true;
    return (r.status || 'pending') === tab;
  });

  const handleApprove = async (id) => {
    try {
      await reviewsService.updateStatus(id, 'approved');
    } catch (err) {
      console.error('Error approving review:', err);
      alert('Failed to approve review.');
    }
  };

  const handleReject = async (id) => {
    try {
      await reviewsService.updateStatus(id, 'rejected');
    } catch (err) {
      console.error('Error rejecting review:', err);
      alert('Failed to reject review.');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this review permanently?')) {
      try {
        await reviewsService.remove(id);
      } catch (err) {
        console.error('Error deleting review:', err);
        alert('Failed to delete review.');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Moderation Status Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('pending')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              tab === 'pending'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            Pending Approval
            {pendingCount > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${tab === 'pending' ? 'bg-amber-700 text-white' : 'bg-amber-100 text-amber-800'}`}>
                {pendingCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setTab('approved')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              tab === 'approved'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            <CheckCircle className="w-4 h-4" />
            Approved ({approvedCount})
          </button>

          <button
            onClick={() => setTab('rejected')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              tab === 'rejected'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            <XCircle className="w-4 h-4" />
            Rejected ({rejectedCount})
          </button>

          <button
            onClick={() => setTab('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              tab === 'all'
                ? 'bg-stone-900 text-white shadow-sm'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            All Reviews ({reviews.length})
          </button>
        </div>

        <span className="text-xs text-stone-500 font-medium">
          Approved reviews update public package star ratings automatically.
        </span>
      </div>

      {/* Reviews Grid */}
      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          Loading reviews from Firestore...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center text-stone-400 font-medium">
          No reviews in this queue.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rev) => {
            const isPending = (rev.status || 'pending') === 'pending';
            const isApproved = rev.status === 'approved';
            const isRejected = rev.status === 'rejected';

            return (
              <div 
                key={rev.id}
                className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-safari-100 text-safari-800 font-bold flex items-center justify-center text-sm">
                        {rev.name?.charAt(0).toUpperCase() || 'T'}
                      </div>
                      <div>
                        <h4 className="font-bold text-stone-900 text-sm">{rev.name || 'Anonymous Traveler'}</h4>
                        <p className="text-xs text-stone-500">{rev.packageId || 'General Experience'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < (rev.rating || 5)
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-stone-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-stone-700 leading-relaxed bg-stone-50/70 p-3.5 rounded-xl border border-stone-100 italic">
                    "{rev.comment}"
                  </p>

                  {rev.moderationNote && (
                    <p className="text-[11px] text-rose-600 mt-2 font-medium">
                      Note: {rev.moderationNote}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                    isApproved ? 'bg-emerald-100 text-emerald-800 border-emerald-300' :
                    isRejected ? 'bg-rose-100 text-rose-800 border-rose-300' :
                    'bg-amber-100 text-amber-800 border-amber-300'
                  }`}>
                    {rev.status || 'pending'}
                  </span>

                  <div className="flex items-center gap-2">
                    {!isApproved && (
                      <button
                        onClick={() => handleApprove(rev.id)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 transition"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Approve
                      </button>
                    )}
                    {!isRejected && (
                      <button
                        onClick={() => handleReject(rev.id)}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(rev.id)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title="Delete review"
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
