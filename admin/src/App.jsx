import React, { useState } from 'react';
import { useAuth, AuthProvider } from './hooks/useAuth';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Dashboard from './pages/Dashboard';
import Packages from './pages/Packages';
import Bookings from './pages/Bookings';
import Reviews from './pages/Reviews';
import Gallery from './pages/Gallery';
import Inquiries from './pages/Inquiries';
import Login from './pages/Login';
import PackageModal from './components/PackageModal';
import BookingDetailModal from './components/BookingDetailModal';
import { Compass } from 'lucide-react';

function AdminContent() {
  const { user, isAdmin, loading } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  // Modals state
  const [packageModalState, setPackageModalState] = useState({ open: false, pkg: null });
  const [selectedBooking, setSelectedBooking] = useState(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-900 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-2xl bg-savanna-500 flex items-center justify-center text-safari-950 font-black animate-spin mb-4">
          <Compass className="w-7 h-7" />
        </div>
        <p className="text-sm font-bold text-stone-300 tracking-wider uppercase font-sans">
          Loading Wild Safari Admin...
        </p>
      </div>
    );
  }

  // Not authenticated
  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-stone-100 flex">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
        <Header currentTab={currentTab} setMobileOpen={setMobileOpen} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {currentTab === 'dashboard' && (
            <Dashboard
              setCurrentTab={setCurrentTab}
              onOpenNewPackage={() => setPackageModalState({ open: true, pkg: null })}
              onSelectBooking={(bk) => setSelectedBooking(bk)}
            />
          )}

          {currentTab === 'packages' && (
            <Packages
              onOpenCreate={() => setPackageModalState({ open: true, pkg: null })}
              onOpenEdit={(pkg) => setPackageModalState({ open: true, pkg })}
            />
          )}

          {currentTab === 'bookings' && (
            <Bookings onSelectBooking={(bk) => setSelectedBooking(bk)} />
          )}

          {currentTab === 'reviews' && <Reviews />}

          {currentTab === 'gallery' && <Gallery />}

          {currentTab === 'inquiries' && <Inquiries />}
        </main>
      </div>

      {/* Package Create/Edit Modal */}
      {packageModalState.open && (
        <PackageModal
          pkg={packageModalState.pkg}
          onClose={() => setPackageModalState({ open: false, pkg: null })}
          onSaved={() => {}}
        />
      )}

      {/* Booking Details Modal */}
      {selectedBooking && (
        <BookingDetailModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onUpdated={() => {}}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AdminContent />
    </AuthProvider>
  );
}
