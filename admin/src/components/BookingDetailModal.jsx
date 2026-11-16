import React, { useState } from 'react';
import { X, Calendar, User, Mail, Phone, DollarSign, Users, CheckCircle, XCircle, Clock } from 'lucide-react';
import { bookingsService } from '../hooks/useFirestore';

export default function BookingDetailModal({ booking, onClose, onUpdated }) {
  if (!booking) return null;

  const [updating, setUpdating] = useState(false);

  const handleStatusChange = async (newStatus) => {
    setUpdating(true);
    try {
      await bookingsService.updateStatus(booking.id, newStatus);
      onUpdated?.();
      onClose();
    } catch (err) {
      console.error('Error changing booking status:', err);
      alert('Failed to update status.');
    } finally {
      setUpdating(false);
    }
  };

  const statusColors = {
    pending: 'bg-amber-100 text-amber-800 border-amber-300',
    confirmed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    completed: 'bg-blue-100 text-blue-800 border-blue-300',
    cancelled: 'bg-rose-100 text-rose-800 border-rose-300',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-stone-200 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-stone-900 font-serif">Booking Details</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border uppercase ${statusColors[booking.status] || 'bg-stone-100 text-stone-700'}`}>
                {booking.status || 'pending'}
              </span>
            </div>
            <p className="text-xs text-stone-500 font-mono mt-0.5">ID: {booking.id}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 text-sm">
          {/* Package Info */}
          <div className="p-4 rounded-xl bg-safari-50/60 border border-safari-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-safari-800">Tour Package</span>
            <h3 className="text-base font-bold text-safari-950 mt-0.5">
              {booking.packageTitle || booking.packageId || 'Custom Safari Expedition'}
            </h3>
          </div>

          {/* Customer Details */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">Customer Information</h4>
            <div className="grid grid-cols-1 gap-2 bg-stone-50 p-3.5 rounded-xl border border-stone-200">
              <div className="flex items-center gap-2.5 text-stone-700">
                <User className="w-4 h-4 text-stone-400 shrink-0" />
                <span className="font-semibold text-stone-900">{booking.customer?.name || 'Guest Traveler'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-stone-700">
                <Mail className="w-4 h-4 text-stone-400 shrink-0" />
                <a href={`mailto:${booking.customer?.email}`} className="text-safari-700 hover:underline">
                  {booking.customer?.email || 'N/A'}
                </a>
              </div>
              {booking.customer?.phone && (
                <div className="flex items-center gap-2.5 text-stone-700">
                  <Phone className="w-4 h-4 text-stone-400 shrink-0" />
                  <span>{booking.customer?.phone}</span>
                </div>
              )}
            </div>
          </div>

          {/* Trip Specifications */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-xs text-stone-500 flex items-center gap-1.5 mb-1">
                <Calendar className="w-3.5 h-3.5 text-stone-400" /> Travel Dates
              </span>
              <p className="font-semibold text-stone-800 text-xs">
                {typeof booking.travelDates === 'object' && booking.travelDates?.start
                  ? `${new Date(booking.travelDates.start.seconds * 1000).toLocaleDateString()}`
                  : String(booking.travelDates || 'Flexible / Custom')}
              </p>
            </div>

            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-xs text-stone-500 flex items-center gap-1.5 mb-1">
                <Users className="w-3.5 h-3.5 text-stone-400" /> Party Size
              </span>
              <p className="font-semibold text-stone-800 text-xs">{booking.guests || 2} Guests</p>
            </div>
          </div>

          {/* Total & Notes */}
          <div className="flex items-center justify-between p-3.5 bg-stone-100 rounded-xl">
            <span className="font-medium text-stone-600">Total Price:</span>
            <span className="text-lg font-black text-safari-800 font-mono">
              ${booking.totalPrice ? Number(booking.totalPrice).toLocaleString() : 'Pending Quote'}
            </span>
          </div>

          {booking.specialRequests && (
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500 block mb-1">
                Special Requests
              </span>
              <p className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                "{booking.specialRequests}"
              </p>
            </div>
          )}

          {/* Status Actions */}
          <div className="pt-2">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500 block mb-2">
              Update Status
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                disabled={updating || booking.status === 'confirmed'}
                onClick={() => handleStatusChange('confirmed')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 transition"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Confirm
              </button>
              <button
                disabled={updating || booking.status === 'completed'}
                onClick={() => handleStatusChange('completed')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-40 transition"
              >
                <Clock className="w-3.5 h-3.5" /> Complete
              </button>
              <button
                disabled={updating || booking.status === 'cancelled'}
                onClick={() => handleStatusChange('cancelled')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40 transition"
              >
                <XCircle className="w-3.5 h-3.5" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
