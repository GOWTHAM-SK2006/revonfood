import { useEffect, useState } from 'react';
import { Copy, Check, TicketPercent } from 'lucide-react';
import { api } from '../lib/api';
import { Coupon } from '../types';

export function OffersPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    api.get<Coupon[]>('/coupons').then(setCoupons);
  }, []);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-chocolate">Exclusive Offers</h1>
        <p className="text-sm text-mocha">Apply these coupons at checkout for instant savings.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {coupons.map((c) => (
          <div
            key={c.id}
            className="flex flex-col justify-between rounded-3xl border border-softborder bg-gradient-to-br from-white to-[#FFF4E2] p-6 shadow-card"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-champagne/70 text-amberbrand">
                <TicketPercent className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-serif text-xl font-bold text-chocolate">{c.title}</h3>
              <p className="mt-1.5 text-sm text-mocha">{c.description}</p>
            </div>
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-dashed border-amberbrand/60 bg-cream px-4 py-2.5">
              <span className="font-mono text-sm font-bold tracking-wider text-chocolate">
                {c.code}
              </span>
              <button
                onClick={() => copyCode(c.code)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amberbrand"
              >
                {copied === c.code ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied === c.code ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

