import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { millis, toBooking } from '../lib/format';

const byNewest = (a, b) => millis(b.createdAt) - millis(a.createdAt);
const COLLECTIONS = {
  packages: (a, b) => String(a.title || '').localeCompare(String(b.title || '')),
  bookings: byNewest,
  reviews: byNewest,
  inquiries: byNewest,
  gallery: (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0),
};

/** Live view of a query. `source` must be stable between renders. */
export function useLive(source) {
  const [state, setState] = useState({ data: [], loading: true, error: null });
  useEffect(() => onSnapshot(
    source,
    (snap) => setState({ data: snap.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })), loading: false, error: null }),
    (error) => {
      console.error('Live data stopped', error);
      setState({ data: [], loading: false, error });
    },
  ), [source]);
  return state;
}

// Sorted here rather than in the query: Firestore leaves out records that lack the sort field.
function useSorted(name) {
  const source = useMemo(() => collection(db, name), [name]);
  const live = useLive(source);
  return useMemo(() => ({
    ...live,
    data: [...live.data].sort(COLLECTIONS[name]).map(name === 'bookings' ? toBooking : (d) => d),
  }), [live, name]);
}

const DataContext = createContext(null);

/** One subscription per collection, shared by every page. */
export function DataProvider({ children }) {
  const packages = useSorted('packages');
  const bookings = useSorted('bookings');
  const reviews = useSorted('reviews');
  const inquiries = useSorted('inquiries');
  const gallery = useSorted('gallery');
  return <DataContext.Provider value={{ packages, bookings, reviews, inquiries, gallery }}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
