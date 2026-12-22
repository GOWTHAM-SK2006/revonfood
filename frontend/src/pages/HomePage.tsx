import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BadgePercent,
  Beef,
  Bike,
  CakeSlice,
  ChefHat,
  Clock,
  CupSoda,
  Flame,
  Heart,
  Leaf,
  Pizza,
  Plus,
  Salad,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Soup,
  Star,
  Utensils,
} from 'lucide-react';
import { api } from '../lib/api';
import { Banner, Category, MenuItem, Restaurant } from '../types';
import { useCart } from '../context/CartContext';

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
  { label: 'Fast Delivery', icon: Bike },
  { label: 'Top Restaurants', icon: Award },
  { label: 'Exciting Offers', icon: BadgePercent },
  { label: 'Safe & Hygienic', icon: ShieldCheck },
];

export function HomePage() {
  const navigate = useNavigate();
  const { favourites, toggleFavourite, addItem, forceReplaceAndAdd } = useCart();
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeCat, setActiveCat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [conflictItem, setConflictItem] = useState<MenuItem | null>(null);

  useEffect(() => {
    api
      .get<HomeData>('/home')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!data?.hero_banners?.length) return;
    const id = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % data.hero_banners.length);
    }, 5000);
    return () => clearInterval(id);
  }, [data?.hero_banners?.length]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleAdd = (item: MenuItem) => {
    const ok = addItem(item, item.restaurant_name);
    if (!ok) setConflictItem(item);
  };

  if (loading) {
    return (
      <div className="space-y-6 py-4">
        <div className="h-12 animate-pulse rounded-full bg-champagne/40" />
        <div className="h-64 animate-pulse rounded-3xl bg-champagne/40" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-2xl bg-champagne/40" />
          ))}
        </div>
      </div>
    );
  }

  const banner = data?.hero_banners[activeSlide] || data?.hero_banners[0];

  return (
    <div className="space-y-8">
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="flex items-center gap-2.5">
        <div className="flex flex-1 items-center gap-3 rounded-full border border-softborder bg-white px-4 py-3 shadow-card">
          <Search className="h-5 w-5 text-mocha" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for restaurants, cuisines or dishes..."
            className="w-full bg-transparent text-sm text-chocolate placeholder:text-mocha/60 outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => navigate('/discover')}
          aria-label="Filters"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-softborder bg-cardlight text-chocolate shadow-card transition hover:border-amberbrand"
        >
          <SlidersHorizontal className="h-5 w-5" />
        </button>
      </form>

      {/* Hero Promotional Banner Carousel */}
      {banner && (
        <section className="relative overflow-hidden rounded-[28px] border border-softborder bg-gradient-to-br from-[#F7E8CC] via-[#FFF3DD] to-[#F4D9A0]/70 p-6 shadow-soft sm:p-10">
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="z-10 space-y-3 md:col-span-6">
              <p className="text-sm font-semibold text-mocha">{banner.eyebrow}</p>
              <h1 className="font-serif text-4xl font-bold leading-[1.08] tracking-tight text-chocolate sm:text-5xl">
                {banner.title}
              </h1>
              <p className="max-w-md text-sm text-mocha sm:text-base">{banner.subtitle}</p>
              <div className="pt-2">
                <Link
                  to={banner.cta_link}
                  className="inline-flex items-center gap-2 rounded-full bg-amberbrand px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-chocolate"
                >
                  {banner.cta_text}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="relative md:col-span-6">
              <div className="overflow-hidden rounded-3xl border-4 border-white/70 shadow-card">
                <img
                  src={banner.image_url}
                  alt={banner.title}
                  className="h-52 w-full object-cover sm:h-64 md:h-72"
                />
              </div>
            </div>
          </div>

          {/* Carousel Dots */}
          <div className="mt-5 flex items-center justify-center gap-2">
            {data?.hero_banners.map((b, i) => (
              <button
                key={b.id}
                onClick={() => setActiveSlide(i)}
                aria-label={`Slide ${i + 1}`}
                className={`h-2 rounded-full transition-all ${
                  i === activeSlide ? 'w-6 bg-amberbrand' : 'w-2 bg-mocha/30'
                }`}
              />
            ))}
          </div>
        </section>
      )}

      {/* Quick Benefits */}
      <section className="grid grid-cols-2 gap-3 rounded-3xl border border-softborder bg-[#FBF2E3] p-3 sm:grid-cols-4 sm:p-4">
        {BENEFITS.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-champagne/60 text-amberbrand">
              <Icon className="h-5 w-5" />
            </div>
            <span className="text-xs font-semibold text-chocolate">{label}</span>
          </div>
        ))}
      </section>

      {/* Explore Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Explore Categories</h2>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1 text-sm font-semibold text-amberbrand hover:underline"
          >
            View All <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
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
                className={`flex min-w-[82px] shrink-0 flex-col items-center gap-2 rounded-2xl border p-3 transition ${
                  active
                    ? 'border-amberbrand bg-amberbrand text-white shadow-card'
                    : 'border-softborder bg-cardlight text-chocolate hover:border-amberbrand/60'
                }`}
              >
                <Icon className={`h-6 w-6 ${active ? 'text-white' : 'text-amberbrand'}`} />
                <span className="whitespace-nowrap text-xs font-semibold">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Top Restaurants Near You */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Top Restaurants Near You</h2>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1 text-sm font-semibold text-amberbrand hover:underline"
          >
            View All <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data?.top_restaurants.map((r) => {
            const isFav = favourites.includes(r.id);
            return (
              <div
                key={r.id}
                className="group relative overflow-hidden rounded-3xl border border-softborder bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-soft"
              >
                <Link to={`/restaurant/${r.slug}`} className="block">
                  <div className="relative h-48 overflow-hidden">
                    <img
                      src={r.cover_image}
                      alt={r.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-chocolate/90 via-chocolate/35 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <h3 className="text-lg font-bold leading-tight">{r.name}</h3>
                      <p className="mt-0.5 text-xs text-champagne">{r.cuisines}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1 rounded-full bg-champagne px-2.5 py-0.5 text-chocolate">
                          <Star className="h-3.5 w-3.5 fill-amberbrand text-amberbrand" />
                          {r.rating.toFixed(1)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/70 px-2.5 py-0.5 text-cream backdrop-blur-sm">
                          <Clock className="h-3.5 w-3.5" />
                          {r.delivery_time_min}–{r.delivery_time_max} mins
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
                <button
                  onClick={() => toggleFavourite(r.id)}
                  aria-label="Toggle favourite"
                  className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-chocolate/50 text-white backdrop-blur-sm transition hover:bg-chocolate"
                >
                  <Heart className={`h-4 w-4 ${isFav ? 'fill-amberbrand text-amberbrand' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Promotional Weekend Special Banner */}
      {data?.promo_banner && (
        <section className="overflow-hidden rounded-[28px] border border-softborder bg-gradient-to-r from-[#F9EAD1] via-[#FFF4E2] to-[#F4D9A0]/80 p-6 shadow-soft sm:p-8">
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <span className="inline-block rounded-full bg-chocolate px-3.5 py-1 text-xs font-semibold text-cream">
                {data.promo_banner.eyebrow}
              </span>
              <h2 className="font-sans text-3xl font-bold tracking-tight text-chocolate sm:text-4xl">
                Up to <span className="text-amberbrand">40% Off</span>
              </h2>
              <p className="text-sm font-medium text-mocha">{data.promo_banner.subtitle}</p>
              <Link
                to={data.promo_banner.cta_link}
                className="inline-flex items-center gap-2 rounded-full bg-chocolate px-6 py-2.5 text-sm font-semibold text-cream transition hover:bg-amberbrand"
              >
                {data.promo_banner.cta_text}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="md:col-span-5">
              <img
                src={data.promo_banner.image_url}
                alt={data.promo_banner.title}
                className="h-48 w-full rounded-3xl object-cover shadow-card sm:h-56"
              />
            </div>
          </div>
        </section>
      )}

      {/* Popular Near You */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Popular Near You</h2>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1 text-sm font-semibold text-amberbrand hover:underline"
          >
            Explore All <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data?.popular_items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-softborder bg-white shadow-card"
            >
              <div className="relative h-36 overflow-hidden">
                <img
                  src={item.image_url}
                  alt={item.name}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded border bg-white ${
                    item.is_veg ? 'border-green-600' : 'border-red-600'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      item.is_veg ? 'bg-green-600' : 'bg-red-600'
                    }`}
                  />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                <h3 className="line-clamp-1 text-sm font-bold text-chocolate">{item.name}</h3>
                <p className="text-xs text-mocha">{item.restaurant_name}</p>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <div>
                    <span className="text-sm font-bold text-chocolate">
                      ₹{(item.discount_price ?? item.price).toFixed(0)}
                    </span>
                    {item.discount_price && (
                      <span className="ml-1.5 text-xs text-mocha/60 line-through">
                        ₹{item.price.toFixed(0)}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleAdd(item)}
                    className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-chocolate"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Replace Cart Confirmation Modal */}
      {conflictItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-mocha">
              Your cart contains items from another restaurant. Replace it with{' '}
              <span className="font-semibold text-chocolate">{conflictItem.name}</span>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConflictItem(null)}
                className="flex-1 rounded-xl border border-softborder px-4 py-2.5 text-sm font-semibold text-mocha"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceReplaceAndAdd(conflictItem, conflictItem.restaurant_name);
                  setConflictItem(null);
                }}
                className="flex-1 rounded-xl bg-amberbrand px-4 py-2.5 text-sm font-semibold text-white"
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

