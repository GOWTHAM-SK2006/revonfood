import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../lib/api';
import { MenuItem, Restaurant } from '../types';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import {
  EmptyState,
  ErrorBanner,
  FoodCard,
  RestaurantCard,
  RestaurantSkeletonGrid,
} from '../components/ui';

const CATEGORIES = [
  'all',
  'biryani',
  'burgers',
  'pizza',
  'south-indian',
  'north-indian',
  'chinese',
  'desserts',
  'beverages',
  'healthy',
];

export function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const {
    favourites,
    toggleFavourite,
    deliveryCoords,
    deliveryAddress,
    addItem,
    forceReplaceAndAdd,
  } = useCart();
  const { showToast } = useToast();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [dishes, setDishes] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState(params.get('category') || 'all');
  const [vegOnly, setVegOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [minRating, setMinRating] = useState<string>('');
  const [sortBy, setSortBy] = useState(params.get('sort_by') || 'recommended');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const fetchResults = () => {
    setLoading(true);
    setError('');
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (category !== 'all') sp.set('category', category);
    if (vegOnly) sp.set('veg_only', 'true');
    if (openOnly) sp.set('open_only', 'true');
    if (minRating) sp.set('min_rating', minRating);
    sp.set('sort_by', sortBy);
    if (deliveryCoords) {
      sp.set('lat', String(deliveryCoords.lat));
      sp.set('lng', String(deliveryCoords.lng));
    }

    const jobs: Promise<void>[] = [
      api.get<Restaurant[]>(`/restaurants?${sp.toString()}`).then(setRestaurants),
    ];
    if (q.trim()) {
      jobs.push(
        api
          .get<{ dishes: MenuItem[] }>(`/search?q=${encodeURIComponent(q.trim())}`)
          .then((res) => setDishes(res.dishes))
          .catch(() => setDishes([]))
      );
    } else {
      setDishes([]);
    }
    Promise.all(jobs)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Search failed'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchResults();
  }, [q, category, vegOnly, openOnly, minRating, sortBy, deliveryCoords?.lat, deliveryCoords?.lng, deliveryAddress]);

  const activeFilterCount = Number(vegOnly) + Number(openOnly) + Number(Boolean(minRating));

  const resetFilters = () => {
    setQ('');
    setCategory('all');
    setVegOnly(false);
    setOpenOnly(false);
    setMinRating('');
    setSortBy('recommended');
    setParams({});
  };

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-chocolate sm:text-4xl">
          Discover Restaurants &amp; Dishes
        </h1>
        <p className="mt-1 text-sm text-mocha">
          Explore curated kitchens, cuisines, and live dish availability near you.
        </p>
      </div>

      {/* Search & Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3 rounded-full border border-softborder bg-white px-5 py-3 shadow-card transition focus-within:border-amberbrand focus-within:ring-2 focus-within:ring-champagne/60">
          <Search className="h-4 w-4 shrink-0 text-amberbrand" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setParams(e.target.value ? { q: e.target.value } : {});
            }}
            placeholder="Search by restaurant, dish, cuisine, or area..."
            className="w-full bg-transparent text-sm outline-none"
          />
          {q && (
            <button onClick={() => { setQ(''); setParams({}); }} aria-label="Clear search">
              <X className="h-4 w-4 text-mocha/60 hover:text-chocolate" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterSheetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-softborder bg-white px-4 py-2.5 text-xs font-semibold text-chocolate shadow-card transition hover:border-amberbrand sm:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-amberbrand" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>

          <div className="hidden items-center gap-2 sm:flex">
            <button
              onClick={() => setVegOnly((v) => !v)}
              className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition ${
                vegOnly
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-softborder bg-white text-mocha hover:border-emerald-700/50'
              }`}
            >
              Pure Veg
            </button>
            <button
              onClick={() => setOpenOnly((v) => !v)}
              className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition ${
                openOnly
                  ? 'border-amberbrand bg-amberbrand text-white'
                  : 'border-softborder bg-white text-mocha hover:border-amberbrand'
              }`}
            >
              Open Now
            </button>
            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="rounded-full border border-softborder bg-white px-4 py-2.5 text-xs font-semibold text-chocolate outline-none"
            >
              <option value="">Any Rating</option>
              <option value="4.5">4.5★ &amp; above</option>
              <option value="4.0">4.0★ &amp; above</option>
            </select>
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-full border border-softborder bg-white px-4 py-2.5 text-xs font-semibold text-chocolate shadow-card outline-none"
          >
            <option value="recommended">Recommended</option>
            <option value="rating">Highest Rated</option>
            <option value="fastest">Fastest Delivery</option>
            <option value="cost_low">Cost: Low to High</option>
            <option value="cost_high">Cost: High to Low</option>
          </select>
        </div>
      </div>

      {/* Category Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold capitalize transition active:scale-95 ${
              category === c
                ? 'border-amberbrand bg-amberbrand text-white shadow-sm'
                : 'border-softborder bg-white text-mocha hover:border-amberbrand/50'
            }`}
          >
            {c.replace('-', ' ')}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchResults} />}

      {loading ? (
        <RestaurantSkeletonGrid count={6} />
      ) : (
        <>
          {dishes.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-chocolate">
                Matching Dishes ({dishes.length})
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {dishes.map((d) => (
                  <FoodCard
                    key={d.id}
                    item={d}
                    onAdd={(item) => {
                      if (!addItem(item, item.restaurant_name)) {
                        forceReplaceAndAdd(item, item.restaurant_name);
                        showToast(`Started new cart from ${item.restaurant_name}`, 'info');
                      } else {
                        showToast(`${item.name} added to cart`, 'success');
                      }
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-bold text-chocolate">
                Restaurants ({restaurants.length})
              </h2>
              {(activeFilterCount > 0 || category !== 'all' || q) && (
                <button
                  onClick={resetFilters}
                  className="text-xs font-semibold text-amberbrand hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>

            {restaurants.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No restaurants match"
                description="Try clearing a filter or searching another cuisine or dish."
                actionLabel="Reset Filters"
                onAction={resetFilters}
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {restaurants.map((r) => (
                  <RestaurantCard
                    key={r.id}
                    restaurant={r}
                    isFavourite={favourites.includes(r.id)}
                    onToggleFavourite={toggleFavourite}
                    variant="detailed"
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Mobile Filter Bottom Sheet */}
      {filterSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-chocolate/45 backdrop-blur-sm sm:hidden"
          onClick={() => setFilterSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[30px] border-t border-softborder bg-cardlight p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-soft"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-chocolate">Filters</h3>
              <button onClick={() => setFilterSheetOpen(false)}>
                <X className="h-5 w-5 text-mocha" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setVegOnly((v) => !v)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                    vegOnly ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-softborder bg-white text-mocha'
                  }`}
                >
                  Pure Veg Only
                </button>
                <button
                  onClick={() => setOpenOnly((v) => !v)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                    openOnly ? 'border-amberbrand bg-amberbrand text-white' : 'border-softborder bg-white text-mocha'
                  }`}
                >
                  Open Now
                </button>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mocha">
                  Minimum Rating
                </p>
                <div className="flex gap-2">
                  {[
                    ['', 'Any'],
                    ['4.0', '4.0★+'],
                    ['4.5', '4.5★+'],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => setMinRating(val)}
                      className={`flex-1 rounded-full border py-2 text-xs font-semibold ${
                        minRating === val
                          ? 'border-amberbrand bg-champagne/70 text-chocolate'
                          : 'border-softborder bg-white text-mocha'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => {
                    resetFilters();
                    setFilterSheetOpen(false);
                  }}
                  className="revon-btn-outline flex-1"
                >
                  Reset
                </button>
                <button
                  onClick={() => setFilterSheetOpen(false)}
                  className="revon-btn-primary flex-1"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
