import React from 'react';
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

export function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toUpperCase();
  let cls = 'bg-lightyellow text-chocolate border-brandyellow/50';
  if (['APPROVED', 'VERIFIED', 'DELIVERED', 'PAID', 'PROCESSED', 'COMPLETED', 'RESOLVED', 'ONLINE', 'ACTIVE'].includes(s)) {
    cls = 'bg-emerald-50 text-[#16834A] border-emerald-200';
  } else if (['REJECTED', 'SUSPENDED', 'CANCELLED', 'FAILED', 'CLOSED', 'OFFLINE'].includes(s)) {
    cls = 'bg-red-50 text-[#DC2626] border-red-200';
  } else if (['PENDING', 'PENDING_PAYMENT', 'PLACED', 'OFFERED', 'OPEN'].includes(s)) {
    cls = 'bg-amber-50 text-[#B45309] border-amber-200';
  } else if (['PREPARING', 'CONFIRMED', 'PROCESSING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'PICKED_UP', 'DELIVERY_PARTNER_ASSIGNED', 'IN_PROGRESS', 'ASSIGNED'].includes(s)) {
    cls = 'bg-[#FFF2B8] text-[#38251D] border-[#FDD103]';
  }
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${cls}`}>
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
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-card transition hover:-translate-y-0.5 ${
        highlight
          ? 'border-[#FDD103] bg-gradient-to-br from-[#FFF9DC] to-[#FFF2B8]'
          : 'border-revborder bg-white'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-sectext">{label}</span>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            highlight ? 'bg-[#FDD103] text-chocolate' : 'bg-lightyellow/70 text-chocolate'
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-2 text-2xl font-black tabular-nums tracking-tight text-chocolate">
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] font-medium text-sectext">{sub}</div>}
    </div>
  );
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
  const maxVal = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)));
  return (
    <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-chocolate">{title}</h3>
          {subtitle && <p className="text-[11px] text-sectext">{subtitle}</p>}
        </div>
        <span className="text-xs font-extrabold text-[#B88600]">
          Peak: {prefix}
          {maxVal.toLocaleString('en-IN')}
        </span>
      </div>
      <div className="mt-4 flex h-36 items-end gap-1.5 sm:gap-2">
        {data.map((d) => {
          const val = Number(d[valueKey] || 0);
          const pct = Math.max(4, Math.round((val / maxVal) * 100));
          return (
            <div key={d.label} className="group flex flex-1 flex-col items-center gap-1">
              <div className="relative flex h-28 w-full items-end">
                <div
                  title={`${d.label}: ${prefix}${val.toLocaleString('en-IN')}`}
                  style={{ height: `${pct}%` }}
                  className="w-full rounded-t-lg bg-gradient-to-t from-[#FDD103] to-[#FFE875] transition-all duration-300 group-hover:from-[#38251D] group-hover:to-[#5B4632]"
                />
              </div>
              <span className="hidden text-[9px] font-semibold text-sectext sm:block">{d.label}</span>
            </div>
          );
        })}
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

