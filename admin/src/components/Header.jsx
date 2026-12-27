import { Menu } from 'lucide-react';
import { isLocal, projectId } from '../firebase';
import { IconButton } from './ui';

export default function Header({ title, description, onMenu }) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-stone-200 px-4 sm:px-6 py-4 flex items-center gap-3">
      <IconButton label="Open menu" className="lg:hidden -ml-2" onClick={onMenu}><Menu className="w-6 h-6" /></IconButton>
      <div className="flex-1 min-w-0">
        <h1 className="text-xl font-bold text-stone-900 leading-tight">{title}</h1>
        <p className="hidden sm:block text-xs text-stone-600 mt-0.5">{description}</p>
      </div>
      <span className={`px-3 py-1.5 rounded-full text-xs font-semibold ${isLocal ? 'bg-amber-100 text-amber-900' : 'hidden md:inline bg-stone-100 text-stone-700'}`}>{isLocal ? 'Demo data' : projectId}</span>
    </header>
  );
}
