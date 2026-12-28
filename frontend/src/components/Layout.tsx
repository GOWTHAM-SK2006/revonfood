import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Crosshair,
  Crown,
  Gift,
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
import { useToast } from '../context/ToastContext';
import { api, openReconnectingSocket } from '../lib/api';
import { Address, NotificationItem } from '../types';
import { ScrollProgressBar } from './Motion';

const SAVED_LOCATIONS = [
  { label: 'Chennai, Tambaram', lat: 12.9249, lng: 80.1275 },
  { label: 'Chennai, Velachery', lat: 12.9815, lng: 80.218 },
  { label: 'Chennai, Chromepet', lat: 12.9516, lng: 80.1462 },
  { label: 'Chennai, Adyar', lat: 13.0012, lng: 80.2565 },
  { label: 'Chennai, Guindy', lat: 13.0067, lng: 80.2206 },
];

export function RevonLogo() {
  return (
    <Link to="/" className="group flex items-center gap-2.5">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amberbrand text-white shadow-sm transition group-hover:bg-chocolate">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            d="M12 2C7.8 2 4.5 5.3 4.5 9.4c0 5.3 7.5 12.6 7.5 12.6s7.5-7.3 7.5-12.6C19.5 5.3 16.2 2 12 2Z"
            fill="currentColor"
            stroke="#FFF9F0"
            strokeWidth="1.4"
          />
          <path
            d="M8.5 10.5h7M9 8.2l1.2 1.8L12 7.5l1.8 2.5L15 8.2"
            stroke="#FFF9F0"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
        </svg>
      </div>
      <div className="leading-none">
        <div className="font-sans text-xl font-bold tracking-[0.07em] text-chocolate">REVON</div>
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
  const { showToast } = useToast();
  const { deliveryAddress, setDeliveryAddress, totalCount, subtotal, restaurantName, clearCart } =
    useCart();

  const [locOpen, setLocOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [customLoc, setCustomLoc] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cartBump, setCartBump] = useState(false);

  useEffect(() => {
    if (totalCount <= 0) return;
    setCartBump(false);
    const id = window.requestAnimationFrame(() => setCartBump(true));
    return () => window.cancelAnimationFrame(id);
  }, [totalCount]);

  const loadNotifications = () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    api
      .get<{ unread_count: number; items: NotificationItem[] }>('/notifications')
      .then((res) => {
        setNotifications(res.items);
        setUnreadCount(res.unread_count);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    if (!user) return;
    api.get<Address[]>('/addresses').then(setSavedAddresses).catch(() => {});

    const closeWs = openReconnectingSocket(
      '/ws/notifications',
      (data) => {
        const msg = data as { event?: string; notification?: NotificationItem };
        if (msg.event === 'NOTIFICATION' && msg.notification) {
          setNotifications((prev) => [msg.notification!, ...prev]);
          setUnreadCount((c) => c + 1);
          showToast(msg.notification.title, 'info');
        }
      },
      loadNotifications
    );
    return closeWs;
  }, [user]);

  const markAllRead = () => {
    api
      .post('/notifications/mark-read', {})
      .then(() => {
        setUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      })
      .catch(() => {});
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation not supported in this browser', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setDeliveryAddress(`GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`, { lat, lng });
        setLocOpen(false);
        showToast('Delivery coordinates updated', 'success');
      },
      () => showToast('Location permission denied. Select an area manually.', 'error')
    );
  };

  // Customer-only navigation (internal staff portals remain hidden from customer UI)
  const navItems = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Search', to: '/discover', icon: Search },
    { label: 'Orders', to: '/orders', icon: LayoutGrid },
    { label: 'Offers', to: '/offers', icon: TicketPercent },
    { label: 'Account', to: '/account', icon: User },
  ];

  const activeIndex = navItems.findIndex((item) =>
    item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
  );

  return (
    <div className="flex min-h-screen flex-col bg-cream text-chocolate">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-softborder/80 bg-cream/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 sm:py-3 lg:px-8">
          <div className="flex min-w-0 items-center gap-6 lg:gap-8">
            <div className="hidden md:block">
              <RevonLogo />
            </div>

            {/* Mobile Compact Location Header (label + address below) */}
            <button
              onClick={() => setLocOpen(true)}
              className="flex min-w-0 flex-1 flex-col items-start text-left md:hidden"
            >
              <span className="flex items-center gap-1 text-sm font-bold leading-tight text-chocolate">
                <MapPin className="h-4 w-4 shrink-0 text-amberbrand" />
                <span className="truncate">
                  {deliveryAddress.includes(',') ? deliveryAddress.split(',')[0] : 'Deliver to'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-mocha" />
              </span>
              <span className="max-w-[195px] truncate pl-5 text-[11px] font-medium text-mocha/85">
                {deliveryAddress}
              </span>
            </button>

            {/* Desktop Customer Navigation */}
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                      active
                        ? 'bg-champagne/75 font-semibold text-chocolate shadow-sm'
                        : 'text-mocha hover:bg-champagne/35 hover:text-chocolate'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Desktop Location Selector */}
            <button
              onClick={() => setLocOpen(true)}
              className="hidden max-w-[230px] items-center gap-1.5 rounded-full border border-softborder bg-white px-3.5 py-2 text-sm font-medium text-chocolate shadow-sm transition hover:border-amberbrand/60 md:flex"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-amberbrand" />
              <span className="truncate">{deliveryAddress}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-mocha" />
            </button>

            {/* REVON Gold Shortcut */}
            <button
              onClick={() => navigate('/account?view=gold')}
              aria-label="REVON Gold"
              className="inline-flex h-9 items-center gap-1 rounded-full border border-amberbrand/35 bg-gradient-to-r from-[#FFF5DF] to-champagne/75 px-2.5 text-[10px] font-bold uppercase tracking-wide text-chocolate shadow-sm transition hover:border-amberbrand active:scale-95 sm:h-10 sm:px-3"
            >
              <Crown className="h-3.5 w-3.5 text-amberbrand" />
              <span>Gold</span>
            </button>

            {/* Rewards Shortcut */}
            <button
              onClick={() => navigate('/account?view=rewards')}
              aria-label="Rewards and Offers"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-softborder bg-white text-mocha shadow-sm transition hover:border-amberbrand/60 hover:text-chocolate sm:h-10 sm:w-10"
            >
              <Gift className="h-4 w-4 text-amberbrand" />
            </button>

            {/* Notification Shortcut */}
            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                if (!notifOpen) loadNotifications();
              }}
              aria-label="Notifications"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-softborder bg-white text-mocha shadow-sm transition hover:border-amberbrand/60 hover:text-chocolate sm:h-10 sm:w-10"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amberbrand px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Customer Profile Avatar */}
            <button
              onClick={() => navigate('/account')}
              aria-label="Account"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-softborder bg-champagne/60 text-chocolate shadow-sm transition hover:border-amberbrand sm:h-10 sm:w-10"
            >
              {user ? (
                <span className="text-xs font-bold text-chocolate">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
              ) : (
                <User className="h-4 w-4 text-mocha" />
              )}
            </button>

            {/* Notifications Dropdown */}
            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 top-12 z-50 w-[min(21rem,calc(100vw-2rem))] rounded-[24px] border border-softborder bg-white p-4 shadow-soft">
                  <div className="flex items-center justify-between border-b border-softborder pb-2.5">
                    <span className="font-serif text-base font-bold text-chocolate">
                      Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-[11px] font-semibold text-amberbrand hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="rounded-full p-1 text-mocha hover:bg-cream"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto">
                    {!user ? (
                      <div className="py-6 text-center">
                        <p className="text-xs text-mocha">Sign in to receive live order updates.</p>
                        <Link
                          to="/account"
                          onClick={() => setNotifOpen(false)}
                          className="mt-3 inline-block rounded-full bg-amberbrand px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Sign In
                        </Link>
                      </div>
                    ) : notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-mocha">You’re all caught up.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-2xl p-3 text-xs transition ${
                            n.is_read ? 'bg-cream/60 text-mocha' : 'bg-champagne/45 text-chocolate'
                          }`}
                        >
                          <div className="font-bold">{n.title}</div>
                          <div className="mt-0.5 leading-relaxed">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      {/* Main Content with GPU-composited page transition */}
      <main
        key={pathname}
        className="animate-page-enter mx-auto w-full max-w-7xl flex-1 px-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:px-8 md:pb-14"
      >
        {children}
      </main>

      {/* Customer-focused Footer (India E-Commerce & DPDP compliance) */}
      <footer className="hidden border-t border-softborder bg-cardlight/90 py-8 md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-mocha lg:px-8">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold tracking-wider text-chocolate">REVON</span>
            <span className="text-softborder">•</span>
            <span>Food. Delivery. Connected.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link to="/discover" className="transition hover:text-amberbrand">
              Restaurants
            </Link>
            <Link to="/offers" className="transition hover:text-amberbrand">
              Offers
            </Link>
            <Link to="/legal" className="transition hover:text-amberbrand">
              Terms &amp; Refunds
            </Link>
            <Link to="/legal" className="transition hover:text-amberbrand">
              Privacy Policy
            </Link>
            <Link to="/legal" className="transition hover:text-amberbrand">
              Grievance Officer
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Cart Preview (sits cleanly above unchanged floating bottom nav) */}
      {totalCount > 0 && pathname !== '/cart' && (
        <div
          onAnimationEnd={() => setCartBump(false)}
          className={`fixed bottom-[calc(5.6rem+env(safe-area-inset-bottom))] left-3 right-3 z-40 mx-auto max-w-lg sm:left-6 sm:right-6 md:bottom-6 ${
            cartBump ? 'animate-cart-bump' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 rounded-full border border-softborder bg-white/95 p-2 pl-3 shadow-pill backdrop-blur-xl">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-champagne/75 text-amberbrand">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-xs font-bold text-chocolate sm:text-sm">
                {restaurantName || 'Your Order'}
              </div>
              <div className="tabular-nums text-[11px] font-medium text-mocha">
                {totalCount} {totalCount === 1 ? 'item' : 'items'} • ₹{subtotal.toFixed(0)}
              </div>
            </div>
            <Link
              to="/cart"
              className="shrink-0 rounded-full bg-amberbrand px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-chocolate active:scale-95"
            >
              View Cart
            </Link>
            <button
              type="button"
              onClick={clearCart}
              aria-label="Clear cart"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-softborder bg-cream text-mocha transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Pill Mobile Bottom Navigation */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 md:hidden">
        <nav
          aria-label="Primary mobile navigation"
          className="pointer-events-auto mx-auto max-w-[440px] rounded-full border border-softborder/95 bg-cardlight/95 p-1.5 shadow-pill backdrop-blur-xl"
        >
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 rounded-full border border-amberbrand/20 bg-champagne/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                activeIndex >= 0 ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
              }`}
              style={{
                width: `${100 / navItems.length}%`,
                transform: `translateX(${Math.max(0, activeIndex) * 100}%)`,
              }}
            />

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-2 text-[11px] leading-none transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amberbrand/60 ${
                    active
                      ? 'font-semibold text-amberbrand'
                      : 'font-medium text-mocha/85 hover:text-chocolate'
                  }`}
                >
                  <Icon
                    className={`h-[21px] w-[21px] transition-transform duration-200 ${
                      active ? '-translate-y-[1px] scale-105 fill-amberbrand/20' : ''
                    }`}
                    strokeWidth={active ? 2.3 : 1.75}
                  />
                  <span className="tracking-[0.01em]">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Location Selector Modal */}
      {locOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/45 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setLocOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] border border-softborder bg-cardlight p-6 shadow-soft"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">
                Select Delivery Location
              </h3>
              <button
                onClick={() => setLocOpen(false)}
                className="rounded-full p-1.5 text-mocha transition hover:bg-champagne/40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <button
              onClick={detectLocation}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-amberbrand/60 bg-champagne/35 py-2.5 text-xs font-bold text-amberbrand transition hover:bg-champagne/65"
            >
              <Crosshair className="h-4 w-4" /> Detect Current GPS Location
            </button>
            <div className="mt-3 flex gap-2">
              <input
                value={customLoc}
                onChange={(e) => setCustomLoc(e.target.value)}
                placeholder="Enter area, street, or pincode..."
                className="revon-input py-2.5"
              />
              <button
                onClick={() => {
                  if (customLoc.trim()) {
                    setDeliveryAddress(customLoc.trim(), null);
                    setCustomLoc('');
                    setLocOpen(false);
                  }
                }}
                className="shrink-0 rounded-2xl bg-amberbrand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-chocolate"
              >
                Save
              </button>
            </div>
            {savedAddresses.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                  Saved Addresses
                </p>
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    onClick={() => {
                      setDeliveryAddress(
                        `${addr.line1}, ${addr.area}, ${addr.city} - ${addr.pincode}`,
                        addr.lat && addr.lng ? { lat: addr.lat, lng: addr.lng } : null
                      );
                      setLocOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-2xl border border-softborder bg-white px-3.5 py-2.5 text-left text-xs transition hover:border-amberbrand"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-amberbrand" />
                    <div className="truncate">
                      <span className="font-bold text-chocolate">{addr.label}: </span>
                      <span className="text-mocha">{addr.line1}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                Popular Areas
              </p>
              {SAVED_LOCATIONS.map((loc) => (
                <button
                  key={loc.label}
                  onClick={() => {
                    setDeliveryAddress(loc.label, { lat: loc.lat, lng: loc.lng });
                    setLocOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition ${
                    deliveryAddress === loc.label
                      ? 'border-amberbrand bg-champagne/45 font-semibold text-chocolate'
                      : 'border-softborder bg-cream/60 text-mocha hover:border-amberbrand/50'
                  }`}
                >
                  <MapPin className="h-4 w-4 text-amberbrand" />
                  <span>{loc.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
