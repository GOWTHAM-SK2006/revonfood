import React from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';

export const PORTAL_RESTAURANT_SECTIONS = new Set([
  'dashboard',
  'orders',
  'menu',
  'availability',
  'profile',
  'finance',
  'reviews',
  'portal',
]);

/**
 * Determines whether a route belongs to Admin / Restaurant Owner / Delivery Partner portal
 * rather than the customer storefront (preventing collision with /restaurant/:slug).
 */
export function isPortalPath(pathname: string): boolean {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true;
  if (pathname === '/delivery' || pathname.startsWith('/delivery/')) return true;
  if (pathname === '/dashboard') return true;
  if (pathname === '/restaurant') return true;
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'restaurant' && parts[1] && PORTAL_RESTAURANT_SECTIONS.has(parts[1])) {
    return true;
  }
  return false;
}

export function roleHomePath(role: string): string {
  if (role === 'SUPER_ADMIN') return '/admin';
  if (role === 'SUPPORT') return '/admin/support';
  if (role === 'RESTAURANT_OWNER') return '/restaurant/dashboard';
  if (role === 'DELIVERY_PARTNER') return '/delivery';
  return '/';
}

export function fmtInr(value: number | null | undefined, digits = 0): string {
  const num = Number(value || 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function RoleBadge({ role }: { role: string }) {
  const r = (role || '').toUpperCase();
  const styles: Record<string, string> = {
    SUPER_ADMIN: 'bg-[#38251D] text-[#FDD103] border-[#38251D]',
    SUPPORT: 'bg-sky-50 text-sky-700 border-sky-200',
    RESTAURANT_OWNER: 'bg-amber-50 text-amber-800 border-amber-200',
    DELIVERY_PARTNER: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    CUSTOMER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
        styles[r] || 'bg-lightyellow text-chocolate border-brandyellow/50'
      }`}
    >
      {r.replace(/_/g, ' ')}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toUpperCase();
  let cls = 'bg-lightyellow text-chocolate border-brandyellow/60';
  if (
    ['APPROVED', 'VERIFIED', 'DELIVERED', 'PAID', 'PROCESSED', 'COMPLETED', 'RESOLVED', 'ONLINE', 'ACTIVE'].includes(s)
  ) {
    cls = 'bg-emerald-50 text-[#16834A] border-emerald-200';
  } else if (['REJECTED', 'SUSPENDED', 'CANCELLED', 'FAILED', 'CLOSED', 'OFFLINE'].includes(s)) {
    cls = 'bg-red-50 text-[#DC2626] border-red-200';
  } else if (['PENDING', 'PENDING_PAYMENT', 'PLACED', 'OFFERED', 'OPEN'].includes(s)) {
    cls = 'bg-amber-50 text-[#B45309] border-amber-200';
  } else if (
    [
      'PREPARING',
      'CONFIRMED',
      'PROCESSING',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'PICKED_UP',
      'DELIVERY_PARTNER_ASSIGNED',
      'IN_PROGRESS',
      'ASSIGNED',
    ].includes(s)
  ) {
    cls = 'bg-[#FFF3BF] text-[#38251D] border-[#F0C800]/70';
  }
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${cls}`}
    >
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  highlight = false,
  variant = 'default',
  to,
  compact = false,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
  variant?: 'default' | 'hero' | 'gold' | 'alert';
  to?: string;
  compact?: boolean;
}) {
  const mode = highlight ? 'gold' : variant;
  const surface =
    mode === 'hero'
      ? 'border-[#38251D] bg-gradient-to-br from-[#38251D] via-[#452D22] to-[#2B1B14] text-white shadow-[0_14px_30px_-14px_rgba(56,37,29,0.55)]'
      : mode === 'gold'
      ? 'border-[#F0C800] bg-gradient-to-br from-[#FFF9DC] via-[#FFF3BC] to-[#FFE77A]/70 text-chocolate shadow-[0_10px_24px_-14px_rgba(200,150,0,0.45)]'
      : mode === 'alert'
      ? 'border-amber-300 bg-amber-50/80 text-chocolate shadow-card'
      : 'border-revborder bg-white text-chocolate shadow-[0_4px_18px_-10px_rgba(56,37,29,0.12)]';

  const iconBox =
    mode === 'hero'
      ? 'bg-[#FDD103] text-[#38251D] shadow-sm'
      : mode === 'gold'
      ? 'bg-[#FDD103] text-[#38251D] shadow-sm'
      : mode === 'alert'
      ? 'bg-amber-200/80 text-amber-900'
      : 'bg-[#FFF6CE] text-[#38251D] border border-[#F5E49C]/70';

  const content = (
    <div
      className={`group flex h-full flex-col justify-between rounded-2xl border transition-all duration-200 ${surface} ${
        compact ? 'p-4' : 'p-5'
      } ${to ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#FDD103]' : ''}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <span
          className={`text-[11px] font-bold uppercase tracking-[0.06em] ${
            mode === 'hero' ? 'text-[#FFE98A]' : 'text-sectext'
          }`}
        >
          {label}
        </span>
        <span
          className={`flex shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${iconBox} ${
            compact ? 'h-8 w-8' : 'h-10 w-10'
          }`}
        >
          <Icon className={compact ? 'h-4 w-4' : 'h-[19px] w-[19px]'} />
        </span>
      </div>
      <div className={compact ? 'mt-2.5' : 'mt-3.5'}>
        <div
          className={`font-black tabular-nums tracking-[-0.03em] leading-none ${
            compact ? 'text-[22px]' : 'text-[30px]'
          } ${mode === 'hero' ? 'text-white' : 'text-chocolate'}`}
        >
          {value}
        </div>
        <div
          className={`mt-1.5 text-[11.5px] font-medium leading-snug ${
            mode === 'hero' ? 'text-white/75' : 'text-sectext'
          }`}
        >
          {sub || '\u00A0'}
        </div>
      </div>
    </div>
  );

  return to ? <Link to={to} className="block h-full">{content}</Link> : content;
}

export function MiniBarChart({
  title,
  subtitle,
  data,
  valueKey,
  prefix = '',
}: {
  title: string;
  subtitle?: string;
  data: { label: string; [k: string]: number | string }[];
  valueKey: string;
  prefix?: string;
}) {
  const values = data.map((d) => Number(d[valueKey] || 0));
  const maxVal = Math.max(1, ...values);
  const totalVal = values.reduce((acc, v) => acc + v, 0);

  const fmtShortDate = (raw: string) => {
    const parts = raw.split('-');
    if (parts.length !== 2) return raw;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = months[Number(parts[0]) - 1] || parts[0];
    return `${Number(parts[1])} ${m}`;
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-revborder bg-white p-5 shadow-[0_4px_18px_-10px_rgba(56,37,29,0.12)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-black tracking-[-0.015em] text-chocolate">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11.5px] text-sectext">{subtitle}</p>}
        </div>
        <div className="shrink-0 text-right leading-tight">
          <div className="text-sm font-black tabular-nums text-chocolate">
            {prefix}
            {Math.round(totalVal).toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] font-bold text-[#B88600]">
            Peak {prefix}
            {Math.round(maxVal === 1 && totalVal === 0 ? 0 : maxVal).toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      <div className="relative mt-5 flex-1">
        {/* Horizontal dashed reference gridlines */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-6 top-0 flex flex-col justify-between">
          <div className="border-t border-dashed border-revborder/85" />
          <div className="border-t border-dashed border-revborder/85" />
          <div className="border-t border-revborder" />
        </div>

        {/* Bars */}
        <div className="relative z-10 flex h-36 items-end gap-1.5 sm:gap-2">
          {data.map((d, idx) => {
            const val = Number(d[valueKey] || 0);
            const pct = val > 0 ? Math.max(8, Math.round((val / maxVal) * 100)) : 0;
            const showTick = idx === 0 || idx === data.length - 1 || idx === Math.floor(data.length / 2);
            const prettyDate = fmtShortDate(d.label);
            return (
              <div key={d.label} className="group flex h-full flex-1 flex-col items-center">
                <div className="relative flex w-full flex-1 items-end justify-center">
                  {/* Hover tooltip */}
                  <div className="pointer-events-none absolute -top-7 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#38251D] px-2 py-1 text-[10px] font-bold text-[#FDD103] shadow-md group-hover:block">
                    {prettyDate}: {prefix}
                    {val.toLocaleString('en-IN')}
                  </div>
                  {/* Track */}
                  <div className="flex h-full w-full max-w-[20px] items-end overflow-hidden rounded-t-md bg-[#F7F1E2]/70">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        val > 0
                          ? 'bg-gradient-to-t from-[#EBBF00] via-[#FDD103] to-[#FFE875] group-hover:from-[#38251D] group-hover:to-[#5B4632]'
                          : 'bg-transparent'
                      }`}
                    />
                  </div>
                </div>
                <span className="mt-2 h-4 whitespace-nowrap text-[10px] font-semibold tabular-nums text-sectext">
                  {showTick ? prettyDate : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PortalModal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-chocolate/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-[28px] border border-revborder bg-white shadow-soft sm:rounded-[28px]`}
      >
        <div className="flex items-center justify-between border-b border-revborder px-5 py-4">
          <h3 className="text-base font-black text-chocolate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-sectext hover:bg-lightyellow/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-revborder bg-white p-8 text-center">
      <div className="text-sm font-extrabold text-chocolate">{title}</div>
      <p className="mt-1 text-xs text-sectext">{description}</p>
    </div>
  );
}
