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
  Leaf,
  type LucideIcon,
  Mic,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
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
  'Search “Biryani, Pizza, Burgers...”',
  'Search “Crispy Chicken”',
  'Search “Masala Dosa”',
  'Search “Wood-Fired Pizza”',
  'Search “Hyderabadi Biryani”',
];

const LOCAL_CATEGORY_ART: Record<string, string> = {
  pizza: '/images/cat-pizza.jpg',
  burgers: '/images/cat-burgers.jpg',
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

const HERO_LOCAL_ART = ['/images/hero-biryani.jpg', '/images/hero-feast.jpg'];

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

function resolveHeroImage(banner: Banner, idx: number): { src: string; fallback: string } {
  const title = banner.title.toLowerCase();
  if (title.includes('biryani') || title.includes('motion')) {
    return { src: '/images/hero-biryani.jpg', fallback: banner.image_url };
  }
  if (title.includes('crafted') || title.includes('burger') || title.includes('grill')) {
    return { src: '/images/hero-feast.jpg', fallback: banner.image_url };
  }
  if (banner.image_url?.includes('unsplash.com') && HERO_LOCAL_ART[idx]) {
    return { src: HERO_LOCAL_ART[idx], fallback: banner.image_url };
  }
  return { src: banner.image_url, fallback: HERO_LOCAL_ART[0] };
}

function SparkAccent({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 22"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      aria-hidden="true"
    >
      <path d="M5 10.5L13 3" stroke="#FDD103" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M8.5 16L19.5 14" stroke="#FDD103" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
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
    <div className="mb-2.5 flex items-end justify-between gap-2 sm:mb-3.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <h2 className="text-[17px] font-black leading-tight tracking-[-0.02em] text-chocolate sm:text-[22px]">
            {title}
          </h2>
          {accent && <SparkAccent className="-mt-2 h-4 w-4 sm:h-5 sm:w-5" />}
        </div>
        {subtitle && (
          <p className="mt-0.5 truncate text-[11px] font-medium text-sectext sm:text-xs">
            {subtitle}
          </p>
        )}
      </div>
      {actionTo && (
        <Link
          to={actionTo}
          className="inline-flex shrink-0 items-center gap-0.5 text-[11.5px] font-extrabold text-[#C99600] transition hover:text-chocolate sm:gap-1 sm:text-sm"
        >
          {actionLabel} <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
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
    compact ? '(max-width: 640px) 46vw, 280px' : '(max-width: 640px) 48vw, (max-width: 1024px) 33vw, 25vw'
  );

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-[18px] border border-revborder/90 bg-white shadow-[0_6px_18px_-8px_rgba(56,37,29,0.16)] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-soft ${
        compact ? 'w-[164px] shrink-0 snap-start sm:w-auto' : 'h-full'
      }`}
    >
      <Link to={`/restaurant/${restaurant.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[16/11] w-full overflow-hidden bg-lightyellow/35 sm:aspect-[4/3]">
          <img
            {...imgProps}
            alt={restaurant.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
          />
          {restaurant.offer_text && restaurant.is_open && (
            <span className="absolute left-2 top-2 max-w-[72%] truncate rounded-md bg-brandyellow px-1.5 py-[2px] text-[9.5px] font-black uppercase tracking-tight text-chocolate shadow-sm sm:px-2 sm:py-0.5 sm:text-[10px]">
              {restaurant.offer_text}
            </span>
          )}
          {!restaurant.is_open && (
            <div className="absolute inset-0 flex items-center justify-center bg-chocolate/55 backdrop-blur-[1px]">
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-chocolate">
                Closed
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-2.5 sm:p-3">
          {/* Rating + Review Count + ETA Row */}
          <div className="flex items-center gap-1 text-[10px] tabular-nums text-sectext sm:gap-1.5 sm:text-[11px]">
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-successgreen px-1.5 py-[1.5px] text-[9.5px] font-bold text-white sm:text-[10px]">
              <Star className="h-2.5 w-2.5 fill-white text-white" />
              {restaurant.rating.toFixed(1)}
            </span>
            <span className="shrink-0 text-[9.5px] font-medium text-sectext/85 sm:text-[10.5px]">
              ({formatCount(restaurant.review_count)})
            </span>
            <span className="hidden text-revborder sm:inline">|</span>
            <span className="ml-auto inline-flex min-w-0 items-center gap-0.5 truncate text-[9.5px] font-semibold text-chocolate/75 sm:ml-0 sm:text-[10.5px]">
              <Clock className="h-2.5 w-2.5 shrink-0 text-sectext/70 sm:h-3 sm:w-3" />
              {restaurant.delivery_time_min}–{restaurant.delivery_time_max}m
            </span>
          </div>

          <div className="mt-1 flex items-center gap-1">
            <h3 className="truncate text-[12.5px] font-extrabold leading-tight text-chocolate sm:text-[14px]">
              {restaurant.name}
            </h3>
            {restaurant.is_veg_only && <VegBadge isVeg size="sm" />}
          </div>
          <p className="mt-[1px] truncate text-[10px] font-medium text-sectext sm:text-[11px]">
            {restaurant.cuisines}
          </p>

          <div className="mt-auto flex items-center gap-1 pt-1.5 text-[10.5px] font-bold sm:gap-1.5 sm:pt-2 sm:text-[11.5px]">
            <Bike className="h-3.5 w-3.5 shrink-0 text-[#D99100]" strokeWidth={2.4} />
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
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-chocolate/50 text-white backdrop-blur-sm transition hover:bg-chocolate/75 active:scale-90 sm:h-8 sm:w-8"
      >
        <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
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
    <div className="group flex w-[122px] shrink-0 snap-start flex-col overflow-hidden rounded-[18px] border border-revborder/90 bg-white shadow-[0_5px_14px_-8px_rgba(56,37,29,0.16)] transition hover:-translate-y-0.5 hover:shadow-soft sm:w-[178px]">
      <div className="relative aspect-square w-full overflow-hidden bg-lightyellow/30">
        <img
          {...imgProps}
          alt={item.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute left-1.5 top-1.5 sm:left-2 sm:top-2">
          <VegBadge isVeg={item.is_veg} size="sm" />
        </span>
        <button
          onClick={onToggleFav}
          aria-label="Favourite dish"
          className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-chocolate/50 text-white backdrop-blur-sm active:scale-90 sm:right-2 sm:top-2 sm:h-7 sm:w-7"
        >
          <Heart className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${isFav ? 'fill-brandyellow text-brandyellow' : ''}`} />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-2 sm:p-2.5">
        <h3 className="line-clamp-1 text-[11px] font-extrabold text-chocolate sm:text-[13px]">
          {item.name}
        </h3>
        <p className="truncate text-[9.5px] font-medium text-sectext sm:text-[11px]">
          {item.restaurant_name}
        </p>
        <div className="mt-auto flex items-center justify-between gap-1 pt-1.5 sm:pt-2">
          <div className="leading-tight">
            <div className="text-[11.5px] font-black tabular-nums text-chocolate sm:text-[13.5px]">
              ₹{price.toFixed(0)}
            </div>
            <div className="inline-flex items-center gap-0.5 text-[9.5px] font-bold tabular-nums text-sectext">
              <Star className="h-2.5 w-2.5 fill-brandyellow text-brandyellow" />
              {item.rating.toFixed(1)}
            </div>
          </div>
          <button
            onClick={() => onAdd(item)}
            aria-label={`Add ${item.name}`}
            className="inline-flex h-6 items-center gap-0.5 rounded-full bg-brandyellow px-2 text-[10px] font-extrabold text-chocolate shadow-sm transition hover:bg-chocolate hover:text-white active:scale-95 sm:h-7 sm:px-2.5 sm:text-[11px]"
          >
            <Plus className="h-3 w-3" strokeWidth={2.8} /> Add
          </button>
        </div>
      </div>
    </div>
  );
}

function CategoryThumbnail({ slug, name }: { slug: string; name: string }) {
  const src = LOCAL_CATEGORY_ART[slug] || LOCAL_CATEGORY_ART.biryani;
  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      className="h-full w-full rounded-[12px] object-cover transition-transform duration-500 group-hover:scale-110"
    />
  );
}

function HeroSlideImage({
  banner,
  idx,
  active,
}: {
  banner: Banner;
  idx: number;
  active: boolean;
}) {
  const resolved = resolveHeroImage(banner, idx);
  const [src, setSrc] = useState(resolved.src);
  useEffect(() => {
    setSrc(resolved.src);
  }, [resolved.src]);

  return (
    <img
      src={src}
      alt={banner.title}
      loading={idx === 0 ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={idx === 0 ? 'high' : 'auto'}
      onError={() => {
        if (src !== resolved.fallback) setSrc(resolved.fallback);
      }}
      className={`absolute inset-0 h-full w-full object-cover object-right transition-opacity duration-700 ${
        active ? 'animate-ken-burns opacity-100' : 'opacity-0'
      }`}
    />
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

  const highestOfferPct = useMemo(() => {
    const maxPct = coupons.reduce(
      (max, c) => (c.discount_type === 'PERCENT' ? Math.max(max, c.discount_value) : max),
      0
    );
    return maxPct > 0 ? Math.round(maxPct) : null;
  }, [coupons]);

  const chips: {
    id: QuickChip;
    label: string;
    icon: LucideIcon;
    fillClass: string;
  }[] = [
    { id: 'near_fast', label: 'Near & Fast', icon: Zap, fillClass: 'fill-brandyellow text-[#D99B00]' },
    { id: 'top_rated', label: 'Top Rated', icon: Star, fillClass: 'fill-brandyellow text-[#D99B00]' },
    { id: 'under_200', label: 'Under ₹200', icon: Tag, fillClass: 'fill-brandyellow text-[#D99B00]' },
    { id: 'offers', label: 'Offers', icon: BadgePercent, fillClass: 'fill-brandyellow/30 text-[#C98A00]' },
    { id: 'free_delivery', label: 'Free Delivery', icon: Truck, fillClass: 'fill-brandyellow/30 text-[#D99B00]' },
    { id: 'pure_veg', label: 'Pure Veg', icon: Leaf, fillClass: 'fill-successgreen/20 text-successgreen' },
  ];

  if (loading) {
    return (
      <div className="space-y-4 py-1">
        <div className="revon-shimmer h-[46px] rounded-full" />
        <div className="revon-shimmer h-[196px] rounded-[22px] sm:h-[268px]" />
        <div className="flex gap-2.5 overflow-hidden">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="revon-shimmer h-16 w-16 shrink-0 rounded-2xl" />
          ))}
        </div>
        <div className="revon-shimmer h-16 rounded-2xl" />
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
    <div className="space-y-4 sm:space-y-6">
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Unified Rounded Search Bar + Voice Mic + VEG Mode Toggle */}
      <section>
        <div className="flex h-[46px] items-center rounded-full border border-revborder/90 bg-white pl-3.5 pr-2.5 shadow-[0_6px_20px_-8px_rgba(56,37,29,0.16)] transition focus-within:border-brandyellow focus-within:ring-2 focus-within:ring-lightyellow sm:h-[52px] sm:pl-4 sm:pr-3.5">
          <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <Search className="h-[19px] w-[19px] shrink-0 text-[#E5B200] sm:h-5 sm:w-5" strokeWidth={2.7} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={SEARCH_SUGGESTIONS[placeholderIdx]}
              className="w-full min-w-0 bg-transparent text-[13px] font-medium text-chocolate placeholder:text-sectext/75 outline-none sm:text-sm"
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
                  listening
                    ? 'bg-brandyellow text-chocolate'
                    : 'text-[#E5B200] hover:bg-lightyellow/60'
                }`}
              >
                <Mic className="h-[18px] w-[18px]" strokeWidth={2.5} />
              </button>
            )}
          </form>

          <span aria-hidden="true" className="mx-2 h-6 w-px shrink-0 bg-revborder sm:mx-3" />

          <button
            type="button"
            onClick={toggleVegMode}
            aria-pressed={vegMode}
            className="flex shrink-0 items-center gap-1.5 rounded-full py-1 pl-0.5 pr-0.5 transition active:scale-95 sm:gap-2"
          >
            <span className="text-[11px] font-black tracking-wide text-chocolate sm:text-xs">
              VEG
            </span>
            <span
              className={`relative inline-flex h-[19px] w-[34px] items-center rounded-full transition-colors duration-200 sm:h-[21px] sm:w-[38px] ${
                vegMode ? 'bg-successgreen' : 'bg-[#D5CCC0]'
              }`}
            >
              <span
                className={`inline-block h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-transform duration-200 sm:h-[16px] sm:w-[16px] ${
                  vegMode ? 'translate-x-[17px] sm:translate-x-[19px]' : 'translate-x-[2.5px]'
                }`}
              />
            </span>
          </button>
        </div>
      </section>

      {/* Full-Bleed Landscape Dark Chocolate Hero Promotional Carousel */}
      {banner && (
        <section>
          <div
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            className="relative h-[190px] w-full overflow-hidden rounded-[22px] bg-[#241108] text-white shadow-[0_14px_30px_-14px_rgba(38,19,10,0.5)] sm:h-[250px] sm:rounded-[26px] lg:h-[296px]"
          >
            {/* Full-bleed Studio Photography */}
            {banners.map((b, idx) => (
              <HeroSlideImage key={b.id} banner={b} idx={idx} active={idx === activeSlide} />
            ))}

            {/* Seamless Left-to-Right Dark Espresso Fade Scrim (guarantees ultra-crisp white copy) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#211007] via-[#2A140A]/85 via-[52%] to-transparent sm:via-[46%]"
            />

            {/* Hanging Yellow Discount Ribbon (real max coupon % only — never invented) */}
            {highestOfferPct && (
              <div
                style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%)' }}
                className="absolute right-3 top-0 z-20 flex w-[50px] flex-col items-center bg-brandyellow pb-3.5 pt-2 text-center leading-none text-chocolate shadow-md sm:right-6 sm:w-[66px] sm:pb-4 sm:pt-2.5"
              >
                <span className="text-[7.5px] font-black uppercase tracking-wider sm:text-[9px]">
                  UP TO
                </span>
                <span className="mt-0.5 text-[18px] font-black tracking-tight sm:text-[24px]">
                  {highestOfferPct}
                  <sup className="text-[9px] font-black sm:text-[11px]">%</sup>
                </span>
                <span className="text-[8px] font-black uppercase tracking-wide sm:text-[10px]">
                  OFF
                </span>
              </div>
            )}

            {/* Left Promotional Copy */}
            <div
              key={`copy-${banner.id}`}
              className="animate-page-enter relative z-10 flex h-full w-[62%] flex-col justify-center px-4 py-3 sm:w-[54%] sm:px-8 lg:px-11"
            >
              <div className="flex items-center gap-2">
                <span className="inline-block w-fit rounded-full bg-brandyellow px-2.5 py-[3px] text-[9.5px] font-extrabold text-chocolate shadow-sm sm:px-3 sm:py-1 sm:text-[11px]">
                  REVON Exclusive
                </span>
                <SparkAccent className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
              </div>

              <h1 className="mt-1.5 font-sans text-[23px] font-black leading-[1.03] tracking-[-0.03em] text-white sm:mt-2.5 sm:text-[38px] lg:text-[46px]">
                {banner.title}
              </h1>

              <p className="mt-1.5 line-clamp-2 max-w-[205px] text-[10.5px] font-medium leading-[1.3] text-white/90 sm:mt-2 sm:max-w-sm sm:text-[13.5px]">
                {banner.subtitle}
              </p>

              <div className="mt-2.5 sm:mt-4">
                <Link
                  to={banner.cta_link}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brandyellow px-3.5 py-1.5 text-[11px] font-black text-chocolate shadow-yellowglow transition hover:bg-white active:scale-95 sm:px-6 sm:py-2.5 sm:text-[13px]"
                >
                  {banner.cta_text} <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.8} />
                </Link>
              </div>
            </div>
          </div>

          {/* Pagination Dots Placed BELOW Hero Banner */}
          {banners.length > 1 && (
            <div className="mt-2.5 flex items-center justify-center gap-1.5 sm:mt-3">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setActiveSlide(i)}
                  aria-label={`Banner slide ${i + 1}`}
                  className={`relative h-[5px] overflow-hidden rounded-full transition-all duration-300 sm:h-1.5 ${
                    i === activeSlide ? 'w-5 bg-[#E6D9BE] sm:w-7' : 'w-[5px] bg-[#E6D9BE] sm:w-1.5'
                  }`}
                >
                  {i === activeSlide && (
                    <span
                      key={`bp-${activeSlide}-${paused}`}
                      className={`block h-full w-full rounded-full bg-brandyellow ${
                        paused ? '' : 'animate-slide-progress'
                      }`}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Food Categories (Clean White Studio Cutout Thumbnails + Solid Yellow All) */}
      <section className="space-y-3">
        <div className="no-scrollbar -mx-3 flex gap-2.5 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:gap-4 sm:px-0">
          {(data?.categories || []).map((cat) => {
            const active = activeCat === cat.slug;
            const isAll = cat.slug === 'all';
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCat(cat.slug)}
                className="group flex w-[56px] shrink-0 flex-col items-center gap-1 transition active:scale-95 sm:w-[70px]"
              >
                <div
                  className={`flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-[15px] transition-all sm:h-[68px] sm:w-[68px] sm:rounded-[18px] ${
                    isAll
                      ? active
                        ? 'bg-brandyellow text-chocolate shadow-[0_6px_14px_-6px_rgba(253,209,3,0.9)]'
                        : 'border border-revborder bg-lightyellow text-chocolate shadow-sm'
                      : active
                      ? 'border-2 border-brandyellow bg-white p-0.5 shadow-[0_6px_14px_-6px_rgba(253,209,3,0.7)]'
                      : 'border border-revborder/80 bg-white p-0.5 shadow-[0_4px_12px_-6px_rgba(56,37,29,0.14)] group-hover:border-brandyellow'
                  }`}
                >
                  {isAll ? (
                    <LayoutGrid className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.2} />
                  ) : (
                    <CategoryThumbnail slug={cat.slug} name={cat.name} />
                  )}
                </div>
                <span
                  className={`line-clamp-2 text-center text-[10px] leading-[1.15] sm:text-[11px] ${
                    active ? 'font-black text-chocolate' : 'font-semibold text-chocolate/80'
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

        {/* Quick Filter Chips (White Pills + Vivid Yellow Icons) */}
        <div className="no-scrollbar -mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:px-0">
          <button
            onClick={() => setFilterOpen(true)}
            className={`inline-flex h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold shadow-[0_3px_10px_-5px_rgba(56,37,29,0.18)] transition sm:h-[36px] sm:px-3.5 sm:text-xs ${
              activeChips.length > 0 || activeCat !== 'all'
                ? 'border-brandyellow bg-brandyellow text-chocolate'
                : 'border-revborder/90 bg-white text-chocolate hover:border-brandyellow'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-chocolate" strokeWidth={2.4} />
            Filters
          </button>

          {chips.map(({ id, label, icon: Icon, fillClass }) => {
            const active = activeChips.includes(id) || (id === 'pure_veg' && vegMode);
            return (
              <button
                key={id}
                onClick={() => (id === 'pure_veg' ? toggleVegMode() : toggleChip(id))}
                className={`inline-flex h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold shadow-[0_3px_10px_-5px_rgba(56,37,29,0.16)] transition active:scale-95 sm:h-[36px] sm:px-3.5 sm:text-xs ${
                  active
                    ? 'border-brandyellow bg-brandyellow text-chocolate'
                    : 'border-revborder/90 bg-white text-chocolate hover:border-brandyellow'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${active ? 'text-chocolate' : fillClass}`}
                  strokeWidth={2.3}
                />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Four-Column Light Yellow Benefits Strip */}
      <Reveal>
        <section className="grid grid-cols-4 divide-x divide-[#EBDC9B] overflow-hidden rounded-[18px] border border-[#F5E49C] bg-gradient-to-r from-[#FFF9DC] via-[#FFF4C2] to-[#FFF9DC] shadow-[0_4px_14px_-8px_rgba(56,37,29,0.12)] sm:rounded-[22px]">
          {[
            { icon: Bike, title: 'Fast Delivery', sub: 'Fresh & hot', to: '/discover?sort_by=fastest' },
            {
              icon: BadgePercent,
              title: 'Best Offers',
              sub: coupons.length > 0 ? `${coupons.length} live deals` : 'Daily savings',
              to: '/offers',
            },
            { icon: Crown, title: 'REVON Gold', sub: 'Extra benefits', to: '/account?view=gold' },
            { icon: Gift, title: 'Refer & Earn', sub: 'Invite rewards', to: '/account?view=rewards' },
          ].map(({ icon: Icon, title, sub, to }) => (
            <Link
              key={title}
              to={to}
              className="flex flex-col items-center gap-0.5 px-1.5 py-2.5 text-center transition hover:bg-lightyellow/75 sm:gap-1 sm:px-3 sm:py-3.5"
            >
              <Icon className="h-5 w-5 text-[#E09B00] sm:h-6 sm:w-6" strokeWidth={2.3} />
              <div className="mt-0.5 text-[9.5px] font-black leading-tight text-chocolate sm:text-xs">
                {title}
              </div>
              <div className="text-[8.5px] font-medium leading-tight text-sectext sm:text-[10.5px]">
                {sub}
              </div>
            </Link>
          ))}
        </section>
      </Reveal>

      {/* Recommended for You */}
      <Reveal>
        <section>
          <SectionTitleRow
            title="Recommended for You"
            subtitle="Curated restaurants based on your taste & orders"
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
            <div className="no-scrollbar -mx-3 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1.5 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-4">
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

      {/* Top Offers Just for You! Illustrated Yellow Banner */}
      <Reveal delayMs={30}>
        <section className="relative flex min-h-[88px] items-center justify-between gap-2 overflow-hidden rounded-[20px] border border-[#F5DF86] bg-gradient-to-r from-[#FEF1BD] via-[#FDF0BE] to-[#FCF0BE] px-2 shadow-[0_8px_22px_-12px_rgba(56,37,29,0.2)] sm:min-h-[120px] sm:gap-4 sm:rounded-[24px] sm:px-5">
          {/* Glossy 3D Gift Illustration */}
          <img
            src="/images/offers-gift.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="h-[78px] w-[70px] shrink-0 object-contain sm:h-[112px] sm:w-[104px]"
          />

          <div className="min-w-0 flex-1 py-2">
            <h2 className="text-[14px] font-black leading-[1.1] tracking-[-0.02em] text-chocolate sm:text-[22px]">
              Top Offers Just for You!
            </h2>
            <p className="mt-1 truncate text-[10px] font-semibold text-chocolate/75 sm:text-xs">
              Food • Combos • Verified Discounts
            </p>
          </div>

          {/* Appetizing Food Duo Photo */}
          <img
            src="/images/offers-food.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="hidden h-[112px] w-[124px] shrink-0 object-contain sm:block"
          />

          <Link
            to="/offers"
            className="mr-1 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-chocolate px-3 py-2 text-[10px] font-extrabold text-white shadow-sm transition hover:bg-brandyellow hover:text-chocolate active:scale-95 sm:mr-0 sm:px-5 sm:py-2.5 sm:text-xs"
          >
            Explore Offers <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.6} />
          </Link>
        </section>
      </Reveal>

      {/* Popular Dishes (Compact Horizontal Food Tiles) */}
      {popularDishes.length > 0 && (
        <Reveal delayMs={30}>
          <section>
            <SectionTitleRow
              title="Popular Dishes"
              subtitle="Most loved dishes in your area"
              actionTo="/discover"
            />
            <div className="no-scrollbar -mx-3 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1.5 sm:mx-0 sm:gap-3.5 sm:px-0">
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
        <Reveal delayMs={30}>
          <section>
            <SectionTitleRow
              title="Recently Ordered"
              subtitle="Reorder your favourites in one tap"
              actionTo="/orders"
              actionLabel="All Orders"
            />
            <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 pb-1.5 sm:mx-0 sm:px-0">
              {recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to="/orders"
                  className="flex min-w-[248px] shrink-0 items-center gap-3 rounded-2xl border border-revborder bg-white p-2.5 shadow-card transition hover:border-brandyellow"
                >
                  <img
                    src={optimizeImageUrl(order.restaurant_image, 240)}
                    alt={order.restaurant_name}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-chocolate">
                      {order.restaurant_name}
                    </div>
                    <div className="truncate text-xs text-sectext">
                      {order.items.map((i) => i.name).join(', ')}
                    </div>
                    <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#C99600]">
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
        <Reveal delayMs={30}>
          <section>
            <SectionTitleRow
              title="Top Rated Restaurants"
              subtitle="Highest guest ratings across the city"
              actionTo="/discover?sort_by=rating"
            />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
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
        <Reveal delayMs={30}>
          <section>
            <SectionTitleRow
              title="Best Sellers"
              subtitle="Top-rated plates ordered again and again"
              actionTo="/discover"
            />
            <div className="no-scrollbar -mx-3 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1.5 sm:mx-0 sm:gap-3.5 sm:px-0">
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
        <Reveal delayMs={30}>
          <section>
            <SectionTitleRow
              title="Popular Near You"
              subtitle="Favourite kitchens around your delivery area"
              actionTo="/discover"
            />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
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
      <Reveal delayMs={30}>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-revborder bg-white p-5 shadow-card sm:p-6">
          <div>
            <h2 className="text-lg font-black text-chocolate sm:text-xl">
              Explore More Restaurants
            </h2>
            <p className="text-xs font-medium text-sectext sm:text-sm">
              Browse all {allRestaurants.length} approved kitchens and full menus.
            </p>
          </div>
          <Link to="/discover" className="revon-btn-primary px-5 py-2.5 text-xs sm:text-sm">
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
              <h3 className="text-lg font-black text-chocolate">Quick Filters</h3>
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
            <h3 className="text-lg font-black text-chocolate">Start a new cart?</h3>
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
