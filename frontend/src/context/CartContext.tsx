import React, { createContext, useContext, useState } from 'react';
import { CartItem, MenuItem } from '../types';

interface CartContextValue {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  deliveryAddress: string;
  setDeliveryAddress: (addr: string) => void;
  favourites: string[];
  toggleFavourite: (id: string) => void;
  addItem: (item: MenuItem, restaurantName?: string) => boolean;
  forceReplaceAndAdd: (item: MenuItem, restaurantName?: string) => void;
  updateQty: (menuItemId: string, delta: number) => void;
  clearCart: () => void;
  totalCount: number;
  subtotal: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [deliveryAddress, setDeliveryAddress] = useState('Chennai, Tambaram');
  const [favourites, setFavourites] = useState<string[]>([]);

  const toggleFavourite = (id: string) => {
    setFavourites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const addItem = (item: MenuItem, rName?: string): boolean => {
    if (restaurantId && restaurantId !== item.restaurant_id && items.length > 0) {
      return false; // Signal conflict: one cart = one restaurant
    }
    setRestaurantId(item.restaurant_id);
    if (rName || item.restaurant_name) setRestaurantName(rName || item.restaurant_name);
    setItems((prev) => {
      const idx = prev.findIndex((c) => c.menuItem.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { menuItem: item, quantity: 1 }];
    });
    return true;
  };

  const forceReplaceAndAdd = (item: MenuItem, rName?: string) => {
    setRestaurantId(item.restaurant_id);
    setRestaurantName(rName || item.restaurant_name || 'Restaurant');
    setItems([{ menuItem: item, quantity: 1 }]);
  };

  const updateQty = (menuItemId: string, delta: number) => {
    setItems((prev) => {
      const next = prev
        .map((c) =>
          c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0);
      if (next.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
      }
      return next;
    });
  };

  const clearCart = () => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
  };

  const totalCount = items.reduce((acc, c) => acc + c.quantity, 0);
  const subtotal = items.reduce(
    (acc, c) => acc + (c.menuItem.discount_price ?? c.menuItem.price) * c.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        restaurantId,
        restaurantName,
        deliveryAddress,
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

