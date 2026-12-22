import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Heart, Search, Star } from 'lucide-react';
import { api } from '../lib/api';
import { Restaurant } from '../types';
import { useCart } from '../context/CartContext';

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
];

export function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const { favourites, toggleFavourite } = useCart();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState(params.get('category') || 'all');
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState('recommended');

  useEffect(() => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (category !== 'all') sp.set('category', category);
    if (vegOnly) sp.set('veg_only', 'true');
    sp.set('sort_by', sortBy);

    api
      .get<Restaurant[]>(`/restaurants?${sp.toString()}`)
      .then(setRestaurants)
      .finally(() => setLoading(false));
  }, [q, category, vegOnly, sortBy]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-chocolate">Discover Restaurants</h1>
        <p className="mt-1 text-sm text-mocha">
          Explore handpicked kitchens, cuisines, and dishes near you.
        </p>
      </div>

      {/* Search & Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3 rounded-full border border-softborder bg-white px-4 py-2.5 shadow-card">
          <Search className="h-4 w-4 text-mocha" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setParams(e.target.value ? { q: e.target.value } : {});
            }}
            placeholder="Search by restaurant, cuisine, or area..."
            className="w-full bg-transparent text-sm outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
              vegOnly
                ? 'border-green-600 bg-green-600 text-white'
                : 'border-softborder bg-white text-mocha'
            }`}
          >
            Pure Veg
          </button>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-full border border-softborder bg-white px-4 py-2 text-xs font-semibold text-chocolate outline-none"
          >
            <option value="recommended">Recommended</option>
            <option value="rating">Highest Rated</option>
            <option value="fastest">Fastest Delivery</option>
            <option value="cost_low">Cost: Low to High</option>
            <option value="cost_high">Cost: High to Low</option>
          </select>
        </div>
      </div>

      {/* Category Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold capitalize transition ${
              category === c
                ? 'border-amberbrand bg-amberbrand text-white'
                : 'border-softborder bg-cardlight text-mocha hover:border-amberbrand/50'
            }`}
          >
            {c.replace('-', ' ')}
          </button>
        ))}
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-3xl bg-champagne/40" />
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-3xl border border-softborder bg-cardlight p-12 text-center">
          <p className="font-serif text-xl text-chocolate">No restaurants found</p>
          <p className="mt-1 text-sm text-mocha">Try clearing a filter or searching another dish.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => {
            const isFav = favourites.includes(r.id);
            return (
              <div
                key={r.id}
                className="relative overflow-hidden rounded-3xl border border-softborder bg-white shadow-card transition hover:shadow-soft"
              >
                <Link to={`/restaurant/${r.slug}`}>
                  <img src={r.cover_image} alt={r.name} className="h-44 w-full object-cover" />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold text-chocolate">{r.name}</h3>
                        <p className="text-xs text-mocha">{r.cuisines}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-champagne/70 px-2.5 py-0.5 text-xs font-bold text-chocolate">
                        <Star className="h-3.5 w-3.5 fill-amberbrand text-amberbrand" />
                        {r.rating.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-mocha">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-amberbrand" />
                        {r.delivery_time_min}–{r.delivery_time_max} mins
                      </span>
                      <span>₹{r.cost_for_two} for two</span>
                    </div>
                    {r.offer_text && (
                      <div className="mt-3 rounded-xl bg-cream px-3 py-1.5 text-xs font-semibold text-amberbrand">
                        {r.offer_text}
                      </div>
                    )}
                  </div>
                </Link>
                <button
                  onClick={() => toggleFavourite(r.id)}
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-chocolate/60 text-white"
                >
                  <Heart className={`h-4 w-4 ${isFav ? 'fill-amberbrand text-amberbrand' : ''}`} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

