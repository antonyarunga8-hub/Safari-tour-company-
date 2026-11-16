import React from 'react';
import { 
  Users, 
  CalendarCheck, 
  Compass, 
  Star, 
  TrendingUp, 
  AlertCircle, 
  ArrowUpRight, 
  Clock, 
  Plus, 
  MessageSquare,
  DollarSign
} from 'lucide-react';
import { useCollection } from '../hooks/useFirestore';

export default function Dashboard({ setCurrentTab, onOpenNewPackage, onSelectBooking }) {
  const { data: packages, loading: loadingPkg } = useCollection('packages');
  const { data: bookings, loading: loadingBk } = useCollection('bookings');
  const { data: reviews, loading: loadingRev } = useCollection('reviews');
  const { data: inquiries, loading: loadingInq } = useCollection('inquiries');

  // Compute metrics
  const activePackages = packages.filter(p => p.isActive !== false).length;
  const pendingReviews = reviews.filter(r => r.status === 'pending').length;
  const pendingBookings = bookings.filter(b => b.status === 'pending').length;

  const totalRevenue = bookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + (Number(b.totalPrice) || 0), 0);

  const stats = [
    {
      title: 'Total Bookings',
      value: bookings.length,
      subtext: `${pendingBookings} pending approval`,
      icon: CalendarCheck,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
    },
    {
      title: 'Confirmed Revenue',
      value: `$${totalRevenue.toLocaleString()}`,
      subtext: 'From confirmed/completed tours',
      icon: DollarSign,
      color: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
    },
    {
      title: 'Active Tour Packages',
      value: activePackages,
      subtext: `${packages.length} total catalog packages`,
      icon: Compass,
      color: 'text-safari-800',
      bg: 'bg-safari-50',
      border: 'border-safari-200',
    },
    {
      title: 'Pending Reviews',
      value: pendingReviews,
      subtext: pendingReviews > 0 ? 'Requires your moderation' : 'All caught up!',
      icon: Star,
      color: pendingReviews > 0 ? 'text-rose-600' : 'text-stone-500',
      bg: pendingReviews > 0 ? 'bg-rose-50' : 'bg-stone-50',
      border: pendingReviews > 0 ? 'border-rose-200' : 'border-stone-200',
    },
  ];

  const recentBookings = bookings.slice(0, 5);

  const statusColors = {
    pending: 'bg-amber-100 text-amber-800 border-amber-300',
    confirmed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    completed: 'bg-blue-100 text-blue-800 border-blue-300',
    cancelled: 'bg-rose-100 text-rose-800 border-rose-300',
  };

  return (
    <div className="space-y-6">
      {/* Pending moderation banner */}
      {pendingReviews > 0 && (
        <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-300 rounded-2xl shadow-sm">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                You have {pendingReviews} customer review{pendingReviews > 1 ? 's' : ''} awaiting moderation
              </p>
              <p className="text-xs text-amber-700">
                Reviews remain unlisted until approved by an administrator.
              </p>
            </div>
          </div>
          <button
            onClick={() => setCurrentTab('reviews')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
          >
            Review Now
          </button>
        </div>
      )}

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div 
              key={idx} 
              className={`p-5 rounded-2xl bg-white border ${s.border} shadow-sm hover:shadow-md transition`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">{s.title}</span>
                <div className={`w-9 h-9 rounded-xl ${s.bg} flex items-center justify-center ${s.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-stone-900 tracking-tight font-serif">{s.value}</p>
              <p className="text-xs text-stone-500 mt-1 font-medium">{s.subtext}</p>
            </div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Bookings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Bookings (2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-stone-100 flex items-center justify-between">
            <div>
              <h2 className="font-serif font-bold text-base text-stone-900">Recent Tour Bookings</h2>
              <p className="text-xs text-stone-500">Latest reservations made via public site & direct requests</p>
            </div>
            <button
              onClick={() => setCurrentTab('bookings')}
              className="text-xs font-bold text-safari-800 hover:text-safari-900 flex items-center gap-1"
            >
              View All <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 font-bold uppercase tracking-wider border-b border-stone-100">
                <tr>
                  <th className="px-5 py-3">Traveler</th>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Guests</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-700">
                {recentBookings.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-8 text-stone-400 font-medium">
                      No bookings recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentBookings.map((bk) => (
                    <tr key={bk.id} className="hover:bg-stone-50/80 transition">
                      <td className="px-5 py-3.5">
                        <span className="font-bold text-stone-900 block">{bk.customer?.name || 'Guest'}</span>
                        <span className="text-[11px] text-stone-400">{bk.customer?.email}</span>
                      </td>
                      <td className="px-4 py-3.5 font-medium max-w-[150px] truncate">
                        {bk.packageTitle || bk.packageId || 'Safari Expedition'}
                      </td>
                      <td className="px-4 py-3.5 font-medium">{bk.guests || 1}</td>
                      <td className="px-4 py-3.5 font-mono font-bold text-stone-900">
                        ${bk.totalPrice ? Number(bk.totalPrice).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusColors[bk.status] || 'bg-stone-100'}`}>
                          {bk.status || 'pending'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          onClick={() => onSelectBooking(bk)}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold transition"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Command Column */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5">
            <h2 className="font-serif font-bold text-base text-stone-900 mb-3">Operator Quick Actions</h2>
            <div className="space-y-2.5">
              <button
                onClick={onOpenNewPackage}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-safari-800 hover:bg-safari-900 text-white font-bold text-xs shadow-md shadow-safari-900/10 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="w-4 h-4 text-savanna-400" /> Create New Tour Package
                </span>
                <ArrowUpRight className="w-4 h-4 text-stone-300" />
              </button>

              <button
                onClick={() => setCurrentTab('bookings')}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-800 font-bold text-xs border border-stone-200 transition"
              >
                <span className="flex items-center gap-2.5">
                  <CalendarCheck className="w-4 h-4 text-safari-700" /> Manage Reservations
                </span>
                <span className="text-[11px] font-mono bg-stone-200 px-2 py-0.5 rounded-full">{bookings.length}</span>
              </button>

              <button
                onClick={() => setCurrentTab('reviews')}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-800 font-bold text-xs border border-stone-200 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Star className="w-4 h-4 text-amber-600" /> Moderate Reviews
                </span>
                {pendingReviews > 0 && (
                  <span className="text-[11px] font-mono bg-rose-500 text-white px-2 py-0.5 rounded-full font-bold">
                    {pendingReviews}
                  </span>
                )}
              </button>

              <button
                onClick={() => setCurrentTab('inquiries')}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-800 font-bold text-xs border border-stone-200 transition"
              >
                <span className="flex items-center gap-2.5">
                  <MessageSquare className="w-4 h-4 text-blue-600" /> Inquiries & Messages
                </span>
                <span className="text-[11px] font-mono bg-stone-200 px-2 py-0.5 rounded-full">{inquiries.length}</span>
              </button>
            </div>
          </div>

          {/* System Info Card */}
          <div className="bg-gradient-to-br from-safari-900 to-safari-950 text-white rounded-2xl p-5 shadow-lg border border-safari-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-savanna-400">Production Cloud</span>
            <h3 className="text-base font-bold font-serif text-white mt-1">Firebase Blaze Active</h3>
            <p className="text-xs text-stone-300 mt-1 leading-relaxed">
              Cloud Functions, Firestore compound indexes, and cloud storage synchronized.
            </p>
            <div className="mt-4 pt-3 border-t border-safari-800/80 flex items-center justify-between text-xs text-stone-400">
              <span>App: Wild Safari Tours</span>
              <span className="text-emerald-400 font-semibold">● Healthy</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
