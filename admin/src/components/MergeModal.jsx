import { useState } from 'react';
import { mergeCustomers } from '../lib/api';
import { formatDateTime, millis, phoneDigits } from '../lib/format';
import { useAuth } from '../hooks/useAuth';
import { Button, Modal, useFeedback } from './ui';

const plain = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z ]/g, '').trim().replace(/\s+/g, ' ');
/** Pairs that may be one person. A person decides: nothing is merged automatically. */
export const findDuplicates = (customers) => {
  const pairs = [];
  const seen = new Map();
  for (const c of customers) {
    const keys = [[`n${plain(c.name)}`, 'the same name', plain(c.name).includes(' ')], [`p${phoneDigits(c.phone)}`, 'the same phone number', phoneDigits(c.phone).length > 6], [`e${c.email}`, 'the same email address', Boolean(c.email)]];
    for (const [key, why, useful] of keys) {
      if (!useful) continue;
      const other = seen.get(key);
      if (other && !pairs.some((p) => (p.a === other && p.b === c))) pairs.push({ a: other, b: c, why });
      if (!other) seen.set(key, c);
    }
  }
  return pairs;
};

export default function MergeModal({ pair, onClose }) {
  const { run, busy } = useFeedback();
  const { can } = useAuth();
  // The older profile is usually the one with the history.
  const [keep, setKeep] = useState([...pair].sort((a, b) => millis(a.createdAt) - millis(b.createdAt))[0].id);
  const other = pair.find((c) => c.id !== keep);
  const merge = async () => { if (await run(() => mergeCustomers(keep, other.id), 'The two profiles are now one.')) onClose(); };
  return (
    <Modal title="Compare two profiles" size="max-w-3xl" onClose={onClose} footer={<><Button onClick={onClose}>Keep both</Button>{can('manager') && <Button variant="primary" disabled={busy} onClick={merge}>Merge into the chosen profile</Button>}</>}>
      <p>{can('manager') ? 'Choose the profile to keep. Leads, messages, contact history and bookings of the other one move to it. Empty fields are filled in, tags and notes are combined, and both email addresses stay known.' : 'Ask a manager to merge them if they are the same person.'}</p>
      <div className="grid sm:grid-cols-2 gap-4">
        {pair.map((c) => (
          <label key={c.id} className={`p-4 rounded-xl border-2 space-y-1 ${keep === c.id ? 'border-safari-800 bg-stone-50' : 'border-stone-200'}`}>
            <span className="flex gap-2 font-bold"><input type="radio" name="keep" checked={keep === c.id} onChange={() => setKeep(c.id)} className="accent-safari-800" />Keep {c.name}</span>
            {[['Email', c.email], ['Phone', c.phone], ['Country', c.country], ['Tags', (c.tags || []).join(', ')], ['Marketing', c.marketingConsent ? 'Agreed' : 'Not agreed'], ['Added', formatDateTime(c.createdAt)]].map(([k, v]) => <span key={k} className="block text-sm break-words"><span className="text-stone-600">{k}:</span> {v || 'Not given'}</span>)}
          </label>
        ))}
      </div>
      <p className="text-xs text-stone-600">Marketing agreement is kept only if the profile you keep has it.</p>
    </Modal>
  );
}
