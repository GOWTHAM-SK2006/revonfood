import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Addon, CartItem, FoodVariant, MenuItem, Restaurant } from '../types';
import { useAuth } from './AuthContext';

interface PersistedCart {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  deliveryFee: number;
  packagingFee: number;
  platformFee: number;
}

interface CartContextValue {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  deliveryFee: number;
  packagingFee: number;
  platformFee: number;
  deliveryAddress: string;
  deliveryCoords: { lat: number; lng: number } | null;
  setDeliveryAddress: (addr: string, coords?: { lat: number; lng: number } | null) => void;
  favourites: string[];
  toggleFavourite: (id: string) => void;
  addItem: (
    item: MenuItem,
    restaurant?: Partial<Restaurant> | string,
    opts?: { variant?: FoodVariant | null; addons?: Addon[]; customization?: string }
  ) => boolean;
  forceReplaceAndAdd: (
    item: MenuItem,
    restaurant?: Partial<Restaurant> | string,
    opts?: { variant?: FoodVariant | null; addons?: Addon[]; customization?: string }
  ) => void;
  updateQty: (idx: number, delta: number) => void;
  clearCart: () => void;
  totalCount: number;
  subtotal: number;
}

const STORAGE_KEY = 'revon_cart_v2';
const ADDR_KEY = 'revon_address_v2';
const FAV_KEY = 'revon_favourites_v2';

const CartContext = createContext<CartContextValue | null>(null);

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function itemUnitPrice(c: CartItem): number {
  const base = c.menuItem.discount_price ?? c.menuItem.price;
  const variantDelta = c.variant?.price_delta || 0;
  const addonsSum = (c.addons || []).reduce((acc, a) => acc + a.price, 0);
  return base + variantDelta + addonsSum;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const initialCart = loadJson<PersistedCart>(STORAGE_KEY, {
    items: [],
    restaurantId: null,
    restaurantName: null,
    deliveryFee: 0,
    packagingFee: 0,
    platformFee: 12,
  });

  const [items, setItems] = useState<CartItem[]>(initialCart.items);
  const [restaurantId, setRestaurantId] = useState<string | null>(initialCart.restaurantId);
  const [restaurantName, setRestaurantName] = useState<string | null>(initialCart.restaurantName);
  const [deliveryFee, setDeliveryFee] = useState<number>(initialCart.deliveryFee);
  const [packagingFee, setPackagingFee] = useState<number>(initialCart.packagingFee);
  const [platformFee, setPlatformFee] = useState<number>(initialCart.platformFee);

  const savedAddr = loadJson<{ text: string; coords: { lat: number; lng: number } | null }>(
    ADDR_KEY,
    { text: 'Chennai, Tambaram', coords: { lat: 12.9249, lng: 80.1275 } }
  );
  const [deliveryAddress, setDeliveryAddressState] = useState(savedAddr.text);
  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lng: number } | null>(
    savedAddr.coords
  );
  const [favourites, setFavourites] = useState<string[]>(loadJson<string[]>(FAV_KEY, []));

  // Persist cart & address locally across page refreshes
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ items, restaurantId, restaurantName, deliveryFee, packagingFee, platformFee })
    );
  }, [items, restaurantId, restaurantName, deliveryFee, packagingFee, platformFee]);

  useEffect(() => {
    localStorage.setItem(ADDR_KEY, JSON.stringify({ text: deliveryAddress, coords: deliveryCoords }));
  }, [deliveryAddress, deliveryCoords]);

  useEffect(() => {
    localStorage.setItem(FAV_KEY, JSON.stringify(favourites));
  }, [favourites]);

  // Sync favourites from backend when signed in
  useEffect(() => {
    if (!user) return;
    api
      .get<{ restaurant_ids: string[] }>('/favourites')
      .then((res) => setFavourites(res.restaurant_ids))
      .catch(() => {});
  }, [user]);

  // Refresh real delivery & packaging fees whenever restaurantId changes
  useEffect(() => {
    if (!restaurantId) return;
    api
      .get<Restaurant>(`/restaurants/${restaurantId}`)
      .then((r) => {
        setDeliveryFee(r.delivery_fee);
        setPackagingFee(r.packaging_fee || 0);
        if (typeof r.platform_fee === 'number') setPlatformFee(r.platform_fee);
      })
      .catch(() => {});
  }, [restaurantId]);

  const setDeliveryAddress = (addr: string, coords: { lat: number; lng: number } | null = null) => {
    setDeliveryAddressState(addr);
    if (coords !== undefined) setDeliveryCoords(coords);
  };

  const toggleFavourite = (id: string) => {
    setFavourites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (user) {
      api.post(`/favourites/${id}`, {}).catch(() => {});
    }
  };

  const applyRestaurantMeta = (item: MenuItem, rest?: Partial<Restaurant> | string) => {
    setRestaurantId(item.restaurant_id);
    if (typeof rest === 'string') {
      setRestaurantName(rest);
    } else if (rest) {
      if (rest.name) setRestaurantName(rest.name);
      if (typeof rest.delivery_fee === 'number') setDeliveryFee(rest.delivery_fee);
      if (typeof rest.packaging_fee === 'number') setPackagingFee(rest.packaging_fee);
      if (typeof rest.platform_fee === 'number') setPlatformFee(rest.platform_fee);
    } else if (item.restaurant_name) {
      setRestaurantName(item.restaurant_name);
    }
  };

  const lineKey = (item: MenuItem, variant?: FoodVariant | null, addons?: Addon[]) =>
    `${item.id}|${variant?.id || ''}|${(addons || []).map((a) => a.id).sort().join(',')}`;

  const addItem = (
    item: MenuItem,
    rest?: Partial<Restaurant> | string,
    opts?: { variant?: FoodVariant | null; addons?: Addon[]; customization?: string }
  ): boolean => {
    if (restaurantId && restaurantId !== item.restaurant_id && items.length > 0) {
      return false;
    }
    applyRestaurantMeta(item, rest);
    const key = lineKey(item, opts?.variant, opts?.addons);
    setItems((prev) => {
      const idx = prev.findIndex((c) => lineKey(c.menuItem, c.variant, c.addons) === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(50, next[idx].quantity + 1) };
        return next;
      }
      return [
        ...prev,
        {
          menuItem: item,
          quantity: 1,
          variant: opts?.variant || null,
          addons: opts?.addons || [],
          customization: opts?.customization,
        },
      ];
    });
    return true;
  };

  const forceReplaceAndAdd = (
    item: MenuItem,
    rest?: Partial<Restaurant> | string,
    opts?: { variant?: FoodVariant | null; addons?: Addon[]; customization?: string }
  ) => {
    applyRestaurantMeta(item, rest);
    setItems([
      {
        menuItem: item,
        quantity: 1,
        variant: opts?.variant || null,
        addons: opts?.addons || [],
        customization: opts?.customization,
      },
    ]);
  };

  const updateQty = (idx: number, delta: number) => {
    setItems((prev) => {
      const next = prev
        .map((c, i) => (i === idx ? { ...c, quantity: Math.min(50, c.quantity + delta) } : c))
        .filter((c) => c.quantity > 0);
      if (next.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
        setDeliveryFee(0);
        setPackagingFee(0);
      }
      return next;
    });
  };

  const clearCart = () => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
    setDeliveryFee(0);
    setPackagingFee(0);
  };

  const totalCount = items.reduce((acc, c) => acc + c.quantity, 0);
  const subtotal = items.reduce((acc, c) => acc + itemUnitPrice(c) * c.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        restaurantId,
        restaurantName,
        deliveryFee,
        packagingFee,
        platformFee,
        deliveryAddress,
        deliveryCoords,
        setDeliveryAddress,
        favourites,
        toggleFavourite,
        addItem,
        forceReplaceAndAdd,
        updateQty,
        clearCart,
        totalCount,
        subtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
