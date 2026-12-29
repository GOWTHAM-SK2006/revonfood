import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Crosshair,
  Gift,
  Home,
  LayoutGrid,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  Star,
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
    <Link to="/" className="group flex shrink-0 items-center gap-1 sm:gap-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-105 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9">
        <svg viewBox="0 0 40 40" className="h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9" fill="none" aria-hidden="true">
          <path
            d="M11 23C7.2 22.6 4.5 19.6 4.5 16C4.5 12.2 7.5 9.2 11.2 9.1C12.7 5.8 16.1 3.5 20 3.5C23.9 3.5 27.3 5.8 28.8 9.1C32.5 9.2 35.5 12.2 35.5 16C35.5 19.6 32.8 22.6 29 23V28.5C29 30.1 27.7 31.4 26.1 31.4H13.9C12.3 31.4 11 30.1 11 28.5V23Z"
            fill="#FFFFFF"
            stroke="#38251D"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 27.2H27.5"
            stroke="#F5A623"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M15.8 14.5C15.8 16.5 15.8 18 15.8 19.5M20 12.8V19.5M24.2 14.5V19.5"
            stroke="#E9DDCC"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <div className="leading-none">
        <div className="font-sans text-[17px] font-black italic tracking-[0.01em] text-chocolate min-[400px]:text-[19px] sm:text-[22px]">
          REVON
        </div>
        <div className="mt-[2px] whitespace-nowrap text-[7.5px] font-semibold tracking-tight text-chocolate/85 min-[400px]:text-[8.5px] min-[400px]:tracking-[0.01em] sm:text-[10px]">
          Food • Delivery • Connected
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customLoc, setCustomLoc] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cartBump, setCartBump] = useState(false);

  const isHome = pathname === '/';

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
      .catch(() => { });
  };

  useEffect(() => {
    loadNotifications();
    if (!user) return;
    api.get<Address[]>('/addresses').then(setSavedAddresses).catch(() => { });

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
      .catch(() => { });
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

  const activeIndex = navItems.findIndex((item) =>
    item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
  );

  const shortLocationTitle = (() => {
    if (deliveryAddress.startsWith('GPS (')) return 'Current Location';
    const first = deliveryAddress.split(',')[0]?.trim();
    return first || 'Home';
  })();

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-chocolate">
      {/* Primary Signature Yellow Header (#FDD103) */}
      <header className="sticky top-0 z-40 rounded-b-[20px] bg-brandyellow shadow-[0_6px_20px_-10px_rgba(56,37,29,0.28)] sm:rounded-b-[24px]">
        <div className="mx-auto max-w-7xl px-2.5 pb-2.5 pt-2 min-[400px]:px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-1 sm:gap-3">
            <div className="flex min-w-0 items-center gap-1 min-[400px]:gap-1.5 sm:gap-5">
              {/* Mobile hamburger menu */}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-chocolate transition hover:bg-white/40 min-[400px]:h-8 min-[400px]:w-8 md:hidden"
              >
                <Menu className="h-[20px] w-[20px] min-[400px]:h-[22px] min-[400px]:w-[22px]" strokeWidth={2.4} />
              </button>

              <RevonLogo />

              {/* Desktop navigation */}
              <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
                {navItems.map((item) => {
                  const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${active
                          ? 'bg-chocolate text-white shadow-sm'
                          : 'text-chocolate/85 hover:bg-white/50 hover:text-chocolate'
                        }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right Header Shortcuts */}
            <div className="relative flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                onClick={() => navigate('/account?view=gold')}
                aria-label="REVON Gold"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[#E6B800]/60 bg-[#FFF3B0] px-1.5 text-[8.5px] font-extrabold uppercase tracking-wide text-chocolate shadow-[0_2px_6px_-3px_rgba(56,37,29,0.2)] transition hover:bg-white active:scale-95 min-[400px]:px-2 min-[400px]:text-[9px] sm:h-8 sm:px-2.5 sm:text-[10px]"
              >
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amberbrand/90 text-white min-[400px]:h-4 min-[400px]:w-4">
                  <Star className="h-2.5 w-2.5 fill-white text-white" />
                </span>
                <span className="hidden sm:inline">REVON </span>
                <span>Gold</span>
              </button>

              <button
                onClick={() => navigate('/account?view=rewards')}
                aria-label="Rewards and offers"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFF7CE] text-chocolate shadow-sm ring-1 ring-chocolate/5 transition hover:bg-white active:scale-95 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9"
              >
                <Gift className="h-[14px] w-[14px] text-chocolate min-[400px]:h-[15px] min-[400px]:w-[15px] sm:h-4 sm:w-4" strokeWidth={2.2} />
              </button>

              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  if (!notifOpen) loadNotifications();
                }}
                aria-label="Notifications"
                className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFF7CE] text-chocolate shadow-sm ring-1 ring-chocolate/5 transition hover:bg-white active:scale-95 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9"
              >
                <Bell className="h-[14px] w-[14px] min-[400px]:h-[15px] min-[400px]:w-[15px] sm:h-4 sm:w-4" strokeWidth={2.2} />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4D2E] px-1 text-[9px] font-extrabold text-white ring-2 ring-brandyellow">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => navigate('/account')}
                aria-label="Account"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DCEBFF] text-[#165CC9] shadow-sm ring-2 ring-white transition hover:brightness-95 active:scale-95 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9"
              >
                {user ? (
                  <span className="text-xs font-extrabold sm:text-sm">
                    {user.full_name.charAt(0).toUpperCase()}
                  </span>
                ) : (
                  <User className="h-4 w-4" strokeWidth={2.4} />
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
                  <div className="absolute right-0 top-12 z-50 w-[min(21rem,calc(100vw-2rem))] rounded-[24px] border border-revborder bg-white p-4 shadow-soft">
                    <div className="flex items-center justify-between border-b border-revborder pb-2.5">
                      <span className="font-serif text-base font-bold text-chocolate">
                        Notifications
                      </span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            onClick={markAllRead}
                            className="text-[11px] font-bold text-chocolate underline"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          onClick={() => setNotifOpen(false)}
                          className="rounded-full p-1 text-sectext hover:bg-lightyellow/50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto">
                      {!user ? (
                        <div className="py-6 text-center">
                          <p className="text-xs text-sectext">
                            Sign in to receive live order updates.
                          </p>
                          <Link
                            to="/account"
                            onClick={() => setNotifOpen(false)}
                            className="mt-3 inline-block rounded-full bg-brandyellow px-4 py-1.5 text-xs font-bold text-chocolate"
                          >
                            Sign In
                          </Link>
                        </div>
                      ) : notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-sectext">
                          You’re all caught up.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-2xl p-3 text-xs transition ${n.is_read
                                ? 'bg-canvas text-sectext'
                                : 'bg-lightyellow/75 text-chocolate'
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

          {/* Unified White Location Card inside yellow header (Homepage & desktop) */}
          <div className={`mt-2 ${isHome ? 'flex' : 'hidden md:flex'}`}>
            <div className="flex w-full items-center overflow-hidden rounded-2xl bg-white shadow-[0_4px_14px_-6px_rgba(56,37,29,0.22)]">
              <button
                onClick={() => setLocOpen(true)}
                className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left transition hover:bg-lightyellow/30 active:scale-[0.995]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center text-chocolate">
                  <MapPin className="h-5 w-5 fill-chocolate text-brandyellow" strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1 text-[13px] font-extrabold text-chocolate sm:text-sm">
                    <span className="truncate">{shortLocationTitle}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-chocolate/75" strokeWidth={2.5} />
                  </div>
                  <div className="truncate text-[10.5px] font-medium text-sectext sm:text-[11px]">
                    {deliveryAddress}
                  </div>
                </div>
              </button>
              <span aria-hidden="true" className="h-7 w-px shrink-0 bg-revborder" />
              <button
                type="button"
                onClick={detectLocation}
                aria-label="Use current GPS location"
                className="flex h-[46px] w-[46px] shrink-0 items-center justify-center text-chocolate transition hover:bg-lightyellow/45 active:scale-95"
              >
                <Crosshair className="h-[19px] w-[19px]" strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      {/* Main Content with GPU-composited page transition */}
      <main
        key={pathname}
        className="animate-page-enter mx-auto w-full max-w-7xl flex-1 px-3 pb-[calc(6.25rem+env(safe-area-inset-bottom))] pt-2.5 sm:px-6 sm:pt-4 lg:px-8 md:pb-14"
      >
        {children}
      </main>

      {/* Customer-focused Footer */}
      <footer className="hidden border-t border-revborder bg-white py-8 md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-sectext lg:px-8">
          <div className="flex items-center gap-3">
            <span className="text-sm font-extrabold tracking-wider text-chocolate">REVON</span>
            <span className="text-revborder">•</span>
            <span>Food. Delivery. Connected.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link to="/discover" className="transition hover:text-chocolate">
              Restaurants
            </Link>
            <Link to="/offers" className="transition hover:text-chocolate">
              Offers
            </Link>
            <Link to="/legal" className="transition hover:text-chocolate">
              Terms &amp; Refunds
            </Link>
            <Link to="/legal" className="transition hover:text-chocolate">
              Privacy Policy
            </Link>
            <Link to="/legal" className="transition hover:text-chocolate">
              Grievance Officer
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Cart Preview (above floating bottom nav, never overlaps) */}
      {totalCount > 0 && pathname !== '/cart' && (
        <div
          onAnimationEnd={() => setCartBump(false)}
          className={`fixed bottom-[calc(5.6rem+env(safe-area-inset-bottom))] left-3 right-3 z-40 mx-auto max-w-lg sm:left-6 sm:right-6 md:bottom-6 ${cartBump ? 'animate-cart-bump' : ''
            }`}
        >
          <div className="flex items-center gap-2.5 rounded-full border border-revborder bg-white/95 p-2 pl-3 shadow-pill backdrop-blur-xl">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brandyellow text-chocolate shadow-sm">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-xs font-bold text-chocolate sm:text-sm">
                {restaurantName || 'Your Order'}
              </div>
              <div className="tabular-nums text-[11px] font-medium text-sectext">
                {totalCount} {totalCount === 1 ? 'item' : 'items'} • ₹{subtotal.toFixed(0)}
              </div>
            </div>
            <Link
              to="/cart"
              className="shrink-0 rounded-full bg-chocolate px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brandyellow hover:text-chocolate active:scale-95"
            >
              View Cart
            </Link>
            <button
              type="button"
              onClick={clearCart}
              aria-label="Clear cart"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-revborder bg-canvas text-sectext transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Pill Mobile Bottom Navigation (white pill + #FDD103 yellow active pill) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 md:hidden">
        <nav
          aria-label="Primary mobile navigation"
          className="pointer-events-auto mx-auto max-w-[440px] rounded-full border border-revborder bg-white/95 p-1.5 shadow-pill backdrop-blur-xl"
        >
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 rounded-full bg-brandyellow shadow-[0_6px_16px_-6px_rgba(253,209,3,0.75)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${activeIndex >= 0 ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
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
                  className={`relative z-10 flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-2 text-[11px] leading-none transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chocolate/40 ${active
                      ? 'font-bold text-chocolate'
                      : 'font-medium text-sectext hover:text-chocolate'
                    }`}
                >
                  <Icon
                    className={`h-[21px] w-[21px] transition-transform duration-200 ${active ? '-translate-y-[1px] scale-105' : ''
                      }`}
                    strokeWidth={active ? 2.4 : 1.75}
                  />
                  <span className="tracking-[0.01em]">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-chocolate/45 backdrop-blur-sm md:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[82vw] flex-col bg-canvas p-5 shadow-soft"
          >
            <div className="flex items-center justify-between border-b border-revborder pb-4">
              <div className="font-sans text-xl font-extrabold italic text-chocolate">REVON</div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="rounded-full p-1.5 text-sectext hover:bg-lightyellow/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-1.5">
              {[
                { label: 'Home', to: '/' },
                { label: 'Discover Restaurants', to: '/discover' },
                { label: 'My Orders', to: '/orders' },
                { label: 'Offers & Coupons', to: '/offers' },
                { label: 'REVON Gold', to: '/account?view=gold' },
                { label: 'REVON Rewards', to: '/account?view=rewards' },
                { label: 'Saved Addresses', to: '/account?view=addresses' },
                { label: 'Help & Support', to: '/account?view=support' },
                { label: 'Terms & Privacy', to: '/legal' },
              ].map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  onClick={() => setDrawerOpen(false)}
                  className="block rounded-2xl px-4 py-2.5 text-sm font-semibold text-chocolate transition hover:bg-lightyellow/70"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Location Selector Modal */}
      {locOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/45 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setLocOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] border border-revborder bg-white p-6 shadow-soft"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">
                Select Delivery Location
              </h3>
              <button
                onClick={() => setLocOpen(false)}
                className="rounded-full p-1.5 text-sectext transition hover:bg-lightyellow/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <button
              onClick={detectLocation}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brandyellow py-2.5 text-xs font-bold text-chocolate shadow-sm transition hover:brightness-95"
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
                className="shrink-0 rounded-2xl bg-chocolate px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brandyellow hover:text-chocolate"
              >
                Save
              </button>
            </div>
            {savedAddresses.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sectext">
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
                    className="flex w-full items-center gap-2.5 rounded-2xl border border-revborder bg-canvas px-3.5 py-2.5 text-left text-xs transition hover:border-brandyellow"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-brandyellow" />
                    <div className="truncate">
                      <span className="font-bold text-chocolate">{addr.label}: </span>
                      <span className="text-sectext">{addr.line1}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sectext">
                Popular Areas
              </p>
              {SAVED_LOCATIONS.map((loc) => (
                <button
                  key={loc.label}
                  onClick={() => {
                    setDeliveryAddress(loc.label, { lat: loc.lat, lng: loc.lng });
                    setLocOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition ${deliveryAddress === loc.label
                      ? 'border-brandyellow bg-lightyellow/75 font-bold text-chocolate'
                      : 'border-revborder bg-canvas text-sectext hover:border-brandyellow'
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
