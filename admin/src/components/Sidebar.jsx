import React from 'react';
import { 
  LayoutDashboard, 
  Compass, 
  CalendarCheck2, 
  Star, 
  Image as ImageIcon, 
  MessageSquare, 
  ExternalLink, 
  LogOut, 
  ShieldCheck,
  X
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Sidebar({ currentTab, setCurrentTab, mobileOpen, setMobileOpen }) {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'packages', label: 'Tour Packages', icon: Compass },
    { id: 'bookings', label: 'Bookings & Quotes', icon: CalendarCheck2 },
    { id: 'reviews', label: 'Reviews Moderation', icon: Star },
    { id: 'gallery', label: 'Photo Gallery', icon: ImageIcon },
    { id: 'inquiries', label: 'Inquiries & Messages', icon: MessageSquare },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 bg-stone-900/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar container */}
      <aside className={`
        fixed top-0 bottom-0 left-0 z-50 w-72 bg-safari-900 text-stone-100 flex flex-col transition-transform duration-300 ease-in-out border-r border-safari-800/50 shadow-2xl
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Brand Header */}
        <div className="p-6 border-b border-safari-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-savanna-500 flex items-center justify-center text-safari-950 font-black shadow-lg shadow-savanna-500/20">
              <Compass className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="font-serif text-lg font-bold tracking-tight text-white leading-tight">Wild Safari</h1>
              <span className="text-xs font-semibold tracking-wider uppercase text-savanna-400">Admin Operations</span>
            </div>
          </div>
          <button 
            className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-safari-800 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation items */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400/80 px-3 mb-2">
            Management
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-medium transition-all ${
                  active 
                    ? 'bg-savanna-500 text-stone-950 font-bold shadow-md shadow-savanna-500/20' 
                    : 'text-stone-300 hover:text-white hover:bg-safari-800/70'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-stone-950' : 'text-savanna-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-6 text-[11px] font-bold uppercase tracking-wider text-stone-400/80 px-3 mb-2">
            Public Website
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between w-full px-3.5 py-3 rounded-xl text-sm font-medium text-stone-300 hover:text-white hover:bg-safari-800/70 transition-all"
          >
            <span className="flex items-center gap-3.5">
              <ExternalLink className="w-5 h-5 text-stone-400" />
              Live Tourist Portal
            </span>
            <span className="text-xs bg-safari-800 text-safari-200 px-2 py-0.5 rounded-full font-mono">↗</span>
          </a>
        </nav>

        {/* User Card & Logout */}
        <div className="p-4 border-t border-safari-800/80 bg-safari-950/60">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-safari-800 border border-safari-700 flex items-center justify-center font-bold text-savanna-400">
              {user?.email?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.displayName || user?.email}</p>
              <p className="text-[11px] text-savanna-400 flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3 h-3 text-emerald-400" /> Verified Operator
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold text-rose-300 hover:bg-rose-950/40 hover:text-rose-200 border border-rose-900/40 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
