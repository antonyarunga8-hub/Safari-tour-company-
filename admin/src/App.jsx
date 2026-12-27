import { useEffect, useState } from 'react';
import { CalendarCheck2, Compass, History, Image, LayoutDashboard, MessageSquare, Settings as Cog, Star } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DataProvider, useData } from './hooks/useData';
import { FeedbackProvider } from './components/ui';
import BookingDetailModal from './components/BookingDetailModal';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Activity from './pages/Activity';
import Bookings from './pages/Bookings';
import Dashboard from './pages/Dashboard';
import Gallery from './pages/Gallery';
import Inquiries from './pages/Inquiries';
import { Login, NoAccess } from './pages/Login';
import Packages from './pages/Packages';
import Reviews from './pages/Reviews';
import Settings from './pages/Settings';

const PAGES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, page: Dashboard, description: 'What needs attention today.' },
  { id: 'bookings', label: 'Bookings and quotes', icon: CalendarCheck2, page: Bookings, description: 'Check availability, then confirm, price or cancel requests.' },
  { id: 'inquiries', label: 'Inquiries', icon: MessageSquare, page: Inquiries, description: 'Messages from the contact form.' },
  { id: 'reviews', label: 'Reviews', icon: Star, page: Reviews, description: 'Reviews stay hidden until approved.' },
  { id: 'packages', label: 'Packages', icon: Compass, page: Packages, description: 'Safaris, prices, itineraries and photos.' },
  { id: 'gallery', label: 'Gallery', icon: Image, page: Gallery, description: 'Photos on the gallery page.' },
  { id: 'activity', label: 'Activity log', icon: History, page: Activity, description: 'Who changed what, and when.' },
  { id: 'settings', label: 'Settings', icon: Cog, page: Settings, description: 'Exchange rate, administrators and newsletter list.' },
];
const pageFromUrl = () => PAGES.find((p) => p.id === window.location.hash.slice(1)) || PAGES[0];

function Portal() {
  const [current, setCurrent] = useState(pageFromUrl);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookingId, setBookingId] = useState(null);
  const { bookings, inquiries, reviews } = useData();

  useEffect(() => {
    const onHash = () => { setCurrent(pageFromUrl()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const badges = {
    bookings: bookings.data.filter((b) => b.status === 'pending').length,
    inquiries: inquiries.data.filter((i) => (i.status || 'new') === 'new').length,
    reviews: reviews.data.filter((r) => (r.status || 'pending') === 'pending').length,
  };
  const Page = current.page;
  return (
    <div className="min-h-screen bg-stone-100">
      <Sidebar pages={PAGES} current={current.id} badges={badges} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="lg:pl-72">
        <Header title={current.label} description={current.description} onMenu={() => setMenuOpen(true)} />
        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto"><Page onOpenBooking={setBookingId} /></main>
      </div>
      {bookingId && <BookingDetailModal key={bookingId} id={bookingId} onClose={() => setBookingId(null)} />}
    </div>
  );
}

function Gate() {
  const { user, isAdmin, loading } = useAuth();
  if (loading) return <p role="status" className="min-h-screen flex items-center justify-center bg-stone-900 text-white">Loading...</p>;
  if (!user) return <Login />;
  if (!isAdmin) return <NoAccess />;
  return <DataProvider><FeedbackProvider><Portal /></FeedbackProvider></DataProvider>;
}

export default function App() {
  return <AuthProvider><Gate /></AuthProvider>;
}
