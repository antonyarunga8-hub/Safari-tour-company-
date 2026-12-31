import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Search, X } from 'lucide-react';
import { errorMessage } from '../lib/format';

export const inputClass = 'w-full px-3.5 py-2.5 rounded-xl border border-stone-400 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-safari-600 focus:border-safari-700 disabled:bg-stone-100';
const BUTTONS = {
  primary: 'bg-safari-800 hover:bg-safari-900 text-white',
  secondary: 'bg-white hover:bg-stone-100 text-stone-800 border border-stone-300',
  success: 'bg-emerald-700 hover:bg-emerald-800 text-white',
  info: 'bg-blue-700 hover:bg-blue-800 text-white',
  danger: 'bg-rose-700 hover:bg-rose-800 text-white',
};
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-savanna-600';

export function Button({ variant = 'secondary', className = '', type = 'button', ...props }) {
  return <button type={type} className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS} ${BUTTONS[variant]} ${className}`} {...props} />;
}

export function IconButton({ label, className = '', ...props }) {
  return <button type="button" aria-label={label} title={label} className={`p-2 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition ${FOCUS} ${className}`} {...props} />;
}

export function Field({ label, hint, className = '', children }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-bold text-stone-700 mb-1.5">{label}</label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined, className: inputClass })}
      {hint && <p id={`${id}-hint`} className="text-xs text-stone-600 mt-1">{hint}</p>}
    </div>
  );
}

const STATUS_COLORS = {
  pending: 'bg-amber-100 text-amber-900 border-amber-300',
  new: 'bg-amber-100 text-amber-900 border-amber-300',
  confirmed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  approved: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  completed: 'bg-blue-100 text-blue-900 border-blue-300',
  responded: 'bg-blue-100 text-blue-900 border-blue-300',
  cancelled: 'bg-rose-100 text-rose-900 border-rose-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-300',
  won: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  active: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  published: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  done: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  verified: 'bg-blue-100 text-blue-900 border-blue-300',
  contacted: 'bg-blue-100 text-blue-900 border-blue-300',
  in_review: 'bg-blue-100 text-blue-900 border-blue-300',
  in_progress: 'bg-blue-100 text-blue-900 border-blue-300',
  under_review: 'bg-blue-100 text-blue-900 border-blue-300',
  applied: 'bg-amber-100 text-amber-900 border-amber-300',
  requested: 'bg-amber-100 text-amber-900 border-amber-300',
  high: 'bg-amber-100 text-amber-900 border-amber-300',
  waiting_staff: 'bg-amber-100 text-amber-900 border-amber-300',
  changes_requested: 'bg-amber-100 text-amber-900 border-amber-300',
  lost: 'bg-rose-100 text-rose-900 border-rose-300',
  declined: 'bg-rose-100 text-rose-900 border-rose-300',
  suspended: 'bg-rose-100 text-rose-900 border-rose-300',
};
export function StatusBadge({ status, label }) {
  return <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${label ? '' : 'capitalize'} border whitespace-nowrap ${STATUS_COLORS[status] || 'bg-stone-100 text-stone-800 border-stone-300'}`}>{label || String(status).replace(/_/g, ' ')}</span>;
}

export function Panel({ className = '', ...props }) {
  return <div className={`bg-white rounded-2xl border border-stone-200 shadow-sm ${className}`} {...props} />;
}

export function Alert({ children }) {
  return <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-medium flex gap-2"><AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" /><span>{children}</span></div>;
}

export function SearchBox({ label, value, onChange }) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-500" aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} pl-10`} />
    </div>
  );
}

export function FilterTabs({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {options.map(([id, text, count]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`px-3 py-2 rounded-xl text-xs font-bold transition ${FOCUS} ${value === id ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}>
          {text}{count !== undefined && ` (${count})`}
        </button>
      ))}
    </div>
  );
}

/** Loading, failure and empty states, so a failed read never looks like "no records". */
export function Results({ state, count, empty, children }) {
  if (state.loading) return <Panel className="p-12 text-center text-stone-600" role="status">Loading...</Panel>;
  if (state.error) return <Alert>These records could not be loaded. {errorMessage(state.error).replace('and nothing was changed', '')} Reload the page to try again.</Alert>;
  if (count === 0) return <Panel className="p-12 text-center text-stone-600">{empty}</Panel>;
  return children;
}

export function usePaged(items, size = 25) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages - 1);
  const pager = pages > 1 && (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 p-4 text-xs text-stone-700">
      <span>{current * size + 1} to {Math.min(items.length, (current + 1) * size)} of {items.length}</span>
      <span className="flex gap-2">
        <Button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
        <Button disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
      </span>
    </nav>
  );
  return [items.slice(current * size, (current + 1) * size), pager];
}

export function Modal({ title, subtitle, onClose, footer, size = 'max-w-lg', children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement;
    box.current.focus();
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      // With one dialog on top of another, only the top one reacts.
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== box.current) return;
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const items = [...box.current.querySelectorAll('button, a[href], input, select, textarea')].filter((el) => !el.disabled && el.offsetParent);
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (!document.querySelector('[role="dialog"]')) document.body.style.overflow = '';
      opener?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-900/60">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`bg-white rounded-2xl w-full ${size} max-h-[92vh] flex flex-col shadow-2xl focus:outline-none`}>
        <div className="p-5 border-b border-stone-200 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-stone-900">{title}</h2>
            {subtitle && <div className="text-xs text-stone-600 mt-1">{subtitle}</div>}
          </div>
          <IconButton label="Close" onClick={onClose}><X className="w-5 h-5" /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm" tabIndex={0} role="group" aria-label={title}>{children}</div>
        {footer && <div className="p-4 border-t border-stone-200 flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

const FeedbackContext = createContext(null);

/** Result messages, confirmation questions, and one way to run any action that can fail. */
export function FeedbackProvider({ children }) {
  const [notice, setNotice] = useState(null);
  const [question, setQuestion] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!notice || notice.error) return undefined;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const run = useCallback(async (action, success) => {
    setBusy(true);
    try {
      await action();
      setNotice({ text: success });
      return true;
    } catch (error) {
      console.error(error);
      setNotice({ text: errorMessage(error), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  const confirm = useCallback((options) => setQuestion(options), []);

  return (
    <FeedbackContext.Provider value={{ run, confirm, busy }}>
      {children}
      {question && (
        <Modal title={question.title} size="max-w-md" onClose={() => setQuestion(null)} footer={(
          <>
            <Button onClick={() => setQuestion(null)}>Keep as it is</Button>
            <Button variant={question.variant || 'danger'} disabled={busy} onClick={async () => { await run(question.action, question.success); setQuestion(null); }}>{question.button}</Button>
          </>
        )}><p className="text-stone-700">{question.message}</p></Modal>
      )}
      <div aria-live="polite" className="fixed bottom-4 right-4 z-[60] max-w-sm">
        {notice && (
          <div className={`flex items-start gap-3 p-4 rounded-xl shadow-lg text-sm font-medium text-white ${notice.error ? 'bg-rose-800' : 'bg-stone-900'}`}>
            <span>{notice.text}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}><X className="w-4 h-4" /></button>
          </div>
        )}
      </div>
    </FeedbackContext.Provider>
  );
}

export const useFeedback = () => useContext(FeedbackContext);
