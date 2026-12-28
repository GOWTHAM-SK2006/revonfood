import React from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Grouped white section card with REVON's Burnt Amber left accent bar,
 * inspired by clean modern mobile account hubs.
 */
export function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[26px] border border-softborder/90 bg-white shadow-card">
      <div className="flex items-center gap-2.5 border-b border-softborder/70 px-5 py-3.5">
        <span aria-hidden="true" className="h-5 w-[3.5px] rounded-full bg-amberbrand" />
        <h2 className="text-[15px] font-bold tracking-[-0.01em] text-chocolate">{title}</h2>
      </div>
      <div className="divide-y divide-softborder/65">{children}</div>
    </section>
  );
}

/**
 * Consistent touch-friendly row inside a SectionCard.
 */
export function MenuRow({
  icon: Icon,
  label,
  value,
  badge,
  danger = false,
  iconColor,
  rightSlot,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string;
  badge?: string;
  danger?: boolean;
  iconColor?: string;
  rightSlot?: React.ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex min-h-[54px] w-full items-center gap-3.5 px-5 py-3 text-left transition-colors duration-150 ${
        onClick ? 'hover:bg-cream/80 active:bg-champagne/25' : ''
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
          danger
            ? 'bg-red-50 text-red-700'
            : iconColor || 'bg-cream text-mocha'
        }`}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span
        className={`flex-1 text-sm font-medium ${
          danger ? 'text-red-700' : 'text-chocolate'
        }`}
      >
        {label}
      </span>
      {badge && (
        <span className="rounded-full bg-amberbrand/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amberbrand">
          {badge}
        </span>
      )}
      {value && <span className="text-xs font-medium text-mocha/80">{value}</span>}
      {rightSlot ?? (onClick && <ChevronRight className="h-4 w-4 shrink-0 text-mocha/45" />)}
    </Tag>
  );
}

/**
 * Accessible tactile toggle switch in REVON Burnt Amber / Soft Cream.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ${
        checked
          ? 'border-amberbrand bg-amberbrand'
          : 'border-softborder bg-cream'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

/**
 * Clean confirmation dialog for Logout and Delete Account actions.
 */
export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/45 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-page-enter w-full max-w-sm rounded-[28px] border border-softborder bg-cardlight p-6 shadow-soft"
      >
        <h3 className="font-serif text-xl font-bold text-chocolate">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-mocha">{description}</p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="revon-btn-outline flex-1 py-2.5 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex-1 rounded-full py-2.5 text-xs font-semibold text-white shadow-sm transition active:scale-95 disabled:opacity-60 ${
              danger ? 'bg-red-700 hover:bg-red-800' : 'bg-amberbrand hover:bg-chocolate'
            }`}
          >
            {busy ? 'Please wait...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
