import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Heart, MapPin, Plus, Search, ShieldCheck, Star, X } from 'lucide-react';
import { api } from '../lib/api';
import { Addon, FoodVariant, MenuItem, Restaurant } from '../types';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { EmptyState, ErrorBanner, RatingBadge, VegBadge, optimizeImageUrl } from '../components/ui';

export function RestaurantPage() {
  const { slug } = useParams();
  const { addItem, forceReplaceAndAdd, favourites, toggleFavourite } = useCart();
  const { showToast } = useToast();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vegFilter, setVegFilter] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<FoodVariant | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([]);
  const [conflictPayload, setConflictPayload] = useState<{
    item: MenuItem;
    variant?: FoodVariant | null;
    addons?: Addon[];
  } | null>(null);

  const loadRestaurant = () => {
    if (!slug) return;
    setLoading(true);
    setError('');
    api
      .get<Restaurant>(`/restaurants/${slug}`)
      .then(setRestaurant)
      .catch((e: unknown) => {
        setRestaurant(null);
        setError(e instanceof Error ? e.message : 'Restaurant unavailable');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRestaurant();
  }, [slug]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-72 animate-pulse rounded-[30px] bg-champagne/40" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-[24px] bg-champagne/35" />
          ))}
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} onRetry={loadRestaurant} />}
        <EmptyState
          icon={Search}
          title="Restaurant not found"
          description="It may be temporarily unavailable or the link may be incorrect."
          actionLabel="Explore Restaurants"
          actionTo="/discover"
        />
      </div>
    );
  }

  const isFav = favourites.includes(restaurant.id);
  const qLower = menuQuery.trim().toLowerCase();
  const visibleItems = (restaurant.menu_items || []).filter((m) => {
    if (vegFilter && !m.is_veg) return false;
    if (qLower && !`${m.name} ${m.description}`.toLowerCase().includes(qLower)) return false;
    return true;
  });

  const grouped = visibleItems.reduce<Record<string, MenuItem[]>>((acc, item) => {
    acc[item.category_section] = acc[item.category_section] || [];
    acc[item.category_section].push(item);
    return acc;
  }, {});
  const sections = Object.keys(grouped);

  const commitAdd = (item: MenuItem, variant?: FoodVariant | null, addons?: Addon[]) => {
    const ok = addItem(item, restaurant, { variant, addons });
    if (!ok) {
      setConflictPayload({ item, variant, addons });
    } else {
      showToast(`${item.name} added to cart`, 'success');
    }
  };

  const openAdd = (item: MenuItem) => {
    if (!restaurant.is_open) {
      showToast('This restaurant is currently closed', 'error');
      return;
    }
    if (item.variants?.length || item.addons?.length) {
      setCustomizing(item);
      setSelectedVariant(item.variants?.find((v) => v.is_default) || item.variants?.[0] || null);
      setSelectedAddons([]);
    } else {
      commitAdd(item);
    }
  };

  const customTotal = customizing
    ? (customizing.discount_price ?? customizing.price) +
      (selectedVariant?.price_delta || 0) +
      selectedAddons.reduce((s, a) => s + a.price, 0)
    : 0;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 rounded-full border border-softborder bg-white px-4 py-1.5 text-xs font-semibold text-mocha shadow-sm transition hover:border-amberbrand hover:text-chocolate"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <button
          onClick={() => toggleFavourite(restaurant.id)}
          className="inline-flex items-center gap-1.5 rounded-full border border-softborder bg-white px-4 py-1.5 text-xs font-semibold text-chocolate shadow-sm transition hover:border-amberbrand"
        >
          <Heart className={`h-4 w-4 ${isFav ? 'fill-amberbrand text-amberbrand' : 'text-mocha'}`} />
          {isFav ? 'Saved' : 'Save'}
        </button>
      </div>

      {/* Hero Header */}
      <div className="overflow-hidden rounded-[32px] border border-softborder bg-white shadow-soft">
        <div className="relative h-60 sm:h-80">
          <img
            src={optimizeImageUrl(restaurant.cover_image, 1400)}
            alt={restaurant.name}
            decoding="async"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-chocolate/95 via-chocolate/40 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 text-white sm:bottom-7 sm:left-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-3xl font-bold sm:text-4xl lg:text-5xl">
                {restaurant.name}
              </h1>
              {!restaurant.is_open && (
                <span className="rounded-full bg-red-600 px-3 py-0.5 text-xs font-bold uppercase tracking-wide">
                  Closed
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-champagne">{restaurant.cuisines}</p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <RatingBadge rating={restaurant.rating} count={restaurant.review_count} />
              <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/75 px-3 py-1 backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5" />
                {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/75 px-3 py-1 backdrop-blur-sm">
                <MapPin className="h-3.5 w-3.5" />
                {restaurant.area}, {restaurant.city}
              </span>
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                ₹{restaurant.delivery_fee} delivery • ₹{restaurant.packaging_fee || 0} packaging
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-cardlight px-5 py-4 sm:px-7">
          <p className="max-w-2xl text-sm text-mocha">{restaurant.description}</p>
          <div className="flex flex-wrap items-center gap-2">
            {restaurant.fssai_license && (
              <span className="inline-flex items-center gap-1 rounded-full border border-softborder bg-white px-3 py-1 text-[11px] font-semibold text-mocha">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                FSSAI {restaurant.fssai_license}
              </span>
            )}
            {restaurant.offer_text && (
              <span className="rounded-full bg-amberbrand/15 px-3 py-1 text-[11px] font-bold text-amberbrand">
                {restaurant.offer_text}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Menu Search + Filter Bar + Sticky Section Tabs */}
      <div className="sticky top-[65px] z-30 -mx-4 border-y border-softborder/80 bg-cream/95 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-full border border-softborder bg-white px-3.5 py-2">
            <Search className="h-4 w-4 text-amberbrand" />
            <input
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder="Search inside menu..."
              className="w-full bg-transparent text-xs outline-none sm:text-sm"
            />
          </div>
          <button
            onClick={() => setVegFilter((v) => !v)}
            className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              vegFilter
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-softborder bg-white text-mocha'
            }`}
          >
            Veg Only
          </button>
        </div>
        {sections.length > 1 && (
          <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto">
            {sections.map((sec) => (
              <a
                key={sec}
                href={`#sec-${sec.replace(/\s+/g, '-')}`}
                className="whitespace-nowrap rounded-full border border-softborder bg-white px-3 py-1 text-[11px] font-semibold text-mocha transition hover:border-amberbrand hover:text-chocolate"
              >
                {sec}
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Menu Sections */}
      {sections.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No dishes match"
          description="Try clearing the menu search or turning off the Veg Only filter."
          actionLabel="Show All Dishes"
          onAction={() => {
            setVegFilter(false);
            setMenuQuery('');
          }}
        />
      ) : (
        <div className="space-y-9">
          {Object.entries(grouped).map(([section, sectionItems]) => (
            <section key={section} id={`sec-${section.replace(/\s+/g, '-')}`} className="scroll-mt-44">
              <h2 className="mb-4 font-serif text-2xl font-bold text-chocolate">
                {section} <span className="font-sans text-sm font-normal text-mocha">({sectionItems.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {sectionItems.map((item) => (
                  <div
                    key={item.id}
                    className={`flex gap-4 rounded-[26px] border border-softborder bg-white p-4 shadow-card transition hover:shadow-soft ${
                      !item.is_available ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-champagne/30 sm:h-28 sm:w-28">
                      <img
                        src={optimizeImageUrl(item.image_url, 400)}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-center gap-2">
                        <VegBadge isVeg={item.is_veg} size="sm" />
                        <h3 className="truncate text-sm font-bold text-chocolate sm:text-base">
                          {item.name}
                        </h3>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-mocha">{item.description}</p>
                      {item.allergen_info && (
                        <p className="mt-1 text-[10px] font-medium text-amberbrand">
                          Allergens: {item.allergen_info}
                        </p>
                      )}
                      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-bold text-chocolate sm:text-base">
                            ₹{(item.discount_price ?? item.price).toFixed(0)}
                          </span>
                          {item.discount_price && (
                            <span className="text-xs text-mocha/55 line-through">
                              ₹{item.price.toFixed(0)}
                            </span>
                          )}
                        </div>
                        {!item.is_available ? (
                          <span className="text-xs font-semibold text-red-700">Out of stock</span>
                        ) : (
                          <button
                            onClick={() => openAdd(item)}
                            className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-chocolate active:scale-95"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {item.variants?.length || item.addons?.length ? 'Customize' : 'Add'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Customer Reviews */}
      {restaurant.reviews && restaurant.reviews.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Customer Reviews</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {restaurant.reviews.map((rv) => (
              <div key={rv.id} className="rounded-[24px] border border-softborder bg-white p-4 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-chocolate">{rv.user_name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-champagne/70 px-2.5 py-0.5 text-xs font-bold">
                    <Star className="h-3 w-3 fill-amberbrand text-amberbrand" /> {rv.rating}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-mocha">{rv.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Variants & Add-ons Modal */}
      {customizing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/45 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setCustomizing(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[30px] border border-softborder bg-cardlight p-6 shadow-soft"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">{customizing.name}</h3>
              <button onClick={() => setCustomizing(null)}>
                <X className="h-5 w-5 text-mocha" />
              </button>
            </div>
            {customizing.variants && customizing.variants.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-mocha">Select Portion</p>
                <div className="mt-2 space-y-2">
                  {customizing.variants.map((v) => (
                    <label
                      key={v.id}
                      className="flex cursor-pointer items-center justify-between rounded-2xl border border-softborder bg-white px-4 py-3 text-sm"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          className="accent-[#C8792C]"
                          checked={selectedVariant?.id === v.id}
                          onChange={() => setSelectedVariant(v)}
                        />
                        {v.label}
                      </span>
                      <span className="font-semibold text-chocolate">
                        {v.price_delta > 0 ? `+₹${v.price_delta}` : 'Included'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {customizing.addons && customizing.addons.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-mocha">Add-ons</p>
                <div className="mt-2 space-y-2">
                  {customizing.addons.map((a) => {
                    const checked = selectedAddons.some((x) => x.id === a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex cursor-pointer items-center justify-between rounded-2xl border border-softborder bg-white px-4 py-3 text-sm"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            className="accent-[#C8792C]"
                            checked={checked}
                            onChange={() =>
                              setSelectedAddons((prev) =>
                                checked ? prev.filter((x) => x.id !== a.id) : [...prev, a]
                              )
                            }
                          />
                          {a.name}
                        </span>
                        <span className="font-semibold text-chocolate">+₹{a.price}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <button
              onClick={() => {
                commitAdd(customizing, selectedVariant, selectedAddons);
                setCustomizing(null);
              }}
              className="revon-btn-primary mt-6 w-full py-3.5"
            >
              Add to Cart • ₹{customTotal.toFixed(0)}
            </button>
          </div>
        </div>
      )}

      {/* Replace Cart Confirmation */}
      {conflictPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[28px] border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-mocha">
              Your cart has items from another restaurant. Replace it with items from{' '}
              <span className="font-semibold text-chocolate">{restaurant.name}</span>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConflictPayload(null)}
                className="flex-1 rounded-full border border-softborder py-2.5 text-sm font-semibold text-mocha"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceReplaceAndAdd(conflictPayload.item, restaurant, {
                    variant: conflictPayload.variant,
                    addons: conflictPayload.addons,
                  });
                  setConflictPayload(null);
                  showToast('Cart replaced', 'info');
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
