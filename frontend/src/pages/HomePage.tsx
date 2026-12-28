import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BadgePercent,
  Beef,
  Bike,
  CakeSlice,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  CupSoda,
  Flame,
  Leaf,
  Pizza,
  RotateCcw,
  Salad,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Soup,
  TicketPercent,
  Utensils,
} from 'lucide-react';
import { api } from '../lib/api';
import { Banner, Category, Coupon, MenuItem, Order, Restaurant } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Reveal } from '../components/Motion';
import {
  ErrorBanner,
  FoodCard,
  RestaurantCard,
  RestaurantSkeletonGrid,
  SectionHeading,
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

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  utensils: Utensils,
  pizza: Pizza,
  burgers: Beef,
  beef: Beef,
  flame: Flame,
  soup: Soup,
  'chef-hat': ChefHat,
  salad: Salad,
  'cake-slice': CakeSlice,
  'cup-soda': CupSoda,
  leaf: Leaf,
};

const BENEFITS = [
  { label: 'Fast Delivery', desc: 'Hot to your door', icon: Bike },
  { label: 'Top Restaurants', desc: 'Curated kitchens', icon: Award },
  { label: 'Exciting Offers', desc: 'Daily savings', icon: BadgePercent },
  { label: 'Safe & Hygienic', desc: 'Verified partners', icon: ShieldCheck },
];

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { favourites, toggleFavourite, addItem, forceReplaceAndAdd } = useCart();
  const { showToast } = useToast();

  const [data, setData] = useState<HomeData | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [activeCat, setActiveCat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [conflictItem, setConflictItem] = useState<MenuItem | null>(null);
  const touchStartX = useRef<number | null>(null);

  const loadHome = () => {
    setLoading(true);
    setError('');
    Promise.all([
      api.get<HomeData>('/home').then(setData),
      api.get<Coupon[]>('/coupons').then(setCoupons).catch(() => {}),
    ])
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load homepage'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHome();
  }, []);

  useEffect(() => {
    if (!user) {
      setRecentOrders([]);
      return;
    }
    api
      .get<Order[]>('/orders')
      .then((orders) => setRecentOrders(orders.slice(0, 4)))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    const count = data?.hero_banners?.length || 0;
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % count);
    }, 5500);
    return () => window.clearInterval(id);
  }, [data?.hero_banners?.length, paused]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleAdd = (item: MenuItem) => {
    if (item.variants?.length || item.addons?.length) {
      const targetRest = data?.top_restaurants.find((r) => r.id === item.restaurant_id);
      if (targetRest) {
        navigate(`/restaurant/${targetRest.slug}`);
        return;
      }
    }
    const ok = addItem(item, item.restaurant_name);
    if (!ok) setConflictItem(item);
    else showToast(`${item.name} added to cart`, 'success');
  };

  const copyCoupon = (code: string) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    showToast(`Coupon ${code} copied!`, 'success');
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  if (loading) {
    return (
      <div className="space-y-7 py-2">
        <div className="revon-shimmer h-12 rounded-full" />
        <div className="revon-shimmer h-64 rounded-[32px] sm:h-80" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="revon-shimmer h-20 rounded-2xl" />
          ))}
        </div>
        <RestaurantSkeletonGrid count={3} />
      </div>
    );
  }

  const banners = data?.hero_banners || [];
  const banner = banners[activeSlide] || banners[0];
  const recommended = [...(data?.top_restaurants || [])]
    .sort((a, b) => Number(b.is_open) - Number(a.is_open) || b.rating - a.rating)
    .slice(0, 3);
  const firstName = user?.full_name?.split(' ')[0];

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartX.current;
    const end = e.changedTouches[0]?.clientX ?? null;
    if (start !== null && end !== null && banners.length > 1) {
      const dx = end - start;
      if (dx > 45) setActiveSlide((prev) => (prev - 1 + banners.length) % banners.length);
      else if (dx < -45) setActiveSlide((prev) => (prev + 1) % banners.length);
    }
    touchStartX.current = null;
    setPaused(false);
  };

  return (
    <div className="space-y-10">
      {error && <ErrorBanner message={error} onRetry={loadHome} />}

      {/* Greeting + Search */}
      <section className="space-y-3">
        {firstName && (
          <p className="text-sm font-medium text-mocha">
            Good to see you, <span className="font-semibold text-chocolate">{firstName}</span> — what are you craving today?
          </p>
        )}
        <form onSubmit={handleSearch} className="flex items-center gap-2.5">
          <div className="flex flex-1 items-center gap-3 rounded-full border border-softborder/95 bg-white px-5 py-3 shadow-card transition-[border-color,box-shadow] duration-200 focus-within:border-amberbrand focus-within:ring-2 focus-within:ring-champagne/65">
            <Search className="h-5 w-5 shrink-0 text-amberbrand" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for restaurants, cuisines or dishes..."
              className="w-full bg-transparent text-sm text-chocolate placeholder:text-mocha/55 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate('/discover')}
            aria-label="Filter restaurants"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-softborder bg-white text-chocolate shadow-card transition-[transform,border-color,background-color] duration-200 hover:border-amberbrand hover:bg-champagne/30 active:scale-95"
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>
        </form>
      </section>

      {/* Hero Carousel with Crossfade, Ken Burns Zoom, Swipe & Live Progress */}
      {banner && (
        <section
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="relative overflow-hidden rounded-[32px] border border-softborder/90 bg-gradient-to-br from-[#FBF0D9] via-[#FFF6E5] to-[#F4D9A0]/80 p-6 shadow-soft sm:p-9 lg:p-12"
        >
          {/* Ambient radial luxury sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amberbrand/10"
          />

          <div className="relative grid items-center gap-6 md:grid-cols-12 md:gap-10">
            <div key={`copy-${banner.id}`} className="animate-page-enter z-10 space-y-4 md:col-span-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amberbrand/25 bg-white/85 px-3.5 py-1 text-xs font-semibold text-mocha shadow-sm">
                <Flame className="h-3.5 w-3.5 text-amberbrand" />
                {banner.eyebrow}
              </span>
              <h1 className="font-serif text-4xl font-bold leading-[1.04] tracking-[-0.02em] text-chocolate sm:text-5xl lg:text-[3.6rem]">
                {banner.title}
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-mocha sm:text-base">
                {banner.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to={banner.cta_link} className="revon-btn-primary px-7">
                  {banner.cta_text}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/offers"
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-chocolate transition hover:text-amberbrand"
                >
                  View Offers
                </Link>
              </div>
            </div>

            <div className="relative md:col-span-6">
              <div className="relative aspect-[16/10] overflow-hidden rounded-[26px] border-4 border-white/90 bg-champagne/30 shadow-soft">
                {banners.map((b, idx) => {
                  const isActive = idx === activeSlide;
                  const imgProps = responsiveImgProps(
                    b.image_url,
                    [720, 1280, 1920],
                    '(max-width: 768px) 94vw, 48vw'
                  );
                  return (
                    <img
                      key={b.id}
                      {...imgProps}
                      alt={b.title}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={idx === 0 ? 'high' : 'auto'}
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out ${
                        isActive ? 'animate-ken-burns opacity-100' : 'opacity-0'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {banners.length > 1 && (
            <div className="relative z-10 mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                aria-label="Previous banner"
                onClick={() => setActiveSlide((prev) => (prev - 1 + banners.length) % banners.length)}
                className="hidden h-8 w-8 items-center justify-center rounded-full border border-softborder bg-white/90 text-chocolate shadow-sm transition hover:border-amberbrand active:scale-90 sm:flex"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2">
                {banners.map((b, i) => {
                  const active = i === activeSlide;
                  return (
                    <button
                      key={b.id}
                      onClick={() => setActiveSlide(i)}
                      aria-label={`Banner slide ${i + 1}`}
                      className={`relative h-2 overflow-hidden rounded-full bg-mocha/20 transition-all duration-300 ${
                        active ? 'w-9' : 'w-2 hover:bg-mocha/40'
                      }`}
                    >
                      {active && (
                        <span
                          key={`prog-${activeSlide}-${paused}`}
                          className={`block h-full w-full rounded-full bg-amberbrand ${
                            paused ? '' : 'animate-slide-progress'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-label="Next banner"
                onClick={() => setActiveSlide((prev) => (prev + 1) % banners.length)}
                className="hidden h-8 w-8 items-center justify-center rounded-full border border-softborder bg-white/90 text-chocolate shadow-sm transition hover:border-amberbrand active:scale-90 sm:flex"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Quick Benefits */}
      <Reveal>
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {BENEFITS.map(({ label, desc, icon: Icon }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-2xl border border-softborder/90 bg-white p-3.5 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-soft sm:flex-col sm:p-4 sm:text-center"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-champagne/65 text-amberbrand shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-chocolate sm:text-sm">{label}</div>
                <div className="text-[11px] text-mocha/80">{desc}</div>
              </div>
            </div>
          ))}
        </section>
      </Reveal>

      {/* Explore Categories */}
      <Reveal delayMs={40}>
        <section>
          <SectionHeading
            title="Explore Categories"
            subtitle="Pick a craving to filter kitchens instantly"
            actionLabel="View All"
            actionTo="/discover"
          />
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {data?.categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.icon_name] || Utensils;
              const active = activeCat === cat.slug;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCat(cat.slug);
                    navigate(cat.slug === 'all' ? '/discover' : `/discover?category=${cat.slug}`);
                  }}
                  className={`flex min-w-[86px] shrink-0 flex-col items-center gap-2 rounded-2xl border p-3.5 shadow-card transition-[transform,border-color,background-color] duration-200 active:scale-95 ${
                    active
                      ? 'border-amberbrand bg-amberbrand text-white'
                      : 'border-softborder/90 bg-white text-chocolate hover:-translate-y-0.5 hover:border-amberbrand/60'
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      active ? 'bg-white/20 text-white' : 'bg-cream text-amberbrand'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="whitespace-nowrap text-xs font-semibold">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      </Reveal>

      {/* Top Restaurants Near You */}
      <Reveal delayMs={60}>
        <section>
          <SectionHeading
            title="Top Restaurants Near You"
            subtitle="Highest-rated kitchens delivering hot right now"
            actionLabel="View All"
            actionTo="/discover"
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data?.top_restaurants.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                isFavourite={favourites.includes(r.id)}
                onToggleFavourite={toggleFavourite}
                variant="overlay"
              />
            ))}
          </div>
        </section>
      </Reveal>

      {/* Recently Ordered */}
      {recentOrders.length > 0 && (
        <Reveal delayMs={60}>
          <section>
            <SectionHeading
              title="Recently Ordered"
              subtitle="Reorder your past favourites in seconds"
              actionLabel="All Orders"
              actionTo="/orders"
            />
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to="/orders"
                  className="flex min-w-[270px] shrink-0 items-center gap-3.5 rounded-2xl border border-softborder bg-white p-3.5 shadow-card transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-amberbrand"
                >
                  <img
                    src={optimizeImageUrl(order.restaurant_image, 280)}
                    alt={order.restaurant_name}
                    loading="lazy"
                    decoding="async"
                    className="h-16 w-16 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-chocolate">
                      {order.restaurant_name}
                    </div>
                    <div className="truncate text-xs text-mocha">
                      {order.items.map((i) => i.name).join(', ')}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amberbrand">
                      <RotateCcw className="h-3 w-3" /> Track / Reorder
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Weekend Special Promotional Banner */}
      {data?.promo_banner && (
        <Reveal delayMs={60}>
          <section className="overflow-hidden rounded-[30px] border border-softborder bg-gradient-to-r from-[#F9EAD1] via-[#FFF6E5] to-[#F4D9A0]/85 p-6 shadow-soft sm:p-8 lg:p-10">
            <div className="grid items-center gap-6 md:grid-cols-12">
              <div className="space-y-3 md:col-span-7">
                <span className="inline-block rounded-full bg-chocolate px-3.5 py-1 text-xs font-semibold text-cream">
                  {data.promo_banner.eyebrow}
                </span>
                <h2 className="font-serif text-3xl font-bold tracking-[-0.015em] text-chocolate sm:text-4xl">
                  {data.promo_banner.title}
                </h2>
                <p className="text-sm font-medium text-mocha sm:text-base">
                  {data.promo_banner.subtitle}
                </p>
                <Link to={data.promo_banner.cta_link} className="revon-btn-dark mt-1">
                  {data.promo_banner.cta_text}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="md:col-span-5">
                <div className="aspect-[16/10] overflow-hidden rounded-[24px] border-4 border-white/85 shadow-card">
                  <img
                    {...responsiveImgProps(
                      data.promo_banner.image_url,
                      [560, 960, 1440],
                      '(max-width: 768px) 92vw, 38vw'
                    )}
                    alt={data.promo_banner.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                </div>
              </div>
            </div>
          </section>
        </Reveal>
      )}

      {/* Offers & Coupons Strip */}
      {coupons.length > 0 && (
        <Reveal delayMs={60}>
          <section>
            <SectionHeading
              title="Offers & Coupons"
              subtitle="Tap any code to copy and apply at checkout"
              actionLabel="All Offers"
              actionTo="/offers"
            />
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">
              {coupons.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="flex min-w-[260px] shrink-0 flex-col justify-between rounded-[24px] border border-softborder bg-white p-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-soft"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-champagne/70 text-amberbrand">
                      <TicketPercent className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-chocolate">{c.title}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-mocha">{c.description}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => copyCoupon(c.code)}
                    className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-amberbrand/60 bg-cream px-3.5 py-2 text-xs font-bold text-chocolate transition hover:bg-champagne/45 active:scale-[0.98]"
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
          </section>
        </Reveal>
      )}

      {/* Popular Dishes */}
      <Reveal delayMs={60}>
        <section>
          <SectionHeading
            title="Popular Dishes Near You"
            subtitle="Most-ordered plates from our partner kitchens"
            actionLabel="Explore All"
            actionTo="/discover"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data?.popular_items.map((item) => (
              <FoodCard key={item.id} item={item} onAdd={handleAdd} />
            ))}
          </div>
        </section>
      </Reveal>

      {/* Recommended For You */}
      {recommended.length > 0 && (
        <Reveal delayMs={60}>
          <section>
            <SectionHeading
              title="Recommended For You"
              subtitle="Open now with consistently high guest ratings"
              actionLabel="Browse Menu"
              actionTo="/discover?sort_by=rating"
            />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {recommended.map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  isFavourite={favourites.includes(r.id)}
                  onToggleFavourite={toggleFavourite}
                  variant="detailed"
                />
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {/* Replace Cart Confirmation Modal */}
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
