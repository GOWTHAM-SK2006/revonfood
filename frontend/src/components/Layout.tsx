import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Home,
  LayoutGrid,
  MapPin,
  Search,
  ShoppingBag,
  TicketPercent,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const SAVED_LOCATIONS = [
  'Chennai, Tambaram',
  'Chennai, Velachery',
  'Chennai, Chromepet',
  'Chennai, Adyar',
  'Chennai, Guindy',
];

export function RevonLogo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 group">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amberbrand text-white shadow-sm">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 2C7.8 2 4.5 5.3 4.5 9.4c0 5.3 7.5 12.6 7.5 12.6s7.5-7.3 7.5-12.6C19.5 5.3 16.2 2 12 2Z"
            fill="#C8792C"
            stroke="#FFF9F0"
            strokeWidth="1.5"
          />
          <path d="M8.5 10.5h7M9 8.2l1.2 1.8L12 7.5l1.8 2.5L15 8.2" stroke="#FFF9F0" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
        </svg>
      </div>
      <div className="leading-none">
        <div className="font-sans text-xl font-bold tracking-[0.06em] text-chocolate">REVON</div>
        <div className="mt-0.5 text-[10px] font-medium tracking-wide text-mocha/80">
          Food. Delivery. Connected.
        </div>
      </div>
    </Link>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { deliveryAddress, setDeliveryAddress, totalCount, subtotal } = useCart();
  const [locOpen, setLocOpen] = useState(false);
  const [customLoc, setCustomLoc] = useState('');

  const navItems = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Search', to: '/discover', icon: Search },
    { label: 'Orders', to: '/orders', icon: LayoutGrid },
    { label: 'Offers', to: '/offers', icon: TicketPercent },
    { label: 'Account', to: '/account', icon: User },
  ];

  const isDashboard = pathname.startsWith('/dashboard');

  return (
    <div className="min-h-screen bg-cream text-chocolate">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-softborder/80 bg-cream/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <RevonLogo />
            {/* Desktop Navigation */}
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                      active
                        ? 'bg-champagne/60 text-chocolate'
                        : 'text-mocha hover:bg-champagne/30 hover:text-chocolate'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                to="/dashboard"
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  isDashboard
                    ? 'bg-chocolate text-cream'
                    : 'text-mocha hover:bg-champagne/30 hover:text-chocolate'
                }`}
              >
                Portals
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setLocOpen(true)}
              className="flex max-w-[160px] items-center gap-1.5 rounded-full border border-softborder bg-cardlight px-2.5 py-1.5 text-xs font-medium text-chocolate transition hover:border-amberbrand/50 sm:max-w-[220px] sm:px-3.5 sm:text-sm"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-amberbrand" />
              <span className="truncate">{deliveryAddress}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-mocha" />
            </button>

            <button
              onClick={() => navigate('/orders')}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-softborder bg-cardlight text-mocha transition hover:border-amberbrand/50 hover:text-chocolate"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amberbrand" />
            </button>

            <button
              onClick={() => navigate('/account')}
              aria-label="Profile"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-softborder bg-cardlight text-mocha transition hover:border-amberbrand/50 hover:text-chocolate"
            >
              {user ? (
                <span className="text-xs font-bold text-amberbrand">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
              ) : (
                <User className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 md:pb-16">{children}</main>

      {/* Floating Cart Bar */}
      {totalCount > 0 && pathname !== '/cart' && (
        <div className="fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-lg md:bottom-6">
          <Link
            to="/cart"
            className="flex items-center justify-between rounded-2xl bg-chocolate px-5 py-3.5 text-cream shadow-soft transition hover:bg-mocha"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amberbrand text-white">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">
                  {totalCount} {totalCount === 1 ? 'item' : 'items'} in cart
                </div>
                <div className="text-xs text-champagne">₹{subtotal.toFixed(0)} + taxes</div>
              </div>
            </div>
            <span className="text-sm font-semibold text-champagne">View Cart →</span>
          </Link>
        </div>
      )}

      {/* Sticky Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-softborder bg-cardlight/95 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex min-w-[56px] flex-col items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition ${
                  active ? 'text-amberbrand' : 'text-mocha'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Location Selector Modal */}
      {locOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/40 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-md rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-chocolate">
                Select Delivery Location
              </h3>
              <button
                onClick={() => setLocOpen(false)}
                className="rounded-full p-1.5 text-mocha hover:bg-champagne/40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex gap-2">
              <input
                value={customLoc}
                onChange={(e) => setCustomLoc(e.target.value)}
                placeholder="Search area or enter address..."
                className="flex-1 rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amberbrand"
              />
              <button
                onClick={() => {
                  if (customLoc.trim()) {
                    setDeliveryAddress(customLoc.trim());
                    setCustomLoc('');
                    setLocOpen(false);
                  }
                }}
                className="rounded-xl bg-amberbrand px-4 py-2.5 text-sm font-semibold text-white hover:bg-mocha"
              >
                Save
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {SAVED_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  onClick={() => {
                    setDeliveryAddress(loc);
                    setLocOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                    deliveryAddress === loc
                      ? 'border-amberbrand bg-champagne/40 font-semibold text-chocolate'
                      : 'border-softborder bg-cream/60 text-mocha hover:border-amberbrand/50'
                  }`}
                >
                  <MapPin className="h-4 w-4 text-amberbrand" />
                  <span>{loc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

