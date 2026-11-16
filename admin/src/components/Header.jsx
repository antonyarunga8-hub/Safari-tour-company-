import React from 'react';
import { Menu, Activity, ShieldCheck, Bell } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Header({ currentTab, setMobileOpen }) {
  const { user } = useAuth();

  const titles = {
    dashboard: 'Dashboard Overview',
    packages: 'Tour Packages Management',
    bookings: 'Bookings & Custom Quotes',
    reviews: 'Customer Reviews Moderation',
    gallery: 'Media & Gallery Assets',
    inquiries: 'Contact Inquiries & Messages',
  };

  const descriptions = {
    dashboard: 'Real-time performance metrics, reservations summary, and system activities.',
    packages: 'Create, update itineraries, and manage live safari packages.',
    bookings: 'Track reservations, update statuses, view customer demands, and export CSV.',
    reviews: 'Approve or reject traveler reviews before they appear on the public platform.',
    gallery: 'Manage high-resolution showcase imagery across destinations and wildlife.',
    inquiries: 'Respond to direct traveler requests and customized trip proposals.',
  };

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-stone-200 px-6 py-4 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-100 lg:hidden"
          >
            <Menu className="w-6 h-6" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-stone-900 leading-tight">
              {titles[currentTab] || 'Admin Portal'}
            </h1>
            <p className="hidden sm:block text-xs text-stone-500 mt-0.5">
              {descriptions[currentTab] || ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Firebase Live: safari-tour-701eb</span>
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-stone-200">
            <div className="w-8 h-8 rounded-full bg-safari-800 text-savanna-400 font-bold flex items-center justify-center text-xs shadow-inner">
              {user?.email?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="hidden sm:block text-right">
              <span className="block text-xs font-semibold text-stone-800 leading-none">
                {user?.email?.split('@')[0]}
              </span>
              <span className="text-[10px] text-stone-500 font-medium">Administrator</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
