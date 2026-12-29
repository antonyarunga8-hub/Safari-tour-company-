import { Compass, ExternalLink, LogOut, X } from 'lucide-react';
import { Fragment } from 'react';
import { useAuth } from '../hooks/useAuth';

export default function Sidebar({ pages, current, badges, open, onClose }) {
  const { user, logout } = useAuth();
  return (
    <>
      {open && <div className="fixed inset-0 bg-stone-900/60 z-40 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside aria-label="Portal" className={`fixed inset-y-0 left-0 z-50 w-72 bg-safari-900 text-stone-100 flex flex-col transition-transform lg:visible lg:translate-x-0 ${open ? 'translate-x-0' : 'invisible -translate-x-full'}`}>
        <div className="p-6 border-b border-safari-800 flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-savanna-400 flex items-center justify-center text-safari-950"><Compass className="w-6 h-6" aria-hidden="true" /></span>
          <span className="flex-1">
            <span className="block font-serif text-lg font-bold text-white leading-tight">Wild Safari</span>
            <span className="text-xs font-semibold text-savanna-300">Staff portal</span>
          </span>
          <button type="button" aria-label="Close menu" className="p-2 rounded-lg hover:bg-safari-800 lg:hidden" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <nav aria-label="Pages" className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          {pages.map(({ id, label, group, icon: Icon }, i) => (
            <Fragment key={id}>
            {group && group !== pages[i - 1]?.group && <p className="px-3.5 pt-4 pb-1 text-xs font-bold text-savanna-300">{group}</p>}
            <a href={`#${id}`} onClick={onClose} aria-current={current === id ? 'page' : undefined}
              className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${current === id ? 'bg-savanna-300 text-stone-950 font-bold' : 'text-stone-200 hover:text-white hover:bg-safari-800'}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {badges[id] > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-700 text-white text-xs font-bold">{badges[id]}<span className="sr-only"> waiting</span></span>}
            </a>
            </Fragment>
          ))}
          <a href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-medium text-stone-200 hover:text-white hover:bg-safari-800">
            <ExternalLink className="w-5 h-5" aria-hidden="true" /> View website
          </a>
        </nav>
        <div className="p-4 border-t border-safari-800">
          <p className="text-xs text-stone-200 truncate mb-3">{user.email}</p>
          <button type="button" onClick={logout} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold text-white border border-stone-400 hover:bg-safari-800"><LogOut className="w-4 h-4" aria-hidden="true" /> Sign out</button>
        </div>
      </aside>
    </>
  );
}
