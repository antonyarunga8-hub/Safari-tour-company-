import { useEffect, useState } from 'react';
import {
  BarChart3, Bell, Wallet, Mail, Bot, CalendarCheck2, CircleHelp, Contact, Images, Send, Tag, Users, CalendarDays, Compass, FileText, Handshake, History, Image, LayoutDashboard, ListChecks, MapPinned, Megaphone, MessageCircle, MessageSquare, Settings as Cog, Star, Target, UserRound, UsersRound,
} from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DataProvider, useData } from './hooks/useData';
import { FeedbackProvider } from './components/ui';
import BookingDetailModal from './components/BookingDetailModal';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Emails from './pages/Emails';
import Department from './pages/Department';
import Faqs from './pages/Faqs';
import Media from './pages/Media';
import Notifications from './pages/Notifications';
import Offers from './pages/Offers';
import People from './pages/People';
import Publishing from './pages/Publishing';
import Payments from './pages/Payments';
import Reports from './pages/Reports';
import Activity from './pages/Activity';
import Automation from './pages/Automation';
import Bookings from './pages/Bookings';
import Calendar from './pages/Calendar';
import Campaigns from './pages/Campaigns';
import Care from './pages/Care';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Destinations from './pages/Destinations';
import Gallery from './pages/Gallery';
import Inquiries from './pages/Inquiries';
import Leads from './pages/Leads';
import { Login, NoAccess } from './pages/Login';
import Packages from './pages/Packages';
import Pages from './pages/Pages';
import Reviews from './pages/Reviews';
import Settings from './pages/Settings';
import Suppliers from './pages/Suppliers';
import Tasks from './pages/Tasks';
import Team from './pages/Team';
import { today } from './lib/format';

/** `areas`: roles that see the page. The rules and functions enforce the same limits. */
const ALL = ['sales', 'suppliers', 'content', 'marketing', 'operations'];
const PAGES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, page: Dashboard, areas: ALL, description: 'What needs attention today.' },
  { id: 'tasks', label: 'Tasks', icon: ListChecks, page: Tasks, areas: ALL, description: 'Work for you and your team, including reminders the system adds.' },
  { id: 'notifications', label: 'Notifications', icon: Bell, page: Notifications, areas: ALL, description: 'What changed in your work since you last looked.' },
  { id: 'reports', label: 'Reports', icon: BarChart3, page: Reports, areas: ['manager'], description: 'Sales, care, partners, website and marketing in figures.' },
  { id: 'bookings', group: 'Sales and care', label: 'Bookings and quotes', icon: CalendarCheck2, page: Bookings, areas: ['sales', 'operations'], description: 'Check availability, then confirm, price or cancel requests.' },
  { id: 'inquiries', group: 'Sales and care', label: 'Inquiries', icon: MessageSquare, page: Inquiries, areas: ['sales'], description: 'Messages from the contact form.' },
  { id: 'leads', group: 'Sales and care', label: 'Leads', icon: Target, page: Leads, areas: ['sales'], description: 'Every possible trip, from first contact to won or lost.' },
  { id: 'customers', group: 'Sales and care', label: 'Customers', icon: UserRound, page: Customers, areas: ['sales'], description: 'Profiles, booking history and contact history.' },
  { id: 'care', group: 'Sales and care', label: 'WhatsApp care', icon: MessageCircle, page: Care, areas: ['sales'], description: 'Conversations, who handles them, and reply templates.' },
  { id: 'emails', group: 'Sales and care', label: 'Email delivery', icon: Mail, page: Emails, areas: ['manager'], description: 'Which emails arrived, and which need another way.' },
  { id: 'payments', group: 'Sales and care', label: 'Payment records', icon: Wallet, page: Payments, areas: ['manager'], description: 'Money received and returned, refunds to decide, and a check against your bank.' },
  { id: 'suppliers', group: 'Partners', label: 'Suppliers', icon: Handshake, page: Suppliers, areas: ['suppliers', 'sales', 'operations'], description: 'Lodges, guides, transport and activities, from application to active.' },
  { id: 'packages', group: 'Website', label: 'Packages', icon: Compass, page: Packages, areas: ['content'], description: 'Safaris, prices, itineraries and photos.' },
  { id: 'destinations', group: 'Website', label: 'Destinations', icon: MapPinned, page: Destinations, areas: ['content'], description: 'Places shown on the destinations page.' },
  { id: 'pages', group: 'Website', label: 'Pages', icon: FileText, page: Pages, areas: ['content'], description: 'Page text and how pages look in search results.' },
  { id: 'gallery', group: 'Website', label: 'Gallery', icon: Image, page: Gallery, areas: ['content'], description: 'Photos on the gallery page.' },
  { id: 'faqs', group: 'Website', label: 'Questions', icon: CircleHelp, page: Faqs, areas: ['content'], description: 'Questions and answers on the website.' },
  { id: 'people', group: 'Website', label: 'Team profiles', icon: Contact, page: People, areas: ['content'], description: 'Guides and team members shown on the About page.' },
  { id: 'offers', group: 'Website', label: 'Offers', icon: Tag, page: Offers, areas: ['content'], description: 'Offers on the home page, with their conditions and dates.' },
  { id: 'media', group: 'Website', label: 'Media library', icon: Images, page: Media, areas: ['content', 'marketing'], description: 'Every photo, who took it, and whether we may use it.' },
  { id: 'publishing', group: 'Website', label: 'Publishing', icon: Send, page: Publishing, areas: ['content'], description: 'Drafts, reviews, scheduled changes and deleted content.' },
  { id: 'reviews', group: 'Website', label: 'Reviews', icon: Star, page: Reviews, areas: ['content'], description: 'Reviews stay hidden until approved.' },
  { id: 'calendar', group: 'Marketing', label: 'Content calendar', icon: CalendarDays, page: Calendar, areas: ['marketing'], description: 'Eight weeks of content, from draft to published.' },
  { id: 'campaigns', group: 'Marketing', label: 'Campaigns', icon: Megaphone, page: Campaigns, areas: ['marketing'], description: 'Goals, owners and results.' },
  { id: 'department', group: 'Marketing', label: 'Department', icon: Users, page: Department, areas: ['marketing'], description: 'Who does what, workload and deadlines.' },
  { id: 'team', group: 'Company', label: 'Team', icon: UsersRound, page: Team, areas: ALL, description: 'Who does what, and what they can open.' },
  { id: 'automation', group: 'Company', label: 'Automation', icon: Bot, page: Automation, areas: [], description: 'Daily reminders and connections to other services.' },
  { id: 'activity', group: 'Company', label: 'Activity log', icon: History, page: Activity, areas: [], description: 'Who changed what, and when.' },
  { id: 'settings', group: 'Company', label: 'Settings', icon: Cog, page: Settings, areas: [], description: 'Contact details, exchange rate, administrators and newsletter list.' },
];
/** The address holds the page and the open record: #leads/abc */
const fromUrl = () => {
  const [id, record] = window.location.hash.slice(1).split('/');
  return { id, openId: record ? decodeURIComponent(record) : null };
};

function Portal() {
  const [place, setPlace] = useState(fromUrl);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, can, isAdmin } = useAuth();
  const { bookings, inquiries, reviews, tasks, conversations, notifications, drafts } = useData();
  const pages = PAGES.filter((p) => isAdmin || p.areas.some(can));
  const current = pages.find((p) => p.id === place.id) || pages[0];
  const openId = current.id === place.id ? place.openId : null;
  const onOpen = (id) => { window.location.hash = id ? `${current.id}/${encodeURIComponent(id)}` : current.id; };

  useEffect(() => {
    let shown = fromUrl().id;
    const onHash = () => {
      const next = fromUrl();
      setPlace(next);
      if (next.id !== shown) window.scrollTo(0, 0);
      shown = next.id;
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const badges = {
    bookings: bookings.data.filter((b) => b.status === 'pending').length,
    inquiries: inquiries.data.filter((i) => (i.status || 'new') === 'new').length,
    tasks: tasks.data.filter((t) => t.assigneeUid === user.uid && ['open', 'in_progress'].includes(t.status) && t.dueDate && t.dueDate <= today()).length,
    care: conversations.data.filter((c) => c.status === 'waiting_staff').length,
    notifications: notifications.data.filter((n) => !n.readAt).length,
    publishing: can('manager') ? drafts.data.filter((d) => d.state === 'in_review').length : 0,
    reviews: reviews.data.filter((r) => (r.status || 'pending') === 'pending').length,
  };
  const Page = current.page;
  return (
    <div className="min-h-screen bg-stone-100">
      <Sidebar pages={pages} current={current.id} badges={badges} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="lg:pl-72">
        <Header title={current.label} description={current.description} unread={badges.notifications} onMenu={() => setMenuOpen(true)} />
        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto"><Page key={current.id} openId={openId} onOpen={onOpen} onOpenBooking={(id) => { window.location.hash = `bookings/${id}`; }} /></main>
      </div>
      {current.id === 'bookings' && openId && <BookingDetailModal key={openId} id={openId} onClose={() => onOpen(null)} />}
    </div>
  );
}

function Gate() {
  const { user, isStaff, loading } = useAuth();
  if (loading) return <p role="status" className="min-h-screen flex items-center justify-center bg-stone-900 text-white">Loading...</p>;
  if (!user) return <Login />;
  if (!isStaff) return <NoAccess />;
  return <DataProvider><FeedbackProvider><Portal /></FeedbackProvider></DataProvider>;
}

export default function App() {
  return <AuthProvider><Gate /></AuthProvider>;
}
