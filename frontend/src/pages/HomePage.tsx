import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  Heart,
  Mic,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  TicketPercent,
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
  FoodCard,
  RestaurantSkeletonGrid,
  SectionHeading,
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
  | 'pure_veg'
  | 'free_delivery';

const SEARCH_SUGGESTIONS = [
  'Search "Biryani"',
  'Search "Pizza"',
  'Search "Burgers"',
  'Search "Crispy chicken"',
  'Search "South Indian"',
];

const CATEGORY_PHOTOS: Record<string, string> = {
  all: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=320&q=80',
  biryani: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=320&q=80',
  chinese: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=320&q=80',
  pizza: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=320&q=80',
  burgers: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=320&q=80',
  'south-indian': 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=320&q=80',
  'north-indian': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=320&q=80',
  desserts: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=320&q=80',
  beverages: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=320&q=80',
  healthy: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=320&q=80',
};

interface SpeechRecognitionInstance {
  lang: string;
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

function CompactRestaurantTile({
  restaurant,
  isFav,
  onFav,
}: {
  restaurant: Restaurant;
  isFav: boolean;
  onFav: (id: string) => void;
}) {
  const isFast = restaurant.delivery_time_min <= 24;
  const imgProps = responsiveImgProps(
    restaurant.cover_image,
    [400, 680, 1080],
    '(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw'
  );
  return (
    <div className="group relative flex flex-col">
      <Link to={`/restaurant/${restaurant.slug}`} className="block">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[22px] border border-softborder/90 bg-champagne/25 shadow-card transition-[transform,box-shadow] duration-300 group-hover:-translate-y-0.5 group-hover:shadow-soft">
          <img
            {...imgProps}
            alt={restaurant.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
          />
          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-chocolate/75 to-transparent" />
          {restaurant.offer_text && restaurant.is_open && (
            <span className="absolute left-2 top-2 max-w-[78%] truncate rounded-lg bg-chocolate/85 px-2 py-0.5 text-[10px] font-bold text-champagne shadow-sm backdrop-blur-sm">
              {restaurant.offer_text}
            </span>
          )}
          {!restaurant.is_open && (
            <div className="absolute inset-0 flex items-center justify-center bg-chocolate/50 backdrop-blur-[1px]">
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-chocolate">
                Closed
              </span>
            </div>
          )}
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white shadow-sm">
            {restaurant.rating.toFixed(1)}
            <Star className="h-2.5 w-2.5 fill-white text-white" />
          </span>
          {restaurant.is_veg_only && (
            <span className="absolute bottom-2 right-2">
              <VegBadge isVeg size="sm" />
            </span>
          )}
        </div>
        <div className="mt-2 space-y-0.5 px-0.5">
          <h3 className="truncate text-sm font-bold leading-snug text-chocolate">
            {restaurant.name}
          </h3>
          <p className="truncate text-[11px] text-mocha/85">{restaurant.cuisines}</p>
          <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-mocha">
            {isFast ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                <Zap className="h-3 w-3 fill-emerald-700" /> Near &amp; Fast
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5">
                <Clock className="h-3 w-3 text-amberbrand" />
                {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
              </span>
            )}
            <span className="text-softborder">•</span>
            <span>₹{restaurant.delivery_fee} fee</span>
          </div>
        </div>
      </Link>
      <button
        onClick={() => onFav(restaurant.id)}
        aria-label={isFav ? 'Remove favourite' : 'Save favourite'}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-mocha shadow-sm backdrop-blur-sm transition active:scale-90"
      >
        <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-amberbrand text-amberbrand' : ''}`} />
      </button>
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Interactive discovery controls
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [vegMode, setVegMode] = useState(false);
  const [activeCat, setActiveCat] = useState('all');
  const [activeChips, setActiveChips] = useState<QuickChip[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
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

  // Dynamic rotating search placeholder
  useEffect(() => {
    const id = window.setInterval(
      () => setPlaceholderIdx((p) => (p + 1) % SEARCH_SUGGESTIONS.length),
      3200
    );
    return () => window.clearInterval(id);
  }, []);

  // Auto-sliding hero carousel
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
        // Keep local toggle active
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

  const copyCoupon = (code: string) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    showToast(`Coupon ${code} copied!`, 'success');
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  // Real data filtering for category + quick chips + Veg Mode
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

  const under200Dishes = useMemo(
    () =>
      (data?.popular_items || []).filter(
        (i) => (i.discount_price ?? i.price) <= 200 && (!effectiveVeg || i.is_veg)
      ),
    [data?.popular_items, effectiveVeg]
  );

  const popularDishes = useMemo(
    () => (data?.popular_items || []).filter((i) => !effectiveVeg || i.is_veg),
    [data?.popular_items, effectiveVeg]
  );

  const topRatedRest = useMemo(
    () =>
      [...allRestaurants]
        .filter((r) => !effectiveVeg || r.is_veg_only)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 4),
    [allRestaurants, effectiveVeg]
  );

  const popularNearYou = useMemo(
    () =>
      [...allRestaurants]
        .filter((r) => !effectiveVeg || r.is_veg_only)
        .sort((a, b) => b.review_count - a.review_count)
        .slice(0, 4),
    [allRestaurants, effectiveVeg]
  );

  const bestOffersRest = useMemo(
    () =>
      allRestaurants.filter((r) => Boolean(r.offer_text) && (!effectiveVeg || r.is_veg_only)),
    [allRestaurants, effectiveVeg]
  );

  const hasFreeDeliveryMatch = allRestaurants.some(
    (r) => r.delivery_fee === 0 || (r.offer_text || '').toUpperCase().includes('FREE')
  );

  const chips: { id: QuickChip; label: string }[] = [
    { id: 'near_fast', label: 'Near & Fast' },
    { id: 'top_rated', label: 'Top Rated' },
    { id: 'under_200', label: 'Under ₹200' },
    { id: 'offers', label: 'Offers' },
    { id: 'pure_veg', label: 'Pure Veg' },
    ...(hasFreeDeliveryMatch ? [{ id: 'free_delivery' as QuickChip, label: 'Free Delivery' }] : []),
  ];

  if (loading) {
    return (
      <div className="space-y-6 py-2">
        <div className="revon-shimmer h-12 rounded-full" />
        <div className="revon-shimmer h-56 rounded-[30px] sm:h-72" />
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
    <div className="space-y-8">
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Search Bar + Voice Search (if supported) + VEG Mode Toggle */}
      <section className="flex items-center gap-2.5">
        <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
          <div className="flex flex-1 items-center gap-2.5 rounded-full border border-softborder bg-white px-4 py-2.5 shadow-card transition focus-within:border-amberbrand focus-within:ring-2 focus-within:ring-champagne/60 sm:py-3">
            <Search className="h-4 w-4 shrink-0 text-amberbrand sm:h-5 sm:w-5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={SEARCH_SUGGESTIONS[placeholderIdx]}
              className="w-full bg-transparent text-sm text-chocolate placeholder:text-mocha/55 outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X className="h-4 w-4 text-mocha/60" />
              </button>
            )}
          </div>
          {hasSpeechApi && (
            <button
              type="button"
              onClick={startVoiceSearch}
              aria-label="Voice search"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-card transition active:scale-95 ${
                listening
                  ? 'border-amberbrand bg-amberbrand text-white'
                  : 'border-softborder bg-white text-amberbrand hover:border-amberbrand'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
        </form>

        {/* Tactile VEG Toggle */}
        <button
          type="button"
          onClick={toggleVegMode}
          aria-pressed={vegMode}
          className="flex shrink-0 flex-col items-center justify-center gap-0.5 px-1"
        >
          <span className="text-[10px] font-bold tracking-wide text-chocolate">VEG</span>
          <span
            className={`relative inline-flex h-5 w-10 items-center rounded-full border transition-colors duration-200 ${
              vegMode ? 'border-emerald-700 bg-emerald-700' : 'border-softborder bg-white'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
                vegMode ? 'translate-x-[21px] bg-white' : 'translate-x-[3px] bg-mocha/35'
              }`}
            />
          </span>
        </button>
      </section>

      {/* Promotional Hero Carousel (real backend banners only) */}
      {banner && (
        <section
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="relative overflow-hidden rounded-[30px] border border-softborder/90 bg-gradient-to-br from-[#FBF0D9] via-[#FFF6E5] to-[#F4D9A0]/85 p-5 shadow-soft sm:p-8 lg:p-10"
        >
          <div className="relative grid items-center gap-5 md:grid-cols-12 md:gap-8">
            <div key={`copy-${banner.id}`} className="animate-page-enter z-10 space-y-2.5 md:col-span-6">
              <span className="inline-flex items-center gap-1 rounded-full border border-amberbrand/25 bg-white/85 px-3 py-0.5 text-[11px] font-semibold text-mocha shadow-sm">
                <Flame className="h-3 w-3 text-amberbrand" />
                {banner.eyebrow}
              </span>
              <h1 className="font-serif text-3xl font-bold leading-[1.06] tracking-[-0.02em] text-chocolate sm:text-5xl">
                {banner.title}
              </h1>
              <p className="max-w-md text-xs leading-relaxed text-mocha sm:text-base">
                {banner.subtitle}
              </p>
              <div className="pt-1">
                <Link to={banner.cta_link} className="revon-btn-primary px-6 py-2.5 text-xs sm:text-sm">
                  {banner.cta_text} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="relative md:col-span-6">
              <div className="relative aspect-[16/9] overflow-hidden rounded-[22px] border-4 border-white/85 bg-champagne/30 shadow-card">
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
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setActiveSlide((p) => (p - 1 + banners.length) % banners.length)}
                className="hidden h-7 w-7 items-center justify-center rounded-full border border-softborder bg-white/90 text-chocolate sm:flex"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {banners.map((b, i) => (
                  <button
                    key={b.id}
                    onClick={() => setActiveSlide(i)}
                    aria-label={`Slide ${i + 1}`}
                    className={`relative h-1.5 overflow-hidden rounded-full bg-mocha/20 transition-all duration-300 ${
                      i === activeSlide ? 'w-8' : 'w-1.5'
                    }`}
                  >
                    {i === activeSlide && (
                      <span
                        key={`p-${activeSlide}-${paused}`}
                        className={`block h-full w-full bg-amberbrand ${paused ? '' : 'animate-slide-progress'}`}
                      />
                    )}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setActiveSlide((p) => (p + 1) % banners.length)}
                className="hidden h-7 w-7 items-center justify-center rounded-full border border-softborder bg-white/90 text-chocolate sm:flex"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Food Categories (Rounded Food-Image Thumbnails) */}
      <section className="space-y-3">
        <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2">
          {(data?.categories || []).map((cat) => {
            const active = activeCat === cat.slug;
            const thumb = CATEGORY_PHOTOS[cat.slug] || CATEGORY_PHOTOS.all;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCat(cat.slug)}
                className="group flex shrink-0 flex-col items-center gap-1.5 transition active:scale-95"
              >
                <div
                  className={`h-[68px] w-[68px] overflow-hidden rounded-full border-2 p-0.5 transition-all sm:h-[76px] sm:w-[76px] ${
                    active
                      ? 'border-amberbrand bg-champagne/60 shadow-card'
                      : 'border-softborder bg-white group-hover:border-amberbrand/50'
                  }`}
                >
                  <img
                    src={thumb}
                    alt={cat.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full rounded-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                </div>
                <span
                  className={`whitespace-nowrap text-[11px] transition ${
                    active ? 'font-bold text-amberbrand' : 'font-medium text-chocolate'
                  }`}
                >
                  {cat.name}
                </span>
                <span
                  className={`h-0.5 rounded-full transition-all duration-200 ${
                    active ? 'w-7 bg-amberbrand' : 'w-0 bg-transparent'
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
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
              activeChips.length > 0 || activeCat !== 'all'
                ? 'border-amberbrand bg-champagne/45 text-chocolate'
                : 'border-softborder bg-white text-chocolate hover:border-amberbrand'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amberbrand" />
            Filters
            {(activeChips.length > 0 || activeCat !== 'all') && (
              <span className="rounded-full bg-amberbrand px-1.5 text-[10px] text-white">
                {activeChips.length + (activeCat !== 'all' ? 1 : 0)}
              </span>
            )}
          </button>

          {chips.map((chip) => {
            const active = activeChips.includes(chip.id) || (chip.id === 'pure_veg' && vegMode);
            return (
              <button
                key={chip.id}
                onClick={() => {
                  if (chip.id === 'pure_veg') toggleVegMode();
                  else toggleChip(chip.id);
                }}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm transition active:scale-95 ${
                  active
                    ? 'border-amberbrand bg-amberbrand text-white'
                    : 'border-softborder bg-white text-chocolate hover:border-amberbrand/60'
                }`}
              >
                {chip.id === 'near_fast' && <Zap className="mr-1 inline h-3 w-3" />}
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Recommended for You (live filtered grid — 2 cols mobile, 3–4 cols desktop) */}
      <Reveal>
        <section>
          <SectionHeading
            title="Recommended for You"
            subtitle={
              activeCat !== 'all' || activeChips.length > 0 || vegMode
                ? `Showing ${filteredRestaurants.length} matching kitchen(s)`
                : 'Curated kitchens picked for speed & quality'
            }
            actionLabel={activeCat !== 'all' || activeChips.length > 0 ? 'Reset' : 'View All'}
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
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">
              {filteredRestaurants.slice(0, 8).map((r) => (
                <CompactRestaurantTile
                  key={r.id}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                />
              ))}
            </div>
          )}
        </section>
      </Reveal>

      {/* Recently Ordered (real backend orders when logged in) */}
      {recentOrders.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionHeading
              title="Recently Ordered"
              subtitle="Reorder your past favourites in one tap"
              actionLabel="All Orders"
              actionTo="/orders"
            />
            <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2">
              {recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to="/orders"
                  className="flex min-w-[260px] shrink-0 items-center gap-3 rounded-2xl border border-softborder bg-white p-3 shadow-card transition hover:border-amberbrand"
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
                    <div className="truncate text-xs text-mocha">
                      {order.items.map((i) => i.name).join(', ')}
                    </div>
                    <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amberbrand">
                      <RotateCcw className="h-3 w-3" /> Track / Reorder
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Popular Near You (horizontal compact row) */}
      {popularNearYou.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionHeading
              title="Popular Near You"
              subtitle="Most ordered kitchens in your neighbourhood"
              actionLabel="View All"
              actionTo="/discover"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-5">
              {popularNearYou.map((r) => (
                <CompactRestaurantTile
                  key={`pop-${r.id}`}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Under ₹200 (Real Backend Dishes <= ₹200) */}
      {under200Dishes.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionHeading
              title="Under ₹200"
              subtitle="Pocket-friendly meals ready to order now"
              actionLabel="Explore"
              actionTo="/discover"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
              {under200Dishes.map((item) => (
                <FoodCard key={`u200-${item.id}`} item={item} onAdd={handleAdd} />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Best Offers (Coupons + Offer Restaurants) */}
      {(coupons.length > 0 || bestOffersRest.length > 0) && (
        <Reveal delayMs={40}>
          <section className="space-y-4">
            <SectionHeading
              title="Best Offers"
              subtitle="Verified savings from REVON & partner restaurants"
              actionLabel="All Offers"
              actionTo="/offers"
            />
            {coupons.length > 0 && (
              <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="flex min-w-[250px] shrink-0 flex-col justify-between rounded-[22px] border border-softborder bg-white p-4 shadow-card"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-champagne/70 text-amberbrand">
                        <TicketPercent className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-chocolate">{c.title}</div>
                        <p className="line-clamp-1 text-xs text-mocha">{c.description}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => copyCoupon(c.code)}
                      className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-amberbrand/60 bg-cream px-3 py-1.5 text-xs font-bold text-chocolate hover:bg-champagne/45"
                    >
                      <span className="font-mono tracking-wider">{c.code}</span>
                      <span className="inline-flex items-center gap-1 text-amberbrand">
                        {copiedCode === c.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedCode === c.code ? 'Copied' : 'Copy'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </Reveal>
      )}

      {/* Top Rated Restaurants */}
      {topRatedRest.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionHeading
              title="Top Rated Restaurants"
              subtitle="Highest guest-rated dining experiences"
              actionLabel="View All"
              actionTo="/discover?sort_by=rating"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-5">
              {topRatedRest.map((r) => (
                <CompactRestaurantTile
                  key={`top-${r.id}`}
                  restaurant={r}
                  isFav={favourites.includes(r.id)}
                  onFav={toggleFavourite}
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Popular Dishes */}
      {popularDishes.length > 0 && (
        <Reveal delayMs={40}>
          <section>
            <SectionHeading
              title="Popular Dishes"
              subtitle="Trending dishes loved by REVON diners"
              actionLabel="Explore All"
              actionTo="/discover"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
              {popularDishes.map((item) => (
                <FoodCard key={item.id} item={item} onAdd={handleAdd} />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Explore All Restaurants CTA */}
      <Reveal delayMs={40}>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
          <div>
            <h2 className="font-serif text-2xl font-bold text-chocolate">
              Explore All Restaurants
            </h2>
            <p className="text-sm text-mocha">
              Browse all {allRestaurants.length} approved kitchens, dishes, and custom filters.
            </p>
          </div>
          <Link to="/discover" className="revon-btn-dark">
            Browse All <ArrowRight className="h-4 w-4" />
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
            className="w-full max-w-md rounded-t-[30px] border border-softborder bg-cardlight p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-soft sm:rounded-[30px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">Quick Filters</h3>
              <button onClick={() => setFilterOpen(false)}>
                <X className="h-5 w-5 text-mocha" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {chips.map((chip) => {
                const active = activeChips.includes(chip.id) || (chip.id === 'pure_veg' && vegMode);
                return (
                  <button
                    key={chip.id}
                    onClick={() => {
                      if (chip.id === 'pure_veg') toggleVegMode();
                      else toggleChip(chip.id);
                    }}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                      active
                        ? 'border-amberbrand bg-amberbrand text-white'
                        : 'border-softborder bg-white text-chocolate'
                    }`}
                  >
                    {chip.label}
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
                Reset All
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
          <div className="animate-page-enter w-full max-w-sm rounded-[28px] border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-mocha">
              Your cart contains items from another restaurant. Replace it with{' '}
              <span className="font-semibold text-chocolate">{conflictItem.name}</span>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConflictItem(null)}
                className="flex-1 rounded-full border border-softborder py-2.5 text-sm font-semibold text-mocha"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceReplaceAndAdd(conflictItem, conflictItem.restaurant_name);
                  setConflictItem(null);
                  showToast('Started a new cart', 'info');
                }}
                className="flex-1 rounded-full bg-amberbrand py-2.5 text-sm font-semibold text-white"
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
