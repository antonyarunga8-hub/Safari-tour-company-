import React, { useState } from 'react';
import { 
  Search, 
  Download, 
  Calendar, 
  User, 
  Mail, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Eye, 
  Trash2,
  Filter
} from 'lucide-react';
import { useCollection, bookingsService } from '../hooks/useFirestore';

export default function Bookings({ onSelectBooking }) {
  const { data: bookings, loading } = useCollection('bookings');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = bookings.filter((b) => {
    const name = b.customer?.name || '';
    const email = b.customer?.email || '';
    const pkg = b.packageTitle || b.packageId || '';
    const matchesSearch = 
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pkg.toLowerCase().includes(searchTerm.toLowerCase());

    if (statusFilter === 'all') return matchesSearch;
    return matchesSearch && (b.status || 'pending').toLowerCase() === statusFilter;
  });

  const handleStatusChange = async (booking, newStatus, e) => {
    e.stopPropagation();
    try {
      await bookingsService.updateStatus(booking.id, newStatus);
    } catch (err) {
      console.error('Error updating booking status:', err);
      alert('Failed to update status.');
    }
  };

  const handleDelete = async (booking, e) => {
    e.stopPropagation();
    if (window.confirm(`Delete booking record for ${booking.customer?.name || 'this customer'}?`)) {
      try {
        await bookingsService.remove(booking.id);
      } catch (err) {
        console.error('Error removing booking:', err);
        alert('Failed to delete booking.');
      }
    }
  };

  // CSV Export feature
  const exportCSV = () => {
    if (bookings.length === 0) {
      alert('No booking records to export.');
      return;
    }

    const headers = [
      'Booking ID',
      'Customer Name',
      'Customer Email',
      'Customer Phone',
      'Package',
      'Guests',
      'Travel Dates',
      'Total Price (USD)',
      'Status',
      'Created At'
    ];

    const rows = bookings.map(b => [
      `"${b.id}"`,
      `"${(b.customer?.name || '').replace(/"/g, '""')}"`,
      `"${(b.customer?.email || '').replace(/"/g, '""')}"`,
      `"${(b.customer?.phone || '').replace(/"/g, '""')}"`,
      `"${(b.packageTitle || b.packageId || '').replace(/"/g, '""')}"`,
      b.guests || 1,
      `"${String(b.travelDates || '').replace(/"/g, '""')}"`,
      b.totalPrice || 0,
      `"${b.status || 'pending'}"`,
      `"${b.createdAt?.seconds ? new Date(b.createdAt.seconds * 1000).toISOString() : ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `wild_safari_bookings_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const statusColors = {
    pending: 'bg-amber-100 text-amber-800 border-amber-300',
    confirmed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    completed: 'bg-blue-100 text-blue-800 border-blue-300',
    cancelled: 'bg-rose-100 text-rose-800 border-rose-300',
  };

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
            <input
              type="text"
              placeholder="Search traveler, email, or package..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-stone-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-safari-600/30"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1">
            {['all', 'pending', 'confirmed', 'completed', 'cancelled'].map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                  statusFilter === tab
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={exportCSV}
          className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center gap-2 border border-stone-300 transition"
        >
          <Download className="w-4 h-4 text-stone-600" /> Export CSV
        </button>
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
              <tr>
                <th className="px-5 py-3.5">Customer / Contact</th>
                <th className="px-4 py-3.5">Package Requested</th>
                <th className="px-4 py-3.5">Dates / Party</th>
                <th className="px-4 py-3.5">Total (USD)</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-stone-400 font-medium">
                    Loading reservations from Firestore...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-stone-400 font-medium">
                    No bookings found matching filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((bk) => (
                  <tr
                    key={bk.id}
                    onClick={() => onSelectBooking(bk)}
                    className="hover:bg-stone-50/80 cursor-pointer transition"
                  >
                    <td className="px-5 py-3.5">
                      <span className="font-bold text-stone-900 text-sm block">
                        {bk.customer?.name || 'Guest Traveler'}
                      </span>
                      <span className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3 text-stone-400" /> {bk.customer?.email || 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium max-w-[200px]">
                      <p className="font-bold text-stone-800 truncate">
                        {bk.packageTitle || bk.packageId || 'Safari Tour'}
                      </p>
                      <span className="text-[10px] text-stone-400 font-mono">Ref: {bk.id.slice(0, 10)}...</span>
                    </td>
                    <td className="px-4 py-3.5 font-medium">
                      <p className="text-stone-800 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-stone-400" />
                        {String(bk.travelDates || 'Flexible')}
                      </p>
                      <span className="text-[11px] text-stone-500">{bk.guests || 2} Guests</span>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-safari-800 text-sm">
                      ${bk.totalPrice ? Number(bk.totalPrice).toLocaleString() : 'Quote'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusColors[bk.status] || 'bg-stone-100 text-stone-700'}`}>
                        {bk.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {bk.status !== 'confirmed' && (
                          <button
                            onClick={(e) => handleStatusChange(bk, 'confirmed', e)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                            title="Confirm Booking"
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                        )}
                        {bk.status !== 'cancelled' && (
                          <button
                            onClick={(e) => handleStatusChange(bk, 'cancelled', e)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Cancel Booking"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onSelectBooking(bk)}
                          className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition"
                          title="View Full Booking Info"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => handleDelete(bk, e)}
                          className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="Delete Record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
