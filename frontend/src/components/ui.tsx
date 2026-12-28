import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Clock, Heart, Plus, RefreshCw, Star } from 'lucide-react';
import { MenuItem, Restaurant } from '../types';

export function optimizeImageUrl(url: string, width = 960): string {
  if (!url) return '';
  if (url.includes('images.unsplash.com')) {
    const clean = url.split('?')[0];
    return `${clean}?auto=format&fit=crop&w=${width}&q=84`;
  }
  return url;
}

/**
 * Generates crisp 1x/2x/4K-retina srcSet for Unsplash food photography
 * so mobile downloads lean assets while 4K monitors render razor-sharp detail.
 */
export function responsiveImgProps(
  url: string,
  widths: [number, number, number] = [480, 960, 1440],
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'
): { src: string; srcSet?: string; sizes?: string } {
  if (!url || !url.includes('images.unsplash.com')) return { src: url };
  const clean = url.split('?')[0];
  return {
    src: `${clean}?auto=format&fit=crop&w=${widths[1]}&q=84`,
    srcSet: widths.map((w) => `${clean}?auto=format&fit=crop&w=${w}&q=84 ${w}w`).join(', '),
    sizes,
  };
}

export function VegBadge({ isVeg, size = 'md' }: { isVeg: boolean; size?: 'sm' | 'md' }) {
  const outer = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
  const dot = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5';
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex shrink-0 items-center justify-center rounded-[5px] border bg-white/95 shadow-sm ${outer} ${
        isVeg ? 'border-emerald-700' : 'border-red-700'
      }`}
    >
      <span className={`rounded-full ${dot} ${isVeg ? 'bg-emerald-700' : 'bg-red-700'}`} />
    </span>
  );
}

export function RatingBadge({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-champagne px-2.5 py-0.5 text-xs font-bold tabular-nums text-chocolate shadow-[0_2px_8px_-2px_rgba(56,37,29,0.22),inset_0_1px_0_rgba(255,255,255,0.7)]">
      <Star className="h-3 w-3 fill-amberbrand text-amberbrand" />
      <span>{rating.toFixed(1)}</span>
      {typeof count === 'number' && <span className="font-medium text-mocha">({count})</span>}
    </span>
  );
}

function HeartButton({
  active,
  onClick,
  light = false,
}: {
  active: boolean;
  onClick: () => void;
  light?: boolean;
}) {
  const [popping, setPopping] = useState(false);

  return (
    <button
      onClick={() => {
        setPopping(false);
        requestAnimationFrame(() => setPopping(true));
        onClick();
      }}
      onAnimationEnd={() => setPopping(false)}
      aria-label={active ? 'Remove from favourites' : 'Save to favourites'}
      className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full shadow-sm backdrop-blur-md transition-[transform,background-color] duration-200 active:scale-90 ${
        light
          ? 'border border-white/70 bg-white/90 text-mocha hover:bg-white'
          : 'border border-white/25 bg-chocolate/50 text-white hover:bg-chocolate/75'
      }`}
    >
      <Heart
        className={`h-4 w-4 transition-colors duration-200 ${
          active ? 'fill-amberbrand text-amberbrand' : ''
        } ${popping ? 'animate-heart-pop' : ''}`}
      />
    </button>
  );
}

export function SectionHeading({
  title,
  subtitle,
  actionLabel,
  actionTo,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-serif text-[1.48rem] font-bold leading-tight tracking-[-0.015em] text-chocolate sm:text-[1.78rem]">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-mocha/85 sm:text-sm">{subtitle}</p>}
      </div>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="group inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-amberbrand transition hover:bg-champagne/45 hover:text-chocolate sm:text-sm"
        >
          {actionLabel}
          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

export function RestaurantCard({
  restaurant,
  isFavourite,
  onToggleFavourite,
  variant = 'overlay',
}: {
  restaurant: Restaurant;
  isFavourite: boolean;
  onToggleFavourite: (id: string) => void;
  variant?: 'overlay' | 'detailed';
}) {
  const imgProps = responsiveImgProps(
    restaurant.cover_image,
    [520, 920, 1440],
    '(max-width: 640px) 96vw, (max-width: 1024px) 48vw, 33vw'
  );

  if (variant === 'overlay') {
    return (
      <div className="group relative overflow-hidden rounded-[26px] border border-softborder/90 bg-white shadow-card transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-soft">
        <Link to={`/restaurant/${restaurant.slug}`} className="block">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-champagne/30">
            <img
              {...imgProps}
              alt={restaurant.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-chocolate/92 via-chocolate/32 to-transparent" />
            {restaurant.offer_text && restaurant.is_open && (
              <span className="absolute left-3 top-3 rounded-full bg-amberbrand px-2.5 py-1 text-[10px] font-bold tracking-wide text-white shadow-[0_6px_14px_-6px_rgba(200,121,44,0.8)]">
                {restaurant.offer_text}
              </span>
            )}
            {!restaurant.is_open && (
              <span className="absolute left-3 top-3 rounded-full bg-chocolate/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-champagne">
                Closed
              </span>
            )}
            <div className="absolute bottom-3.5 left-3.5 right-3.5 text-white">
              <h3 className="truncate text-lg font-bold leading-tight tracking-[-0.01em]">
                {restaurant.name}
              </h3>
              <p className="mt-0.5 truncate text-xs text-champagne/95">{restaurant.cuisines}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                <RatingBadge rating={restaurant.rating} />
                <span className="inline-flex items-center gap-1 rounded-full bg-chocolate/65 px-2.5 py-0.5 text-cream backdrop-blur-sm">
                  <Clock className="h-3 w-3" />
                  {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
                </span>
                <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-cream backdrop-blur-sm">
                  ₹{restaurant.delivery_fee} delivery
                </span>
              </div>
            </div>
          </div>
        </Link>
        <HeartButton active={isFavourite} onClick={() => onToggleFavourite(restaurant.id)} />
      </div>
    );
  }

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-[26px] border border-softborder/90 bg-white shadow-card transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-soft">
      <Link to={`/restaurant/${restaurant.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-champagne/30">
          <img
            {...imgProps}
            alt={restaurant.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-chocolate/65 to-transparent" />
          {restaurant.offer_text && restaurant.is_open && (
            <span className="absolute bottom-2.5 left-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-amberbrand shadow-sm">
              {restaurant.offer_text}
            </span>
          )}
          {!restaurant.is_open && (
            <div className="absolute inset-0 flex items-center justify-center bg-chocolate/45 backdrop-blur-[1px]">
              <span className="rounded-full bg-white px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-chocolate">
                Currently Closed
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold tracking-[-0.01em] text-chocolate">
                {restaurant.name}
              </h3>
              <p className="truncate text-xs text-mocha">{restaurant.cuisines}</p>
            </div>
            <RatingBadge rating={restaurant.rating} />
          </div>
          <div className="mt-auto flex items-center justify-between border-t border-softborder/70 pt-3 text-xs tabular-nums text-mocha">
            <span className="inline-flex items-center gap-1 font-medium">
              <Clock className="h-3.5 w-3.5 text-amberbrand" />
              {restaurant.delivery_time_min}–{restaurant.delivery_time_max} mins
              {typeof restaurant.distance_km === 'number' && ` • ${restaurant.distance_km.toFixed(1)} km`}
            </span>
            <span className="font-semibold text-chocolate">₹{restaurant.delivery_fee} fee</span>
          </div>
        </div>
      </Link>
      <HeartButton
        active={isFavourite}
        onClick={() => onToggleFavourite(restaurant.id)}
        light
      />
    </div>
  );
}

export function FoodCard({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem) => void }) {
  const hasDiscount = item.discount_price !== null && item.discount_price !== undefined;
  const price = hasDiscount ? item.discount_price! : item.price;
  const discountPct = hasDiscount
    ? Math.round(((item.price - item.discount_price!) / item.price) * 100)
    : 0;
  const hasOptions = Boolean(item.variants?.length || item.addons?.length);
  const imgProps = responsiveImgProps(
    item.image_url,
    [400, 680, 1080],
    '(max-width: 640px) 92vw, (max-width: 1024px) 48vw, 25vw'
  );

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-softborder/90 bg-white shadow-card transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-soft">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-champagne/30">
        <img
          {...imgProps}
          alt={item.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
        />
        <div className="absolute left-2.5 top-2.5">
          <VegBadge isVeg={item.is_veg} />
        </div>
        {discountPct > 0 && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-amberbrand px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-sm">
            {discountPct}% OFF
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 text-sm font-bold text-chocolate">{item.name}</h3>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold tabular-nums text-mocha">
            <Star className="h-3 w-3 fill-amberbrand text-amberbrand" />
            {item.rating.toFixed(1)}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-mocha/85">{item.restaurant_name}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-sm font-bold text-chocolate">₹{price.toFixed(0)}</span>
            {hasDiscount && (
              <span className="text-xs text-mocha/55 line-through">₹{item.price.toFixed(0)}</span>
            )}
          </div>
          <button
            onClick={() => onAdd(item)}
            className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-[transform,background-color] duration-200 hover:bg-chocolate active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            {hasOptions ? 'Customize' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mx-auto max-w-md rounded-[28px] border border-softborder bg-white p-10 text-center shadow-card">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-champagne/65 text-amberbrand shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
        <Icon className="h-8 w-8" />
      </div>
      <h2 className="mt-4 font-serif text-2xl font-bold text-chocolate">{title}</h2>
      <p className="mt-2 text-sm text-mocha">{description}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="revon-btn-primary mt-6">
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button onClick={onAction} className="revon-btn-primary mt-6">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-900">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-800 transition hover:bg-red-100"
        >
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      )}
    </div>
  );
}

export function RestaurantSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-[26px] border border-softborder bg-white shadow-card"
        >
          <div className="revon-shimmer aspect-[16/10]" />
          <div className="space-y-2.5 p-4">
            <div className="revon-shimmer h-4 w-2/3 rounded-full" />
            <div className="revon-shimmer h-3 w-1/2 rounded-full" />
            <div className="revon-shimmer h-3 w-full rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
