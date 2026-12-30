import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Check,
  ChevronDown,
  Crosshair,
  Gift,
  Home,
  LayoutGrid,
  Loader2,
  MapPin,
  Menu,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Star,
  TicketPercent,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { api, openReconnectingSocket } from '../lib/api';
import {
  formatSavedAddress,
  LocationSearchResult,
  reverseGeocode,
  sanitizeDisplayAddress,
  searchLocations,
} from '../lib/location';
import { Address, NotificationItem } from '../types';
import { isPortalPath } from './portal/PortalUI';
import { ScrollProgressBar } from './Motion';

const POPULAR_AREAS = [
  {
    label: 'Tambaram',
    address: 'Tambaram, Chennai, Tamil Nadu – 600045',
    lat: 12.9249,
    lng: 80.1275,
  },
  {
    label: 'Varadharajapuram',
    address: 'Varadharajapuram, Chennai, Tamil Nadu – 600048',
    lat: 12.9185,
    lng: 80.1949,
  },
  {
    label: 'Velachery',
    address: 'Velachery, Chennai, Tamil Nadu – 600042',
    lat: 12.9815,
    lng: 80.218,
  },
  {
    label: 'Chromepet',
    address: 'Chromepet, Chennai, Tamil Nadu – 600044',
    lat: 12.9516,
    lng: 80.1462,
  },
  {
    label: 'Adyar',
    address: 'Adyar, Chennai, Tamil Nadu – 600020',
    lat: 13.0012,
    lng: 80.2565,
  },
  {
    label: 'Guindy',
    address: 'Guindy, Chennai, Tamil Nadu – 600032',
    lat: 13.0067,
    lng: 80.2206,
  },
];

export function RevonLogo() {
  return (
    <Link to="/" className="group flex shrink-0 items-center gap-1.5 sm:gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-105 min-[400px]:h-9 min-[400px]:w-9 sm:h-10 sm:w-10">
        <svg viewBox="0 0 40 40" className="h-full w-full" fill="none" aria-hidden="true">
          <path
            d="M11 23C7.2 22.6 4.5 19.6 4.5 16C4.5 12.2 7.5 9.2 11.2 9.1C12.7 5.8 16.1 3.5 20 3.5C23.9 3.5 27.3 5.8 28.8 9.1C32.5 9.2 35.5 12.2 35.5 16C35.5 19.6 32.8 22.6 29 23V28.5C29 30.1 27.7 31.4 26.1 31.4H13.9C12.3 31.4 11 30.1 11 28.5V23Z"
            fill="#FFFFFF"
            stroke="#38251D"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M12.5 27.2H27.5" stroke="#F5A623" strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M15.8 14.5C15.8 16.5 15.8 18 15.8 19.5M20 12.8V19.5M24.2 14.5V19.5"
            stroke="#E9DDCC"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <div className="leading-none">
        <div className="font-sans text-[19px] font-black italic tracking-[0.01em] text-chocolate min-[400px]:text-[21px] sm:text-[24px]">
          REVON
        </div>
        <div className="mt-[2px] whitespace-nowrap text-[8px] font-semibold tracking-tight text-chocolate/90 min-[400px]:text-[9px] sm:text-[10.5px]">
          Food • Delivery • Connected
        </div>
      </div>
    </Link>
  );
}

interface QuickAddrForm {
  id: string | null;
  label: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  is_default: boolean;
  lat: number | null;
  lng: number | null;
}

const EMPTY_ADDR_FORM: QuickAddrForm = {
  id: null,
  label: 'Home',
  line1: '',
  area: '',
  city: 'Chennai',
  pincode: '',
  is_default: true,
  lat: null,
  lng: null,
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    deliveryLabel,
    deliveryAddress,
    deliveryAddressId,
    setDeliveryAddress,
    totalCount,
    subtotal,
    restaurantName,
    clearCart,
  } = useCart();

  const [locOpen, setLocOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);

  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrForm, setAddrForm] = useState<QuickAddrForm>(EMPTY_ADDR_FORM);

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

  const loadAddresses = () => {
    if (!user) {
      setSavedAddresses([]);
      return;
    }
    api.get<Address[]>('/addresses').then(setSavedAddresses).catch(() => {});
  };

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
    loadAddresses();
    if (!user) return;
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
  }, [user?.id]);

  // Refresh saved addresses whenever the location modal opens
  useEffect(() => {
    if (locOpen && user) loadAddresses();
  }, [locOpen]);

  // Debounced live address search (human-readable results only)
  useEffect(() => {
    const q = searchTerm.trim();
    if (!locOpen || q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchLocations(q)
        .then((rows) => {
          if (!cancelled) setSearchResults(rows);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchTerm, locOpen]);

  const markAllRead = () => {
    api
      .post('/notifications/mark-read', {})
      .then(() => {
        setUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      })
      .catch(() => {});
  };

  const detectLocation = (fillForm = false) => {
    if (!navigator.geolocation) {
      showToast('Location detection is not supported here. Search your address manually.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const geo = await reverseGeocode(lat, lng);
          if (fillForm) {
            setAddrForm((p) => ({
              ...p,
              line1: geo.line1 || p.line1,
              area: geo.area || p.area,
              city: geo.city || p.city,
              pincode: /^\d{6}$/.test(geo.pincode) ? geo.pincode : p.pincode,
              lat,
              lng,
            }));
            showToast(`Detected ${geo.area || geo.city || 'your area'}`, 'success');
          } else {
            setDeliveryAddress(geo.formatted_address, { lat, lng }, 'Current Location', null);
            setLocOpen(false);
            showToast(`Delivery set to ${geo.title || geo.city || 'your area'}`, 'success');
          }
        } catch {
          showToast('Could not find street address. Please search your area manually.', 'error');
          setLocOpen(true);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        showToast('Location permission denied. Search or choose a saved address.', 'error');
        setLocOpen(true);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const selectSavedAddress = async (addr: Address) => {
    const formatted = formatSavedAddress(addr);
    const coords = addr.lat != null && addr.lng != null ? { lat: addr.lat, lng: addr.lng } : null;
    setDeliveryAddress(formatted, coords, addr.label, addr.id);
    if (user && !addr.is_default) {
      api.patch(`/addresses/${addr.id}`, { is_default: true }).catch(() => {});
      setSavedAddresses((prev) => prev.map((a) => ({ ...a, is_default: a.id === addr.id })));
    }
    setLocOpen(false);
    showToast(`Delivering to ${addr.label}`, 'success');
  };

  const saveQuickAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addrForm.line1.trim().length < 4 || addrForm.area.trim().length < 2) {
      showToast('Please enter house/street and area', 'error');
      return;
    }
    if (!/^\d{6}$/.test(addrForm.pincode.trim())) {
      showToast('Please enter a valid 6-digit pincode', 'error');
      return;
    }
    const formatted = formatSavedAddress({
      line1: addrForm.line1.trim(),
      area: addrForm.area.trim(),
      city: addrForm.city.trim(),
      pincode: addrForm.pincode.trim(),
    });
    if (!user) {
      setDeliveryAddress(
        formatted,
        addrForm.lat != null && addrForm.lng != null
          ? { lat: addrForm.lat, lng: addrForm.lng }
          : null,
        addrForm.label,
        null
      );
      setShowAddrForm(false);
      setLocOpen(false);
      showToast(`Delivery set to ${addrForm.label}. Sign in to save across devices.`, 'info');
      return;
    }
    setSavingAddr(true);
    try {
      const payload = {
        label: addrForm.label,
        line1: addrForm.line1.trim(),
        area: addrForm.area.trim(),
        city: addrForm.city.trim() || 'Chennai',
        state: 'Tamil Nadu',
        pincode: addrForm.pincode.trim(),
        is_default: addrForm.is_default,
        lat: addrForm.lat,
        lng: addrForm.lng,
      };
      const saved = addrForm.id
        ? await api.patch<Address>(`/addresses/${addrForm.id}`, payload)
        : await api.post<Address>('/addresses', payload);
      const list = await api.get<Address[]>('/addresses');
      setSavedAddresses(list);
      setDeliveryAddress(
        formatSavedAddress(saved),
        saved.lat != null && saved.lng != null ? { lat: saved.lat, lng: saved.lng } : null,
        saved.label,
        saved.id
      );
      setAddrForm(EMPTY_ADDR_FORM);
      setShowAddrForm(false);
      setLocOpen(false);
      showToast(addrForm.id ? 'Address updated' : 'Address saved & selected', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save address', 'error');
    } finally {
      setSavingAddr(false);
    }
  };

  const deleteSavedAddress = async (addr: Address) => {
    try {
      await api.del(`/addresses/${addr.id}`);
      const remaining = savedAddresses.filter((x) => x.id !== addr.id);
      setSavedAddresses(remaining);
      if (deliveryAddressId === addr.id) {
        const next = remaining.find((x) => x.is_default) || remaining[0];
        if (next) {
          setDeliveryAddress(
            formatSavedAddress(next),
            next.lat != null && next.lng != null ? { lat: next.lat, lng: next.lng } : null,
            next.label,
            next.id
          );
        } else {
          setDeliveryAddress(POPULAR_AREAS[0].address, {
            lat: POPULAR_AREAS[0].lat,
            lng: POPULAR_AREAS[0].lng,
          }, POPULAR_AREAS[0].label, null);
        }
      }
      showToast('Address deleted', 'info');
    } catch {
      showToast('Could not delete address', 'error');
    }
  };

  // Exactly 4 mobile bottom tabs per design spec (Search is directly on Homepage)
  const mobileNavItems = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Orders', to: '/orders', icon: LayoutGrid },
    { label: 'Offers', to: '/offers', icon: TicketPercent },
    { label: 'Account', to: '/account', icon: User },
  ];

  const desktopNavItems = [
    { label: 'Home', to: '/' },
    { label: 'Restaurants', to: '/discover' },
    { label: 'Orders', to: '/orders' },
    { label: 'Offers', to: '/offers' },
    { label: 'Account', to: '/account' },
  ];

  const activeMobileIdx = mobileNavItems.findIndex((item) =>
    item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
  );

  const displayedLabel = deliveryLabel || 'Home';
  const displayedAddress = sanitizeDisplayAddress(deliveryAddress);

  if (isPortalPath(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-chocolate">
      {/* Primary Signature Yellow Header (#FDD103) */}
      <header className="sticky top-0 z-40 rounded-b-[22px] bg-brandyellow shadow-[0_6px_22px_-10px_rgba(56,37,29,0.28)] sm:rounded-b-[26px]">
        <div className="mx-auto max-w-7xl px-3 pb-3 pt-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-5">
              {/* Mobile hamburger menu */}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-chocolate transition hover:bg-white/40 md:hidden"
              >
                <Menu className="h-[22px] w-[22px]" strokeWidth={2.5} />
              </button>

              <RevonLogo />

              {/* Desktop navigation */}
              <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
                {desktopNavItems.map((item) => {
                  const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
                        active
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
            <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => navigate('/account?view=gold')}
                aria-label="REVON Gold"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#E5B800]/70 bg-gradient-to-b from-[#FFF5BE] to-[#FFE26A] px-2 text-[9.5px] font-black uppercase tracking-wide text-chocolate shadow-[0_3px_8px_-4px_rgba(56,37,29,0.28)] transition hover:brightness-105 active:scale-95 sm:h-9 sm:px-3 sm:text-[10.5px]"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amberbrand text-white">
                  <Star className="h-2.5 w-2.5 fill-white text-white" />
                </span>
                <span className="hidden sm:inline">REVON </span>
                <span>Gold</span>
              </button>

              <button
                onClick={() => navigate('/account?view=rewards')}
                aria-label="Rewards and offers"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-chocolate shadow-sm transition hover:bg-lightyellow active:scale-95 sm:h-9 sm:w-9"
              >
                <Gift className="h-4 w-4 text-chocolate" strokeWidth={2.2} />
              </button>

              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  if (!notifOpen) loadNotifications();
                }}
                aria-label="Notifications"
                className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-chocolate shadow-sm transition hover:bg-lightyellow active:scale-95 sm:h-9 sm:w-9"
              >
                <Bell className="h-4 w-4" strokeWidth={2.2} />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4D2E] px-1 text-[9px] font-extrabold text-white ring-2 ring-brandyellow">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => navigate('/account')}
                aria-label="Account"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1FF] text-[#165CC9] shadow-sm ring-2 ring-white transition hover:brightness-95 active:scale-95 sm:h-9 sm:w-9"
              >
                {user ? (
                  <span className="text-xs font-extrabold sm:text-sm">
                    {user.full_name.charAt(0).toUpperCase()}
                  </span>
                ) : (
                  <User className="h-4 w-4 text-chocolate" strokeWidth={2.4} />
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
                            className={`rounded-2xl p-3 text-xs transition ${
                              n.is_read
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

          {/* Unified Large White Rounded Location Card (human-readable address only) */}
          <div className={`mt-2.5 ${isHome ? 'flex' : 'hidden md:flex'}`}>
            <div className="flex w-full items-center overflow-hidden rounded-[18px] bg-white shadow-[0_6px_18px_-8px_rgba(56,37,29,0.24)]">
              <button
                onClick={() => setLocOpen(true)}
                className="flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-lightyellow/25 active:scale-[0.995]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lightyellow/70 text-chocolate">
                  <MapPin className="h-[19px] w-[19px] fill-chocolate text-brandyellow" strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1 text-[14px] font-black text-chocolate sm:text-[15px]">
                    <span className="truncate">{displayedLabel}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-chocolate" strokeWidth={2.6} />
                  </div>
                  <div className="mt-[1px] truncate text-[11.5px] font-medium text-sectext sm:text-xs">
                    {displayedAddress}
                  </div>
                </div>
              </button>
              <span aria-hidden="true" className="h-8 w-px shrink-0 bg-revborder" />
              <button
                type="button"
                disabled={locating}
                onClick={() => detectLocation(false)}
                aria-label="Detect current delivery location"
                className="flex h-[54px] w-[52px] shrink-0 items-center justify-center text-chocolate transition hover:bg-lightyellow/45 active:scale-95 disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-5 w-5 animate-spin text-amberbrand" />
                ) : (
                  <Crosshair className="h-[22px] w-[22px]" strokeWidth={2.2} />
                )}
              </button>
            </div>
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      {/* Main Content */}
      <main
        key={pathname}
        className="animate-page-enter mx-auto w-full max-w-7xl flex-1 px-3.5 pb-[calc(6.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pt-4 lg:px-8 md:pb-14"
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
          className={`fixed bottom-[calc(5.85rem+env(safe-area-inset-bottom))] left-3 right-3 z-40 mx-auto max-w-lg sm:left-6 sm:right-6 md:bottom-6 ${
            cartBump ? 'animate-cart-bump' : ''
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

      {/* Floating Pill Mobile Bottom Navigation (4 crisp tabs: Home, Orders, Offers, Account) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-6 md:hidden">
        <nav
          aria-label="Primary mobile navigation"
          className="pointer-events-auto mx-auto max-w-[440px] rounded-full border border-revborder bg-white/95 p-1.5 shadow-pill backdrop-blur-xl"
        >
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 rounded-full bg-brandyellow shadow-[0_6px_16px_-6px_rgba(253,209,3,0.75)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                activeMobileIdx >= 0 ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
              }`}
              style={{
                width: `${100 / mobileNavItems.length}%`,
                transform: `translateX(${Math.max(0, activeMobileIdx) * 100}%)`,
              }}
            />

            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 flex min-h-[54px] flex-1 flex-col items-center justify-center gap-1 rounded-full px-2 py-2 text-[11.5px] leading-none transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chocolate/40 ${
                    active ? 'font-extrabold text-chocolate' : 'font-semibold text-sectext hover:text-chocolate'
                  }`}
                >
                  <Icon
                    className={`h-[22px] w-[22px] transition-transform duration-200 ${
                      active ? '-translate-y-[1px] scale-105' : ''
                    }`}
                    strokeWidth={active ? 2.5 : 1.9}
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
              <div className="font-sans text-xl font-black italic text-chocolate">REVON</div>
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
                { label: 'Browse All Restaurants', to: '/discover' },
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

      {/* Full-Featured Location & Saved Address Selector Modal */}
      {locOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => {
            setLocOpen(false);
            setShowAddrForm(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[30px] border border-revborder bg-white shadow-soft sm:rounded-[30px]"
          >
            <div className="flex items-center justify-between border-b border-revborder px-5 py-4">
              <div>
                <h3 className="text-lg font-black text-chocolate">
                  {showAddrForm
                    ? addrForm.id
                      ? 'Edit Address'
                      : 'Add New Address'
                    : 'Choose Delivery Location'}
                </h3>
                {!showAddrForm && (
                  <p className="truncate text-[11px] font-medium text-sectext">
                    {displayedLabel}: {displayedAddress}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  if (showAddrForm) {
                    setShowAddrForm(false);
                  } else {
                    setLocOpen(false);
                  }
                }}
                className="rounded-full p-1.5 text-sectext transition hover:bg-lightyellow/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {!showAddrForm ? (
                <>
                  {/* Detect Current Location (reverse geocodes to human-readable street/area) */}
                  <button
                    type="button"
                    disabled={locating}
                    onClick={() => detectLocation(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brandyellow py-3 text-xs font-extrabold text-chocolate shadow-sm transition hover:brightness-95 active:scale-[0.99] disabled:opacity-70"
                  >
                    {locating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Crosshair className="h-4 w-4" strokeWidth={2.5} />
                    )}
                    {locating ? 'Finding your address…' : 'Use Current Location'}
                  </button>

                  {/* Search Address Autocomplete */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C99600]" />
                    <input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search area, street, landmark, or pincode..."
                      className="revon-input py-2.5 pl-10 pr-8"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-sectext"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Live Search Results */}
                  {searchTerm.trim().length >= 2 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sectext">
                        {searching ? 'Searching addresses…' : 'Matching Locations'}
                      </p>
                      {!searching && searchResults.length === 0 ? (
                        <p className="rounded-2xl bg-canvas px-4 py-3 text-xs text-sectext">
                          No matching areas found. Try entering a neighbourhood or pincode.
                        </p>
                      ) : (
                        searchResults.map((res, idx) => (
                          <button
                            key={`${res.formatted_address}-${idx}`}
                            type="button"
                            onClick={() => {
                              setDeliveryAddress(
                                res.formatted_address,
                                res.lat != null && res.lng != null
                                  ? { lat: res.lat, lng: res.lng }
                                  : null,
                                res.title || res.area || 'Selected Area',
                                null
                              );
                              setSearchTerm('');
                              setLocOpen(false);
                              showToast(`Delivery set to ${res.title || res.area}`, 'success');
                            }}
                            className="flex w-full items-start gap-2.5 rounded-2xl border border-revborder bg-canvas px-3.5 py-2.5 text-left transition hover:border-brandyellow"
                          >
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C99600]" />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-chocolate">
                                {res.title}
                              </div>
                              <div className="text-[11px] leading-snug text-sectext">
                                {res.subtitle}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {/* Saved Addresses (Home / Work / Other) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sectext">
                        Saved Addresses
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAddrForm(EMPTY_ADDR_FORM);
                          setShowAddrForm(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-[#B88600] hover:text-chocolate"
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={2.5} /> Add New
                      </button>
                    </div>

                    {savedAddresses.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-revborder bg-canvas px-4 py-3 text-xs text-sectext">
                        {user
                          ? 'No saved addresses yet. Add Home, Work, or Other for one-tap checkout.'
                          : 'Sign in to save multiple delivery addresses across sessions.'}
                      </div>
                    ) : (
                      savedAddresses.map((addr) => {
                        const formatted = formatSavedAddress(addr);
                        const isSelected = deliveryAddressId === addr.id;
                        const LabelIcon =
                          addr.label === 'Work'
                            ? Briefcase
                            : addr.label === 'Home'
                            ? Home
                            : MapPin;
                        return (
                          <div
                            key={addr.id}
                            className={`rounded-2xl border p-3 transition ${
                              isSelected
                                ? 'border-brandyellow bg-lightyellow/45'
                                : 'border-revborder bg-canvas'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => selectSavedAddress(addr)}
                              className="flex w-full items-start gap-2.5 text-left"
                            >
                              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white text-chocolate shadow-sm">
                                <LabelIcon className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-extrabold text-chocolate">
                                    {addr.label}
                                  </span>
                                  {addr.is_default && (
                                    <span className="rounded-full bg-brandyellow px-2 py-[1px] text-[9px] font-black uppercase text-chocolate">
                                      Default
                                    </span>
                                  )}
                                  {isSelected && (
                                    <Check className="ml-auto h-4 w-4 text-successgreen" strokeWidth={2.8} />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-snug text-sectext">
                                  {formatted}
                                </p>
                              </div>
                            </button>
                            <div className="mt-2 flex items-center gap-3 pl-9 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() => {
                                  setAddrForm({
                                    id: addr.id,
                                    label: addr.label,
                                    line1: addr.line1,
                                    area: addr.area,
                                    city: addr.city,
                                    pincode: addr.pincode,
                                    is_default: addr.is_default,
                                    lat: addr.lat ?? null,
                                    lng: addr.lng ?? null,
                                  });
                                  setShowAddrForm(true);
                                }}
                                className="inline-flex items-center gap-1 text-chocolate hover:text-[#B88600]"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSavedAddress(addr)}
                                className="inline-flex items-center gap-1 text-red-700 hover:underline"
                              >
                                <Trash2 className="h-3 w-3" /> Delete
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Popular Service Areas */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sectext">
                      Popular Areas
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {POPULAR_AREAS.map((loc) => {
                        const active = displayedAddress === loc.address;
                        return (
                          <button
                            key={loc.label}
                            type="button"
                            onClick={() => {
                              setDeliveryAddress(
                                loc.address,
                                { lat: loc.lat, lng: loc.lng },
                                loc.label,
                                null
                              );
                              setLocOpen(false);
                              showToast(`Delivery area set to ${loc.label}`, 'success');
                            }}
                            className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-left text-xs transition ${
                              active
                                ? 'border-brandyellow bg-lightyellow/75 font-extrabold text-chocolate'
                                : 'border-revborder bg-canvas font-semibold text-sectext hover:border-brandyellow'
                            }`}
                          >
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C99600]" />
                            <span className="truncate">{loc.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <form onSubmit={saveQuickAddress} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {['Home', 'Work', 'Other'].map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setAddrForm((p) => ({ ...p, label: lbl }))}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                          addrForm.label === lbl
                            ? 'border-brandyellow bg-brandyellow text-chocolate'
                            : 'border-revborder bg-canvas text-sectext'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={locating}
                      onClick={() => detectLocation(true)}
                      className="ml-auto inline-flex items-center gap-1 rounded-full border border-brandyellow bg-lightyellow/70 px-3 py-1.5 text-[11px] font-bold text-chocolate"
                    >
                      {locating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Crosshair className="h-3.5 w-3.5" />
                      )}
                      Auto-fill
                    </button>
                  </div>

                  <input
                    required
                    value={addrForm.line1}
                    onChange={(e) => setAddrForm((p) => ({ ...p, line1: e.target.value }))}
                    placeholder="Flat / House No., Building, Street *"
                    className="revon-input py-2.5"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      required
                      value={addrForm.area}
                      onChange={(e) => setAddrForm((p) => ({ ...p, area: e.target.value }))}
                      placeholder="Area / Locality *"
                      className="revon-input py-2.5"
                    />
                    <input
                      required
                      value={addrForm.city}
                      onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                      placeholder="City *"
                      className="revon-input py-2.5"
                    />
                  </div>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={addrForm.pincode}
                    onChange={(e) =>
                      setAddrForm((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '') }))
                    }
                    placeholder="6-digit Pincode *"
                    className="revon-input py-2.5"
                  />

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-chocolate">
                    <input
                      type="checkbox"
                      checked={addrForm.is_default}
                      onChange={(e) =>
                        setAddrForm((p) => ({ ...p, is_default: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#FDD103]"
                    />
                    Set as default delivery address
                  </label>

                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddrForm(false)}
                      className="revon-btn-outline flex-1 py-2.5 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingAddr}
                      className="revon-btn-primary flex-1 py-2.5 text-xs"
                    >
                      {savingAddr ? 'Saving…' : 'Save & Use'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
