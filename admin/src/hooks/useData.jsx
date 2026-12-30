import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './useAuth';
import { millis, toBooking } from '../lib/format';

const byNewest = (a, b) => millis(b.createdAt) - millis(a.createdAt);
const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0);
const COLLECTIONS = {
  packages: (a, b) => String(a.title || '').localeCompare(String(b.title || '')),
  bookings: byNewest,
  reviews: byNewest,
  inquiries: byNewest,
  customers: byName, suppliers: byName, destinations: byName, messageTemplates: byName, staff: byName, media: byNewest, notifications: byNewest, contentDrafts: byNewest,
  faqs: byOrder, teamProfiles: byOrder, offers: byOrder,
  leads: byNewest, campaigns: byNewest, automationRuns: byNewest, contentRevisions: byNewest,
  pages: (a, b) => String(a.title || '').localeCompare(String(b.title || '')),
  conversations: (a, b) => millis(b.lastMessageAt) - millis(a.lastMessageAt),
  contentItems: (a, b) => `${a.scheduledDate}${a.scheduledTime}`.localeCompare(`${b.scheduledDate}${b.scheduledTime}`),
  bookingServices: (a, b) => String(a.startDate).localeCompare(String(b.startDate)),
  tasks: (a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')),
  gallery: byOrder,
  payments: byNewest, refunds: byNewest,
};

const NOTHING = { data: [], loading: false, error: null };

/** Live view of a query. `source` must be stable between renders; null means no subscription. */
export function useLive(source) {
  const [state, setState] = useState({ data: [], loading: true, error: null });
  useEffect(() => (source ? onSnapshot(
    source,
    (snap) => setState({ data: snap.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })), loading: false, error: null }),
    (error) => {
      console.error('Live data stopped', error);
      setState({ data: [], loading: false, error });
    },
  ) : undefined), [source]);
  return source ? state : NOTHING;
}

// Sorted here rather than in the query: Firestore leaves out records that lack the sort field.
/** Live, sorted records. Pass false for a collection this person's role cannot read. */
export function useSorted(name, allowed = true) {
  const source = useMemo(() => (allowed ? collection(db, name) : null), [name, allowed]);
  const live = useLive(source);
  return useMemo(() => ({
    ...live,
    data: [...live.data].sort(COLLECTIONS[name]).map(name === 'bookings' ? toBooking : (d) => d),
  }), [live, name]);
}

/** A document under settings that staff may read. Undefined until it is loaded. */
export function useSetting(id) {
  const [value, setValue] = useState();
  useEffect(() => onSnapshot(doc(db, 'settings', id), (snap) => setValue(snap.data() || {}), console.error), [id]);
  return value;
}

const DataContext = createContext(null);

/** One subscription per collection, shared by every page. */
export function DataProvider({ children }) {
  const { user, isAdmin, can } = useAuth();
  const packages = useSorted('packages');
  const bookings = useSorted('bookings', can('sales') || can('operations'));
  const reviews = useSorted('reviews', can('content'));
  const inquiries = useSorted('inquiries', can('sales'));
  const gallery = useSorted('gallery');
  const staff = useSorted('staff');
  const conversations = useSorted('conversations', can('sales'));
  // Rules only allow a query that stays inside the person's own teams.
  const areas = ['general', 'sales', 'suppliers', 'content', 'marketing', 'operations'].filter((area) => area === 'general' || can(area)).join();
  const taskSource = useMemo(() => (isAdmin ? collection(db, 'tasks') : query(collection(db, 'tasks'), where('area', 'in', areas.split(',')))), [isAdmin, areas]);
  const liveTasks = useLive(taskSource);
  const tasks = useMemo(() => ({ ...liveTasks, data: [...liveTasks.data].sort(COLLECTIONS.tasks) }), [liveTasks]);
  const drafts = useSorted('contentDrafts', can('content'));
  const noticeSource = useMemo(() => query(collection(db, 'notifications'), where('uid', '==', user.uid)), [user.uid]);
  const liveNotices = useLive(noticeSource);
  const notifications = useMemo(() => ({ ...liveNotices, data: [...liveNotices.data].sort(byNewest) }), [liveNotices]);
  const [automation, setAutomation] = useState({});
  useEffect(() => onSnapshot(doc(db, 'settings', 'automation'), (snap) => setAutomation(snap.data() || {}), console.error), []);
  return <DataContext.Provider value={{ drafts, notifications, automation, packages, bookings, reviews, inquiries, gallery, staff, conversations, tasks }}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
