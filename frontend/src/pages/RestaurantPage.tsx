import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Heart, MapPin, Plus, ShieldCheck, Star, X } from 'lucide-react';
import { api } from '../lib/api';
import { Addon, FoodVariant, MenuItem, Restaurant } from '../types';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';

export function RestaurantPage() {
  const { slug } = useParams();
  const { addItem, forceReplaceAndAdd, favourites, toggleFavourite } = useCart();
  const { showToast } = useToast();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [vegFilter, setVegFilter] = useState(false);
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<FoodVariant | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([]);
  const [conflictPayload, setConflictPayload] = useState<{
    item: MenuItem;
    variant?: FoodVariant | null;
    addons?: Addon[];
  } | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    api
      .get<Restaurant>(`/restaurants/${slug}`)
      .then(setRestaurant)
      .catch(() => setRestaurant(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="h-96 animate-pulse rounded-3xl bg-champagne/40" />;
  if (!restaurant) {
    return (
      <div className="rounded-3xl border border-softborder bg-cardlight p-12 text-center">
        <p className="font-serif text-xl">Restaurant not found</p>
        <Link to="/discover" className="mt-4 inline-block text-sm font-semibold text-amberbrand">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const isFav = favourites.includes(restaurant.id);
  const visibleItems = (restaurant.menu_items || []).filter((m) => !vegFilter || m.is_veg);
  const grouped = visibleItems.reduce<Record<string, MenuItem[]>>((acc, item) => {
    acc[item.category_section] = acc[item.category_section] || [];
    acc[item.category_section].push(item);
    return acc;
  }, {});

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
    if ((item.variants && item.variants.length > 0) || (item.addons && item.addons.length > 0)) {
      setCustomizing(item);
      setSelectedVariant(item.variants?.find((v) => v.is_default) || item.variants?.[0] || null);
      setSelectedAddons([]);
    } else {
      commitAdd(item);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-mocha hover:text-amberbrand"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <button
          onClick={() => toggleFavourite(restaurant.id)}
          className="inline-flex items-center gap-1.5 rounded-full border border-softborder bg-white px-4 py-1.5 text-xs font-semibold text-chocolate"
        >
          <Heart className={`h-4 w-4 ${isFav ? 'fill-amberbrand text-amberbrand' : 'text-mocha'}`} />
          {isFav ? 'Saved' : 'Save'}
        </button>
      </div>

      {/* Hero Header */}
      <div className="overflow-hidden rounded-3xl border border-softborder bg-white shadow-soft">
        <div className="relative h-56 sm:h-72">
          <img
            src={restaurant.cover_image}
            alt={restaurant.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-chocolate/90 via-chocolate/35 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-3xl font-bold sm:text-4xl">{restaurant.name}</h1>
              {!restaurant.is_open && (
                <span className="rounded-full bg-red-600 px-3 py-0.5 text-xs font-bold">CLOSED</span>
              )}
            </div>
            <p className="mt-1 text-sm text-champagne">{restaurant.cuisines}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full bg-champagne px-3 py-1 text-chocolate">
                <Star className="h-3.5 w-3.5 fill-amberbrand text-amberbrand" />
                {restaurant.rating.toFixed(1)} ({restaurant.review_count})
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/70 px-3 py-1">
                <Clock className="h-3.5 w-3.5" />
                {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/70 px-3 py-1">
                <MapPin className="h-3.5 w-3.5" />
                {restaurant.area}, {restaurant.city}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/70 px-3 py-1">
                ₹{restaurant.delivery_fee} delivery • ₹{restaurant.packaging_fee || 0} packaging
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-cardlight px-5 py-4">
          <p className="max-w-2xl text-sm text-mocha">{restaurant.description}</p>
          <div className="flex flex-wrap items-center gap-2">
            {restaurant.fssai_license && (
              <span className="inline-flex items-center gap-1 rounded-full border border-softborder bg-white px-3 py-1 text-[11px] font-semibold text-mocha">
                <ShieldCheck className="h-3.5 w-3.5 text-green-700" />
                FSSAI {restaurant.fssai_license}
              </span>
            )}
            <button
              onClick={() => setVegFilter((v) => !v)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                vegFilter ? 'border-green-700 bg-green-700 text-white' : 'border-softborder bg-white text-mocha'
              }`}
            >
              Veg Only
            </button>
          </div>
        </div>
      </div>

      {/* Menu Sections */}
      <div className="space-y-8">
        {Object.entries(grouped).map(([section, sectionItems]) => (
          <section key={section}>
            <h2 className="mb-4 font-serif text-2xl font-bold text-chocolate">{section}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {sectionItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex gap-4 rounded-3xl border border-softborder bg-white p-4 shadow-card ${
                    !item.is_available ? 'opacity-60' : ''
                  }`}
                >
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                  />
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          item.is_veg ? 'border-green-600' : 'border-red-600'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.is_veg ? 'bg-green-600' : 'bg-red-600'
                          }`}
                        />
                      </span>
                      <h3 className="text-sm font-bold text-chocolate">{item.name}</h3>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-mocha">{item.description}</p>
                    {item.allergen_info && (
                      <p className="mt-1 text-[10px] font-medium text-amberbrand">
                        Allergens: {item.allergen_info}
                      </p>
                    )}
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
                      {!item.is_available ? (
                        <span className="text-xs font-semibold text-red-700">Out of stock</span>
                      ) : (
                        <button
                          onClick={() => openAdd(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-4 py-1.5 text-xs font-semibold text-white hover:bg-chocolate"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {(item.variants?.length || item.addons?.length) ? 'Customize' : 'Add'}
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

      {/* Customer Reviews */}
      {restaurant.reviews && restaurant.reviews.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-2xl font-bold text-chocolate">Customer Reviews</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {restaurant.reviews.map((rv) => (
              <div key={rv.id} className="rounded-2xl border border-softborder bg-white p-4 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-chocolate">{rv.user_name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-champagne/70 px-2 py-0.5 text-xs font-bold">
                    <Star className="h-3 w-3 fill-amberbrand text-amberbrand" /> {rv.rating}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-mocha">{rv.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Customization Modal (Variants & Add-ons) */}
      {customizing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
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
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-softborder bg-white px-3.5 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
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
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-softborder bg-white px-3.5 py-2.5 text-sm"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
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
              className="mt-6 w-full rounded-full bg-amberbrand py-3 text-sm font-bold text-white hover:bg-chocolate"
            >
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {conflictPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-mocha">
              Your cart has items from another restaurant. Replace it with items from{' '}
              <span className="font-semibold text-chocolate">{restaurant.name}</span>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setConflictPayload(null)}
                className="flex-1 rounded-xl border border-softborder px-4 py-2.5 text-sm font-semibold text-mocha"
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
