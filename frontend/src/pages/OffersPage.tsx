import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Sparkles, TicketPercent } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Coupon } from '../types';
import { EmptyState, ErrorBanner } from '../components/ui';

export function OffersPage() {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const loadCoupons = () => {
    setLoading(true);
    setError('');
    api
      .get<Coupon[]>('/coupons')
      .then(setCoupons)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load offers'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(code);
    showToast(`Code ${code} copied — apply at checkout!`, 'success');
    window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="animate-fade-up space-y-7">
      {/* Hero Banner */}
      <section className="overflow-hidden rounded-[30px] border border-softborder bg-gradient-to-br from-[#FBF0D9] via-[#FFF6E5] to-[#F4D9A0]/80 p-6 shadow-soft sm:p-9">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-chocolate px-3.5 py-1 text-xs font-semibold text-champagne">
              <Sparkles className="h-3.5 w-3.5" /> Exclusive Savings
            </span>
            <h1 className="font-serif text-3xl font-bold text-chocolate sm:text-4xl">
              Offers &amp; Coupons
            </h1>
            <p className="max-w-lg text-sm text-mocha">
              Apply verified REVON coupons at checkout for instant savings on your favourite restaurants.
            </p>
          </div>
          <Link to="/discover" className="revon-btn-primary shrink-0">
            Browse Food <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={loadCoupons} />}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-52 animate-pulse rounded-[28px] bg-champagne/40" />
          ))}
        </div>
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={TicketPercent}
          title="No active coupons right now"
          description="Check back soon for weekend specials and restaurant promotions."
          actionLabel="Explore Restaurants"
          actionTo="/discover"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-[28px] border border-softborder bg-white p-6 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-soft"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-champagne/75 text-amberbrand">
                    <TicketPercent className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-cream px-3 py-1 text-xs font-bold text-amberbrand">
                    {c.discount_type === 'FLAT'
                      ? `FLAT ₹${c.discount_value.toFixed(0)} OFF`
                      : `${c.discount_value.toFixed(0)}% OFF`}
                  </span>
                </div>
                <h2 className="mt-4 font-serif text-xl font-bold text-chocolate">{c.title}</h2>
                <p className="mt-1.5 text-sm text-mocha">{c.description}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-medium text-mocha">
                  <span className="rounded-full border border-softborder bg-cream px-2.5 py-0.5">
                    Min order ₹{c.min_order_amount.toFixed(0)}
                  </span>
                  {c.max_discount && c.discount_type === 'PERCENT' && (
                    <span className="rounded-full border border-softborder bg-cream px-2.5 py-0.5">
                      Up to ₹{c.max_discount.toFixed(0)}
                    </span>
                  )}
                  {c.per_user_limit && (
                    <span className="rounded-full border border-softborder bg-cream px-2.5 py-0.5">
                      {c.per_user_limit}× per user
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between rounded-2xl border border-dashed border-amberbrand/70 bg-cream px-4 py-2.5">
                <span className="font-mono text-sm font-bold tracking-wider text-chocolate">
                  {c.code}
                </span>
                <button
                  onClick={() => copyCode(c.code)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-amberbrand shadow-sm transition hover:bg-amberbrand hover:text-white"
                >
                  {copied === c.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === c.code ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
