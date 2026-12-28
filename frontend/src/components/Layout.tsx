import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Crosshair,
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

const SAVED_LOCATIONS = [
  { label: 'Chennai, Tambaram', lat: 12.9249, lng: 80.1275 },
  { label: 'Chennai, Velachery', lat: 12.9815, lng: 80.218 },
  { label: 'Chennai, Chromepet', lat: 12.9516, lng: 80.1462 },
  { label: 'Chennai, Adyar', lat: 13.0012, lng: 80.2565 },
  { label: 'Chennai, Guindy', lat: 13.0067, lng: 80.2206 },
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
  const { showToast } = useToast();
  const { deliveryAddress, setDeliveryAddress, totalCount, subtotal } = useCart();

  const [locOpen, setLocOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [customLoc, setCustomLoc] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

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

  const navItems = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Search', to: '/discover', icon: Search },
    { label: 'Orders', to: '/orders', icon: LayoutGrid },
    { label: 'Offers', to: '/offers', icon: TicketPercent },
    { label: 'Account', to: '/account', icon: User },
  ];

  const isDashboard = pathname.startsWith('/dashboard');

  return (
    <div className="flex min-h-screen flex-col bg-cream text-chocolate">
      <header className="sticky top-0 z-40 border-b border-softborder/80 bg-cream/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <RevonLogo />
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

          <div className="relative flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setLocOpen(true)}
              className="flex max-w-[155px] items-center gap-1.5 rounded-full border border-softborder bg-cardlight px-2.5 py-1.5 text-xs font-medium text-chocolate transition hover:border-amberbrand/50 sm:max-w-[220px] sm:px-3.5 sm:text-sm"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-amberbrand" />
              <span className="truncate">{deliveryAddress}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-mocha" />
            </button>

            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                if (!notifOpen) loadNotifications();
              }}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-softborder bg-cardlight text-mocha transition hover:border-amberbrand/50 hover:text-chocolate"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amberbrand px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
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

            {/* Real Notifications Dropdown */}
            {notifOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-3xl border border-softborder bg-white p-4 shadow-soft">
                <div className="flex items-center justify-between pb-2 border-b border-softborder">
                  <span className="font-serif text-base font-bold text-chocolate">Notifications</span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="text-[11px] font-semibold text-amberbrand hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button onClick={() => setNotifOpen(false)}>
                      <X className="h-4 w-4 text-mocha" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                  {!user ? (
                    <p className="py-6 text-center text-xs text-mocha">
                      Sign in to receive live order alerts.
                    </p>
                  ) : notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-mocha">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-2xl p-3 text-xs ${
                          n.is_read ? 'bg-cream/50 text-mocha' : 'bg-champagne/40 text-chocolate'
                        }`}
                      >
                        <div className="font-bold">{n.title}</div>
                        <div className="mt-0.5">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:pb-12">
        {children}
      </main>

      {/* Footer with India E-Commerce / DPDP / Grievance Compliance */}
      <footer className="hidden border-t border-softborder bg-cardlight/70 py-6 md:block">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-mocha">
          <div>
            <span className="font-bold text-chocolate">REVON</span> — Food. Delivery. Connected.
          </div>
          <div className="flex flex-wrap gap-4">
            <Link to="/legal" className="hover:text-amberbrand">
              Terms &amp; Refunds
            </Link>
            <Link to="/legal" className="hover:text-amberbrand">
              Privacy (DPDP)
            </Link>
            <Link to="/legal" className="hover:text-amberbrand">
              Grievance Officer
            </Link>
            <Link to="/dashboard" className="hover:text-amberbrand">
              Partner Portals
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Cart Bar */}
      {totalCount > 0 && pathname !== '/cart' && (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto max-w-lg md:bottom-6">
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
                <div className="text-xs text-champagne">₹{subtotal.toFixed(0)} + fees &amp; GST</div>
              </div>
            </div>
            <span className="text-sm font-semibold text-champagne">View Cart →</span>
          </Link>
        </div>
      )}

      {/* Floating Pill Mobile Bottom Navigation */}
      {(() => {
        const activeIndex = navItems.findIndex((item) =>
          item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
        );
        return (
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 md:hidden">
            <nav
              aria-label="Primary mobile navigation"
              className="pointer-events-auto mx-auto max-w-[440px] rounded-full border border-softborder/90 bg-cardlight/95 p-1.5 shadow-[0_14px_34px_-10px_rgba(56,37,29,0.22),0_4px_12px_-4px_rgba(91,70,50,0.12)] backdrop-blur-xl"
            >
              <div className="relative flex items-center">
                {/* Sliding Active Pill Highlight */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 left-0 rounded-full border border-amberbrand/20 bg-champagne/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    activeIndex >= 0 ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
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
        );
      })()}

      {/* Location Modal */}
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
            <button
              onClick={detectLocation}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amberbrand bg-champagne/30 py-2.5 text-xs font-bold text-amberbrand hover:bg-champagne/60"
            >
              <Crosshair className="h-4 w-4" /> Detect Current GPS Location
            </button>
            <div className="mt-3 flex gap-2">
              <input
                value={customLoc}
                onChange={(e) => setCustomLoc(e.target.value)}
                placeholder="Search area or enter full address..."
                className="flex-1 rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amberbrand"
              />
              <button
                onClick={() => {
                  if (customLoc.trim()) {
                    setDeliveryAddress(customLoc.trim(), null);
                    setCustomLoc('');
                    setLocOpen(false);
                  }
                }}
                className="rounded-xl bg-amberbrand px-4 py-2.5 text-sm font-semibold text-white hover:bg-mocha"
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
                    className="flex w-full items-center gap-2.5 rounded-xl border border-softborder bg-white px-3.5 py-2 text-left text-xs hover:border-amberbrand"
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
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-sm transition ${
                    deliveryAddress === loc.label
                      ? 'border-amberbrand bg-champagne/40 font-semibold text-chocolate'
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
