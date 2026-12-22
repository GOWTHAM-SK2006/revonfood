import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, MapPin, Minus, Plus, Star } from 'lucide-react';
import { api } from '../lib/api';
import { MenuItem, Restaurant } from '../types';
import { useCart } from '../context/CartContext';

export function RestaurantPage() {
  const { slug } = useParams();
  const { items: cartItems, addItem, forceReplaceAndAdd, updateQty } = useCart();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [conflictItem, setConflictItem] = useState<MenuItem | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    api
      .get<Restaurant>(`/restaurants/${slug}`)
      .then(setRestaurant)
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="h-96 animate-pulse rounded-3xl bg-champagne/40" />;
  }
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

  const getQty = (menuId: string) =>
    cartItems.find((c) => c.menuItem.id === menuId)?.quantity || 0;

  const grouped = (restaurant.menu_items || []).reduce<Record<string, MenuItem[]>>((acc, item) => {
    acc[item.category_section] = acc[item.category_section] || [];
    acc[item.category_section].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-mocha hover:text-amberbrand"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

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
            <h1 className="font-serif text-3xl font-bold sm:text-4xl">{restaurant.name}</h1>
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
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-cardlight px-5 py-4">
          <p className="max-w-2xl text-sm text-mocha">{restaurant.description}</p>
          {restaurant.offer_text && (
            <span className="rounded-full bg-amberbrand/15 px-4 py-1.5 text-xs font-bold text-amberbrand">
              {restaurant.offer_text}
            </span>
          )}
        </div>
      </div>

      {/* Menu Sections */}
      <div className="space-y-8">
        {Object.entries(grouped).map(([section, sectionItems]) => (
          <section key={section}>
            <h2 className="mb-4 font-serif text-2xl font-bold text-chocolate">{section}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {sectionItems.map((item) => {
                const qty = getQty(item.id);
                return (
                  <div
                    key={item.id}
                    className="flex gap-4 rounded-3xl border border-softborder bg-white p-4 shadow-card"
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
                        {qty === 0 ? (
                          <button
                            onClick={() => {
                              const ok = addItem(item, restaurant.name);
                              if (!ok) setConflictItem(item);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-4 py-1.5 text-xs font-semibold text-white hover:bg-chocolate"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 rounded-full bg-chocolate px-2 py-1 text-white">
                            <button onClick={() => updateQty(item.id, -1)} className="p-0.5">
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[16px] text-center text-xs font-bold">{qty}</span>
                            <button onClick={() => updateQty(item.id, 1)} className="p-0.5">
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {conflictItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">Start a new cart?</h3>
            <p className="mt-2 text-sm text-mocha">
              Your cart currently has items from another restaurant. Replace it with items from{' '}
              <span className="font-semibold text-chocolate">{restaurant.name}</span>?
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
                  forceReplaceAndAdd(conflictItem, restaurant.name);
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

