import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgePercent,
  Bike,
  Clock,
  Crown,
  Gift,
  Heart,
  LayoutGrid,
  Mic,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  TicketPercent,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { Banner, Category, Coupon, MenuItem, Order, Restaurant } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Reveal } from '../components/Motion';
import {
  EmptyState,
  ErrorBanner,
  RestaurantSkeletonGrid,
  VegBadge,
  optimizeImageUrl,
  responsiveImgProps,
} from '../components/ui';

interface HomeData {
  hero_banners: Banner[];
  promo_banner: Banner | null;
  categories: Category[];
  top_restaurants: Restaurant[];
  popular_items: MenuItem[];
}

type QuickChip =
  | 'near_fast'
  | 'top_rated'
  | 'under_200'
  | 'offers'
  | 'free_delivery'
  | 'pure_veg';

const SEARCH_SUGGESTIONS = [
  'Search "Biryani, Pizza, Burgers..."',
  'Search "Biryani"',
  'Search "Pizza"',
  'Search "Burgers"',
  'Search "Chicken"',
];

const CATEGORY_PHOTOS: Record<string, string> = {
  pizza: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=320&q=80',
  burgers: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=320&q=80',
  biryani: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=320&q=80',
  'south-indian': 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=320&q=80',
  'north-indian': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=320&q=80',
  chinese: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=320&q=80',
  chicken: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=320&q=80',
  desserts: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=320&q=80',
  beverages: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=320&q=80',
  healthy: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=320&q=80',
  snacks: 'https://images.unsplash.com/photo-1599490659213-e2b9527bd087?auto=format&fit=crop&w=320&q=80',
};

interface SpeechRecognitionInstance {
  lang: string;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function SectionTitleRow({
  title,
  subtitle,
  actionTo,
  actionLabel = 'View All',
  accent = true,
}: {
  title: string;
  subtitle?: string;
  actionTo?: string;
  actionLabel?: string;
  accent?: boolean;
}) {
  return (
    <div className="mb-3.5 flex items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-extrabold tracking-[-0.015em] text-chocolate sm:text-xl">
            {title}
          </h2>
          {accent && (
            <span aria-hidden="true" className="inline-flex flex-col gap-0.5">
              <span className="h-[3px] w-3 -rotate-[25deg] rounded-full bg-brandyellow" />
              <span className="h-[3px] w-2 rotate-[12deg] rounded-full bg-brandyellow" />
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-sectext">{subtitle}</p>}
      </div>
      {actionTo && (
        <Link
          to={actionTo}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-amberbrand transition hover:text-chocolate sm:text-sm"
        >
          {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function ReferenceRestaurantCard({
  restaurant,
  isFav,
  onFav,
  compact = false,
}: {
  restaurant: Restaurant;
  isFav: boolean;
  onFav: (id: string) => void;
  compact?: boolean;
}) {
  const isFree =
    restaurant.delivery_fee === 0 || (restaurant.offer_text || '').toUpperCase().includes('FREE');
  const imgProps = responsiveImgProps(
    restaurant.cover_image,
    [420, 720, 1080],
    '(max-width: 640px) 68vw, (max-width: 1024px) 34vw, 25vw'
  );

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-[22px] border border-revborder bg-white shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-soft ${
        compact ? 'w-[220px] shrink-0 sm:w-auto' : 'h-full'
      }`}
    >
      <Link to={`/restaurant/${restaurant.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-lightyellow/35">
          <img
            {...imgProps}
            alt={restaurant.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
          />
          {restaurant.offer_text && restaurant.is_open && (
            <span className="absolute left-2.5 top-2.5 max-w-[72%] truncate rounded-md bg-brandyellow px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-tight text-chocolate shadow-sm">
              {restaurant.offer_text}
            </span>
          )}
          {!restaurant.is_open && (
            <div className="absolute inset-0 flex items-center justify-center bg-chocolate/50 backdrop-blur-[1px]">
              <span className="rounded-full bg-white px-3 py-1 text-[10px] font-bold uppercase text-chocolate">
                Closed
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-3">
          {/* Rating + Review Count + ETA Row */}
          <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-sectext">
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-successgreen px-1.5 py-0.5 text-[10px] font-bold text-white">
              <Star className="h-2.5 w-2.5 fill-white text-white" />
              {restaurant.rating.toFixed(1)}
            </span>
            <span className="text-[10px] text-sectext/80">
              ({formatCount(restaurant.review_count)})
            </span>
            <span className="text-revborder">|</span>
            <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-[10px] font-medium">
              <Clock className="h-3 w-3 shrink-0 text-sectext/70" />
              {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5">
            <h3 className="truncate text-sm font-extrabold text-chocolate">{restaurant.name}</h3>
            {restaurant.is_veg_only && <VegBadge isVeg size="sm" />}
          </div>
          <p className="truncate text-[11px] text-sectext">{restaurant.cuisines}</p>

          <div className="mt-auto flex items-center gap-1.5 pt-2.5 text-[11px] font-bold">
            <Bike className="h-3.5 w-3.5 shrink-0 text-amberbrand" />
            {isFree ? (
              <span className="text-successgreen">Free Delivery</span>
            ) : (
              <span className="tabular-nums text-chocolate">₹{restaurant.delivery_fee} Delivery</span>
            )}
          </div>
        </div>
      </Link>

      <button
        onClick={() => onFav(restaurant.id)}
        aria-label={isFav ? 'Remove favourite' : 'Save favourite'}
        className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-chocolate/45 text-white backdrop-blur-sm transition hover:bg-chocolate/70 active:scale-90"
      >
        <Heart className={`h-4 w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
      </button>
    </div>
  );
}

function DishHorizontalCard({
  item,
  isFav,
  onToggleFav,
  onAdd,
}: {
  item: MenuItem;
  isFav: boolean;
  onToggleFav: () => void;
  onAdd: (item: MenuItem) => void;
}) {
  const price = item.discount_price ?? item.price;
  const imgProps = responsiveImgProps(item.image_url, [320, 560, 840], '180px');
  return (
    <div className="group flex w-[162px] shrink-0 flex-col overflow-hidden rounded-[20px] border border-revborder bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-soft sm:w-[190px]">
      <div className="relative aspect-square w-full overflow-hidden bg-lightyellow/30">
        <img
          {...imgProps}
          alt={item.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute left-2 top-2">
          <VegBadge isVeg={item.is_veg} size="sm" />
        </span>
        <button
          onClick={onToggleFav}
          aria-label="Favourite dish"
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-chocolate/45 text-white backdrop-blur-sm active:scale-90"
        >
          <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-brandyellow text-brandyellow' : ''}`} />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-2.5">
        <h3 className="line-clamp-1 text-xs font-bold text-chocolate sm:text-sm">{item.name}</h3>
        <p className="truncate text-[11px] text-sectext">{item.restaurant_name}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <div>
            <div className="text-xs font-extrabold tabular-nums text-chocolate sm:text-sm">
              ₹{price.toFixed(0)}
            </div>
            <div className="inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums text-sectext">
              <Star className="h-2.5 w-2.5 fill-brandyellow text-brandyellow" />
              {item.rating.toFixed(1)}
            </div>
          </div>
          <button
            onClick={() => onAdd(item)}
            className="inline-flex items-center gap-0.5 rounded-full bg-brandyellow px-2.5 py-1 text-[11px] font-bold text-chocolate shadow-sm transition hover:bg-chocolate hover:text-white active:scale-95"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { favourites, toggleFavourite, addItem, forceReplaceAndAdd, deliveryCoords } = useCart();
  const { showToast } = useToast();

  const [data, setData] = useState<HomeData | null>(null);
  const [allRestaurants, setAllRestaurants] = useState<Restaurant[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [savedDishes, setSavedDishes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [vegMode, setVegMode] = useState(false);
  const [activeCat, setActiveCat] = useState('all');
  const [activeChips, setActiveChips] = useState<QuickChip[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [conflictItem, setConflictItem] = useState<MenuItem | null>(null);
  const touchStartX = useRef<number | null>(null);

  const hasSpeechApi =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  const loadAll = () => {
    setLoading(true);
    setError('');
    const sp = new URLSearchParams({ page_size: '50' });
    if (deliveryCoords) {
      sp.set('lat', String(deliveryCoords.lat));
      sp.set('lng', String(deliveryCoords.lng));
    }
    Promise.all([
      api.get<HomeData>('/home').then(setData),
      api.get<Restaurant[]>(`/restaurants?${sp.toString()}`).then(setAllRestaurants),
      api.get<Coupon[]>('/coupons').then(setCoupons).catch(() => {}),
    ])
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load homepage'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, [deliveryCoords]);

  useEffect(() => {
    if (!user) {
      setRecentOrders([]);
      return;
    }
    if (user.dietary_preference && ['VEG', 'VEGAN', 'JAIN'].includes(user.dietary_preference)) {
      setVegMode(true);
    }
    api
      .get<Order[]>('/orders')
      .then((orders) => setRecentOrders(orders.slice(0, 4)))
      .catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    const id = window.setInterval(
      () => setPlaceholderIdx((p) => (p + 1) % SEARCH_SUGGESTIONS.length),
      3200
    );
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const count = data?.hero_banners?.length || 0;
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => setActiveSlide((p) => (p + 1) % count), 5500);
    return () => window.clearInterval(id);
  }, [data?.hero_banners?.length, paused]);

  const toggleVegMode = async () => {
    const next = !vegMode;
    setVegMode(next);
    if (user) {
      try {
        await api.patch('/auth/me', { dietary_preference: next ? 'VEG' : null });
        await refreshUser();
      } catch {
        // Keep local toggle state
      }
    }
    showToast(next ? 'Pure Veg mode ON' : 'Showing Veg & Non-Veg', 'info');
  };

  const startVoiceSearch = () => {
    const ctor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;
    if (!ctor) return;
    const rec = new ctor();
    rec.lang = 'en-IN';
    setListening(true);
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text) {
        setSearchQuery(text);
        navigate(`/discover?q=${encodeURIComponent(text.trim())}`);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const toggleChip = (chip: QuickChip) => {
    setActiveChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : '/discover');
  };

  const handleAdd = (item: MenuItem) => {
    if (item.variants?.length || item.addons?.length) {
      const target = allRestaurants.find((r) => r.id === item.restaurant_id);
      if (target) {
        navigate(`/restaurant/${target.slug}`);
        return;
      }
    }
    if (!addItem(item, item.restaurant_name)) setConflictItem(item);
    else showToast(`${item.name} added to cart`, 'success');
  };

  const effectiveVeg = vegMode || activeChips.includes('pure_veg');

  const filteredRestaurants = useMemo(() => {
    let list = [...allRestaurants];
    if (effectiveVeg) list = list.filter((r) => r.is_veg_only);
    if (activeCat !== 'all') {
      const needle = activeCat.replace('-', ' ').toLowerCase();
      list = list.filter((r) => r.cuisines.toLowerCase().includes(needle));
    }
    if (activeChips.includes('offers')) list = list.filter((r) => Boolean(r.offer_text));
    if (activeChips.includes('free_delivery')) {
      list = list.filter(
        (r) => r.delivery_fee === 0 || (r.offer_text || '').toUpperCase().includes('FREE')
      );
    }
    if (activeChips.includes('under_200')) {
      list = list.filter((r) => r.cost_for_two <= 450 || r.delivery_fee <= 25);
    }
    if (activeChips.includes('near_fast')) {
      list.sort((a, b) => a.delivery_time_min - b.delivery_time_min);
    } else if (activeChips.includes('top_rated')) {
      list.sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [allRestaurants, effectiveVeg, activeCat, activeChips]);

  const popularDishes = useMemo(
    () => (data?.popular_items || []).filter((i) => !effectiveVeg || i.is_veg),
    [data?.popular_items, effectiveVeg]
  );

  // Deduplicate restaurant lists across sections where enough records exist
  const recommendedIds = new Set(filteredRestaurants.slice(0, 3).map((r) => r.id));
  const topRated = useMemo(
    () =>
      [...allRestaurants]
        .filter((r) => !effectiveVeg || r.is_veg_only)
        .sort((a, b) => b.rating - a.rating),
    [allRestaurants, effectiveVeg]
  );
  const popularNear = useMemo(() => {
    const base = [...allRestaurants].filter((r) => !effectiveVeg || r.is_veg_only);
    const distinct = base.filter((r) => !recommendedIds.has(r.id));
    return (distinct.length >= 2 ? distinct : base).sort((a, b) => b.review_count - a.review_count);
  }, [allRestaurants, effectiveVeg, activeCat, activeChips]);

  const bestSellers = useMemo(
    () => [...popularDishes].sort((a, b) => b.rating - a.rating).slice(0, 6),
    [popularDishes]
  );

  const highestOfferLabel = useMemo(() => {
    const maxPct = coupons.reduce(
      (max, c) => (c.discount_type === 'PERCENT' ? Math.max(max, c.discount_value) : max),
      0
    );
    return maxPct > 0 ? `UP TO ${Math.round(maxPct)}% OFF` : '';
  }, [coupons]);

  const chips: { id: QuickChip; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'near_fast', label: 'Near & Fast', icon: Zap },
    { id: 'top_rated', label: 'Top Rated', icon: Star },
    { id: 'under_200', label: 'Under ₹200', icon: Tag },
    { id: 'offers', label: 'Offers', icon: BadgePercent },
    { id: 'free_delivery', label: 'Free Delivery', icon: Truck },
    { id: 'pure_veg', label: 'Pure Veg', icon: TicketPercent },
  ];

  if (loading) {
    return (
      <div className="space-y-5 py-1">
        <div className="revon-shimmer h-12 rounded-full" />
        <div className="revon-shimmer h-52 rounded-[26px] sm:h-68" />
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="revon-shimmer h-20 w-20 shrink-0 rounded-2xl" />
          ))}
        </div>
        <RestaurantSkeletonGrid count={4} />
      </div>
    );
  }

  const banners = data?.hero_banners || [];
  const banner = banners[activeSlide] || banners[0];

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartX.current;
    const end = e.changedTouches[0]?.clientX ?? null;
    if (start !== null && end !== null && banners.length > 1) {
      const dx = end - start;
      if (dx > 45) setActiveSlide((p) => (p - 1 + banners.length) % banners.length);
      else if (dx < -45) setActiveSlide((p) => (p + 1) % banners.length);
    }
    touchStartX.current = null;
    setPaused(false);
  };

  return (
    <div className="space-y-7">
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Search Bar + Voice Search + VEG Mode Toggle */}
      <section className="flex items-center gap-2.5">
        <form
          onSubmit={handleSearch}
          className="flex flex-1 items-center gap-2.5 rounded-full border border-revborder bg-white px-4 py-2.5 shadow-card transition focus-within:border-brandyellow focus-within:ring-2 focus-within:ring-lightyellow sm:py-3"
        >
          <Search className="h-5 w-5 shrink-0 text-amberbrand" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={SEARCH_SUGGESTIONS[placeholderIdx]}
            className="w-full bg-transparent text-sm text-chocolate placeholder:text-sectext/70 outline-none"
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
              <X className="h-4 w-4 text-sectext" />
            </button>
          )}
          {hasSpeechApi && (
            <button
              type="button"
              onClick={startVoiceSearch}
              aria-label="Voice search"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
                listening ? 'bg-brandyellow text-chocolate' : 'text-amberbrand hover:bg-lightyellow/60'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={toggleVegMode}
          aria-pressed={vegMode}
          className="flex shrink-0 items-center gap-2 rounded-full border border-revborder bg-white px-3 py-2.5 shadow-card transition hover:border-successgreen/60 sm:py-3"
        >
          <span className="text-[11px] font-extrabold tracking-wide text-chocolate">VEG</span>
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 ${
              vegMode ? 'bg-successgreen' : 'bg-revborder'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                vegMode ? 'translate-x-[19px]' : 'translate-x-[3px]'
              }`}
            />
          </span>
        </button>
      </section>

      {/* Hero Promotional Banner Carousel (Dark Chocolate + #FDD103 Yellow Accent) */}
      {banner && (
        <section
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#2B1B13] via-[#3A241A] to-[#4A2F20] p-5 text-white shadow-soft sm:rounded-[30px] sm:p-8 lg:p-10"
        >
          {/* Real coupon max discount ribbon (never invented) */}
          {highestOfferLabel && (
            <div className="absolute right-4 top-0 z-20 rounded-b-xl bg-brandyellow px-3 py-2 text-center leading-tight text-chocolate shadow-md sm:right-6">
              <div className="text-[9px] font-extrabold uppercase tracking-wider">Up to</div>
              <div className="text-lg font-extrabold leading-none">
                {highestOfferLabel.match(/\d+%/)?.[0]}
              </div>
              <div className="text-[9px] font-extrabold uppercase">OFF</div>
            </div>
          )}

          <div className="relative grid items-center gap-4 md:grid-cols-12 md:gap-8">
            <div key={`copy-${banner.id}`} className="animate-page-enter z-10 space-y-2.5 pr-12 md:col-span-6 md:pr-0">
              <span className="inline-block rounded-full bg-brandyellow px-3 py-1 text-[11px] font-extrabold text-chocolate shadow-sm">
                REVON Exclusive
              </span>
              <h1 className="font-serif text-3xl font-bold leading-[1.08] tracking-[-0.015em] text-white sm:text-5xl">
                {banner.title}
              </h1>
              <p className="max-w-md text-xs leading-relaxed text-lightyellow/90 sm:text-base">
                {banner.subtitle}
              </p>
              <div className="pt-1">
                <Link
                  to={banner.cta_link}
                  className="inline-flex items-center gap-2 rounded-full bg-brandyellow px-5 py-2.5 text-xs font-extrabold text-chocolate shadow-yellowglow transition hover:bg-white active:scale-95 sm:px-7 sm:py-3 sm:text-sm"
                >
                  {banner.cta_text} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="relative md:col-span-6">
              <div className="relative aspect-[16/9] overflow-hidden rounded-[22px] border-2 border-brandyellow/40 bg-chocolate shadow-card">
                {banners.map((b, idx) => {
                  const active = idx === activeSlide;
                  const imgProps = responsiveImgProps(
                    b.image_url,
                    [720, 1280, 1920],
                    '(max-width: 768px) 92vw, 48vw'
                  );
                  return (
                    <img
                      key={b.id}
                      {...imgProps}
                      alt={b.title}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={idx === 0 ? 'high' : 'auto'}
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                        active ? 'animate-ken-burns opacity-100' : 'opacity-0'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {banners.length > 1 && (
            <div className="mt-4 flex items-center justify-center gap-2">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setActiveSlide(i)}
                  aria-label={`Banner slide ${i + 1}`}
                  className={`relative h-1.5 overflow-hidden rounded-full bg-white/30 transition-all duration-300 ${
                    i === activeSlide ? 'w-8' : 'w-1.5'
                  }`}
                >
                  {i === activeSlide && (
                    <span
                      key={`bp-${activeSlide}-${paused}`}
                      className={`block h-full w-full bg-brandyellow ${paused ? '' : 'animate-slide-progress'}`}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Food Categories (rounded-square thumbnails + yellow active All / underline) */}
      <section className="space-y-3.5">
        <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
          {(data?.categories || []).map((cat) => {
            const active = activeCat === cat.slug;
            const isAll = cat.slug === 'all';
            const thumb = CATEGORY_PHOTOS[cat.slug] || CATEGORY_PHOTOS.biryani;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCat(cat.slug)}
                className="group flex shrink-0 flex-col items-center gap-1.5 transition active:scale-95"
              >
                <div
                  className={`flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-[18px] border transition-all sm:h-[74px] sm:w-[74px] ${
                    isAll
                      ? active
                        ? 'border-brandyellow bg-brandyellow text-chocolate shadow-yellowglow'
                        : 'border-revborder bg-lightyellow text-chocolate'
                      : active
                      ? 'border-2 border-brandyellow bg-lightyellow/70 p-0.5 shadow-card'
                      : 'border-revborder bg-white p-0.5 group-hover:border-brandyellow'
                  }`}
                >
                  {isAll ? (
                    <LayoutGrid className="h-7 w-7" strokeWidth={2.2} />
                  ) : (
                    <img
                      src={thumb}
                      alt={cat.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full rounded-[14px] object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  )}
                </div>
                <span
                  className={`whitespace-nowrap text-[11px] ${
                    active ? 'font-extrabold text-chocolate' : 'font-semibold text-sectext'
                  }`}
                >
                  {cat.name}
                </span>
                <span
                  className={`h-[3px] rounded-full transition-all duration-200 ${
                    active ? 'w-7 bg-brandyellow' : 'w-0 bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Quick Filter Chips */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setFilterOpen(true)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold shadow-sm transition ${
              activeChips.length > 0 || activeCat !== 'all'
                ? 'border-brandyellow bg-brandyellow text-chocolate'
                : 'border-revborder bg-white text-chocolate hover:border-brandyellow'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-chocolate" />
            Filters
          </button>

          {chips.map(({ id, label, icon: Icon }) => {
            const active = activeChips.includes(id) || (id === 'pure_veg' && vegMode);
            return (
              <button
                key={id}
                onClick={() => (id === 'pure_veg' ? toggleVegMode() : toggleChip(id))}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm transition active:scale-95 ${
                  active
                    ? 'border-brandyellow bg-brandyellow font-bold text-chocolate'
                    : 'border-revborder bg-white text-chocolate hover:border-brandyellow'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-chocolate' : 'text-amberbrand'}`} />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Four-Column Benefits Strip */}
      <Reveal>
        <section className="grid grid-cols-2 divide-y divide-revborder overflow-hidden rounded-[22px] border border-revborder bg-lightyellow/55 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { icon: Bike, title: 'Fast Delivery', sub: 'Fresh from local kitchens', to: '/discover?sort_by=fastest' },
            {
              icon: BadgePercent,
              title: 'Best Offers',
              sub: coupons.length > 0 ? `${coupons.length} live coupons` : 'Explore deals',
              to: '/offers',
            },
            { icon: Crown, title: 'REVON Gold', sub: 'Extra benefits', to: '/account?view=gold' },
            { icon: Gift, title: 'Refer & Earn', sub: 'Share invite code', to: '/account?view=rewards' },
          ].map(({ icon: Icon, title, sub, to }) => (
            <Link
              key={title}
              to={to}
              className="flex flex-col items-center gap-1 px-3 py-3.5 text-center transition hover:bg-lightyellow/80"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-amberbrand shadow-sm">
                <Icon className="h-4 w-4" />
              </span>
              <div className="text-xs font-extrabold text-chocolate">{title}</div>
              <div className="text-[10px] font-medium text-sectext">{sub}</div>
            </Link>
          ))}
        </section>
      </Reveal>

      {/* Recommended for You */}
      <Reveal>
        <section>
          <SectionTitleRow
            title="Recommended for You"
            subtitle="Curated restaurants based on your taste and orders"
            actionTo="/discover"
          />
          {filteredRestaurants.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching restaurants"
              description="Try clearing a filter chip or switching off Pure Veg mode."
              actionLabel="Reset Filters"
              onAction={() => {
                setActiveCat('all');
                setActiveChips([]);
                setVegMode(false);
              }}
            />
          ) : (
            <div className="no-scrollbar -mx-3.5 flex gap-3.5 overflow-x-auto px-3.5 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4">
              {filteredRestaurants.slice(0, 8).map((r) => (
                <ReferenceRestaurantCard
                  key={r.id}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                  compact
                />
              ))}
            </div>
          )}
        </section>
      </Reveal>

      {/* Top Offers Just for You! Banner */}
      <Reveal delayMs={40}>
        <section className="flex flex-col items-center justify-between gap-4 overflow-hidden rounded-[26px] border border-brandyellow/50 bg-gradient-to-r from-lightyellow via-[#FFF7D6] to-brandyellow/45 p-5 shadow-card sm:flex-row sm:p-7">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brandyellow text-chocolate shadow-yellowglow">
              <Gift className="h-7 w-7" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-chocolate sm:text-2xl">
                Top Offers Just for You!
              </h2>
              <p className="text-xs font-medium text-sectext sm:text-sm">
                Food • Combos • Verified Discounts
              </p>
            </div>
          </div>
          <Link to="/offers" className="revon-btn-dark shrink-0 px-6 py-2.5 text-xs sm:text-sm">
            Explore Offers <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </Reveal>

      {/* Popular Dishes (Horizontal Scrollable Food Cards) */}
      {popularDishes.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionTitleRow
              title="Popular Dishes"
              subtitle="Most loved dishes in your area"
              actionTo="/discover"
            />
            <div className="no-scrollbar -mx-3.5 flex gap-3.5 overflow-x-auto px-3.5 pb-2 sm:mx-0 sm:px-0">
              {popularDishes.map((item) => (
                <DishHorizontalCard
                  key={item.id}
                  item={item}
                  isFav={savedDishes.includes(item.id)}
                  onToggleFav={() =>
                    setSavedDishes((prev) =>
                      prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                    )
                  }
                  onAdd={handleAdd}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Recently Ordered (real backend orders when signed in) */}
      {recentOrders.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionTitleRow
              title="Recently Ordered"
              subtitle="Reorder your favourites in one tap"
              actionTo="/orders"
              actionLabel="All Orders"
            />
            <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2">
              {recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to="/orders"
                  className="flex min-w-[260px] shrink-0 items-center gap-3 rounded-2xl border border-revborder bg-white p-3 shadow-card transition hover:border-brandyellow"
                >
                  <img
                    src={optimizeImageUrl(order.restaurant_image, 240)}
                    alt={order.restaurant_name}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-chocolate">
                      {order.restaurant_name}
                    </div>
                    <div className="truncate text-xs text-sectext">
                      {order.items.map((i) => i.name).join(', ')}
                    </div>
                    <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-amberbrand">
                      <RotateCcw className="h-3 w-3" /> Reorder
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Top Rated Restaurants */}
      {topRated.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionTitleRow
              title="Top Rated Restaurants"
              subtitle="Highest guest ratings across the city"
              actionTo="/discover?sort_by=rating"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
              {topRated.slice(0, 4).map((r) => (
                <ReferenceRestaurantCard
                  key={`tr-${r.id}`}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Best Sellers */}
      {bestSellers.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionTitleRow
              title="Best Sellers"
              subtitle="Top-rated plates ordered again and again"
              actionTo="/discover"
            />
            <div className="no-scrollbar -mx-3.5 flex gap-3.5 overflow-x-auto px-3.5 pb-2 sm:mx-0 sm:px-0">
              {bestSellers.map((item) => (
                <DishHorizontalCard
                  key={`bs-${item.id}`}
                  item={item}
                  isFav={savedDishes.includes(item.id)}
                  onToggleFav={() =>
                    setSavedDishes((prev) =>
                      prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                    )
                  }
                  onAdd={handleAdd}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Popular Near You */}
      {popularNear.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionTitleRow
              title="Popular Near You"
              subtitle="Favourite kitchens around your delivery area"
              actionTo="/discover"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
              {popularNear.slice(0, 4).map((r) => (
                <ReferenceRestaurantCard
                  key={`pn-${r.id}`}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Explore More Restaurants */}
      <Reveal delayMs={40}>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-revborder bg-white p-6 shadow-card">
          <div>
            <h2 className="font-serif text-2xl font-bold text-chocolate">
              Explore More Restaurants
            </h2>
            <p className="text-sm text-sectext">
              Browse all {allRestaurants.length} approved kitchens and full menus.
            </p>
          </div>
          <Link to="/discover" className="revon-btn-primary">
            Explore All <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </Reveal>

      {/* Filter Bottom Sheet */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/45 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setFilterOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[30px] border border-revborder bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-soft sm:rounded-[30px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">Quick Filters</h3>
              <button onClick={() => setFilterOpen(false)}>
                <X className="h-5 w-5 text-sectext" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {chips.map(({ id, label }) => {
                const active = activeChips.includes(id) || (id === 'pure_veg' && vegMode);
                return (
                  <button
                    key={id}
                    onClick={() => (id === 'pure_veg' ? toggleVegMode() : toggleChip(id))}
                    className={`rounded-full border px-4 py-2 text-xs font-bold ${
                      active
                        ? 'border-brandyellow bg-brandyellow text-chocolate'
                        : 'border-revborder bg-canvas text-chocolate'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => {
                  setActiveCat('all');
                  setActiveChips([]);
                  setVegMode(false);
                  setFilterOpen(false);
                }}
                className="revon-btn-outline flex-1 py-2.5 text-xs"
              >
                Reset
              </button>
              <button
                onClick={() => setFilterOpen(false)}
                className="revon-btn-primary flex-1 py-2.5 text-xs"
              >
                Show {filteredRestaurants.length} Results
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Replace Cart Confirmation */}
      {conflictItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/45 p-4 backdrop-blur-sm">
          <div className="animate-page-enter w-full max-w-sm rounded-[28px] border border-revborder bg-white p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-sectext">
              Your cart contains items from another restaurant. Replace it with{' '}
              <span className="font-semibold text-chocolate">{conflictItem.name}</span>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConflictItem(null)}
                className="revon-btn-outline flex-1 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceReplaceAndAdd(conflictItem, conflictItem.restaurant_name);
                  setConflictItem(null);
                  showToast('Started a new cart', 'info');
                }}
                className="revon-btn-primary flex-1 py-2.5 text-xs"
              >
                Replace Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
