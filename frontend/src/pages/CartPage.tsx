import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { Order } from '../types';

export function CartPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    items,
    restaurantId,
    restaurantName,
    deliveryAddress,
    updateQty,
    clearCart,
    subtotal,
  } = useCart();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(
    null
  );
  const [couponError, setCouponError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-softborder bg-cardlight p-12 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-champagne/60 text-amberbrand">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h2 className="mt-4 font-serif text-2xl font-bold text-chocolate">Your cart is empty</h2>
        <p className="mt-2 text-sm text-mocha">
          Explore restaurants near you and add your favourite dishes.
        </p>
        <Link
          to="/discover"
          className="mt-6 inline-block rounded-full bg-amberbrand px-6 py-3 text-sm font-semibold text-white hover:bg-chocolate"
        >
          Browse Restaurants
        </Link>
      </div>
    );
  }

  const deliveryFee = 29;
  const platformFee = 12;
  const taxes = +(subtotal * 0.05).toFixed(2);
  const discount = appliedCoupon?.discount || 0;
  const total = Math.max(0, subtotal + deliveryFee + platformFee + taxes - discount);

  const applyCoupon = async () => {
    setCouponError('');
    try {
      const res = await api.post<{ code: string; discount_amount: number }>('/coupons/validate', {
        code: couponInput.trim(),
        subtotal,
      });
      setAppliedCoupon({ code: res.code, discount: res.discount_amount });
    } catch (e: unknown) {
      setCouponError(e instanceof Error ? e.message : 'Invalid coupon');
    }
  };

  const placeOrder = async () => {
    if (!user) {
      navigate('/account');
      return;
    }
    if (!restaurantId) return;
    setPlacing(true);
    setError('');
    try {
      const order = await api.post<Order>('/orders', {
        restaurant_id: restaurantId,
        items: items.map((c) => ({
          menu_item_id: c.menuItem.id,
          quantity: c.quantity,
        })),
        delivery_address: deliveryAddress,
        contact_phone: user.phone || '+91 98765 43210',
        payment_method: paymentMethod,
        coupon_code: appliedCoupon?.code || null,
        special_instructions: notes || null,
      });
      clearCart();
      navigate(`/orders?track=${order.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not place order');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif text-3xl font-bold text-chocolate">Your Cart</h1>
            <p className="text-sm text-mocha">Ordering from {restaurantName}</p>
          </div>
          <button
            onClick={clearCart}
            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        </div>

        <div className="space-y-3">
          {items.map(({ menuItem, quantity }) => (
            <div
              key={menuItem.id}
              className="flex items-center gap-4 rounded-2xl border border-softborder bg-white p-3.5 shadow-card"
            >
              <img
                src={menuItem.image_url}
                alt={menuItem.name}
                className="h-16 w-16 rounded-xl object-cover"
              />
              <div className="flex-1">
                <h3 className="text-sm font-bold text-chocolate">{menuItem.name}</h3>
                <p className="text-xs font-semibold text-mocha">
                  ₹{((menuItem.discount_price ?? menuItem.price) * quantity).toFixed(0)}
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-cream px-2 py-1 text-chocolate border border-softborder">
                <button onClick={() => updateQty(menuItem.id, -1)} className="p-0.5">
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[18px] text-center text-xs font-bold">{quantity}</span>
                <button onClick={() => updateQty(menuItem.id, 1)} className="p-0.5">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-softborder bg-cardlight p-4">
          <label className="text-xs font-semibold uppercase tracking-wide text-mocha">
            Special Instructions
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Less spicy, extra chutney, no cutlery..."
            className="mt-2 w-full rounded-xl border border-softborder bg-white p-3 text-sm outline-none focus:border-amberbrand"
          />
        </div>
      </div>

      {/* Checkout Summary */}
      <div className="lg:col-span-5">
        <div className="sticky top-24 space-y-5 rounded-3xl border border-softborder bg-white p-6 shadow-soft">
          <h2 className="font-serif text-xl font-bold text-chocolate">Checkout Summary</h2>

          {/* Coupon */}
          <div>
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-softborder bg-cream px-3">
                <Tag className="h-4 w-4 text-amberbrand" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Try REVON40 or WELCOME75"
                  className="w-full bg-transparent py-2.5 text-sm outline-none"
                />
              </div>
              <button
                onClick={applyCoupon}
                className="rounded-xl bg-chocolate px-4 py-2.5 text-xs font-semibold text-cream hover:bg-amberbrand"
              >
                Apply
              </button>
            </div>
            {couponError && <p className="mt-1.5 text-xs text-red-600">{couponError}</p>}
            {appliedCoupon && (
              <p className="mt-1.5 text-xs font-semibold text-green-700">
                Coupon {appliedCoupon.code} applied! You save ₹{appliedCoupon.discount.toFixed(0)}.
              </p>
            )}
          </div>

          {/* Payment Method */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mocha">
              Payment Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              {['UPI', 'CARD', 'COD'].map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    paymentMethod === m
                      ? 'border-amberbrand bg-champagne/50 text-chocolate'
                      : 'border-softborder bg-cream/60 text-mocha'
                  }`}
                >
                  {m === 'COD' ? 'Cash on Delivery' : m}
                </button>
              ))}
            </div>
          </div>

          {/* Price Breakdown */}
          <div className="space-y-2 border-t border-softborder pt-4 text-sm">
            <div className="flex justify-between text-mocha">
              <span>Item Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>Delivery Fee</span>
              <span>₹{deliveryFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>Platform Fee</span>
              <span>₹{platformFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>Taxes (GST 5%)</span>
              <span>₹{taxes.toFixed(2)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between font-semibold text-green-700">
                <span>Coupon Discount</span>
                <span>-₹{discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-softborder pt-3 text-base font-bold text-chocolate">
              <span>To Pay</span>
              <span>₹{total.toFixed(2)}</span>
            </div>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          <button
            disabled={placing}
            onClick={placeOrder}
            className="w-full rounded-full bg-amberbrand py-3.5 text-sm font-bold text-white shadow-card transition hover:bg-chocolate disabled:opacity-60"
          >
            {placing
              ? 'Placing Order...'
              : user
              ? `Place Order • ₹${total.toFixed(0)}`
              : 'Sign In to Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
}

