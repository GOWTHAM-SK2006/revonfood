import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { itemUnitPrice, useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Coupon, Order } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function CartPage() {
  const navigate = useNavigate();
  const { user, authConfig } = useAuth();
  const { showToast } = useToast();
  const {
    items,
    restaurantId,
    restaurantName,
    deliveryFee,
    packagingFee,
    platformFee,
    deliveryAddress,
    deliveryCoords,
    updateQty,
    clearCart,
    subtotal,
  } = useCart();

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'COD'>(
    authConfig.razorpay_enabled ? 'RAZORPAY' : 'COD'
  );
  const [tip, setTip] = useState(0);
  const [contactPhone, setContactPhone] = useState(user?.phone || '+91 98765 43210');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Coupon[]>('/coupons').then(setCoupons).catch(() => {});
  }, []);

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

  const discount = appliedCoupon?.discount || 0;
  const foodGst = +Math.max(0, (subtotal - discount) * 0.05).toFixed(2);
  const serviceGst = +((deliveryFee + platformFee + packagingFee) * 0.18).toFixed(2);
  const taxes = +(foodGst + serviceGst).toFixed(2);
  const total = +Math.max(
    0,
    subtotal + deliveryFee + packagingFee + platformFee + taxes + tip - discount
  ).toFixed(2);

  const applyCoupon = async (codeOverride?: string) => {
    if (!user) {
      navigate('/account');
      return;
    }
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    setCouponError('');
    try {
      const res = await api.post<{ code: string; discount_amount: number }>('/coupons/validate', {
        code,
        subtotal,
      });
      setCouponInput(res.code);
      setAppliedCoupon({ code: res.code, discount: res.discount_amount });
      showToast(`Coupon ${res.code} applied!`, 'success');
    } catch (e: unknown) {
      setAppliedCoupon(null);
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
          variant_id: c.variant?.id || null,
          addon_ids: (c.addons || []).map((a) => a.id),
          customization: c.customization || null,
        })),
        delivery_address: deliveryAddress,
        delivery_lat: deliveryCoords?.lat || null,
        delivery_lng: deliveryCoords?.lng || null,
        contact_phone: contactPhone,
        payment_method: paymentMethod,
        coupon_code: appliedCoupon?.code || null,
        tip_amount: tip,
        special_instructions: notes || null,
        idempotency_key: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });

      if (paymentMethod === 'COD') {
        clearCart();
        showToast(`Order ${order.order_number} placed!`, 'success');
        navigate(`/orders?track=${order.id}`);
        return;
      }

      // Real Razorpay Checkout flow (NEVER fakes payment success)
      const rzpData = await api.post<{
        key_id: string;
        razorpay_order_id: string;
        amount_paise: number;
        currency: string;
        order_number: string;
      }>('/payments/create-order', { order_id: order.id });

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK. Check your internet connection.');
      }

      const rzp = new window.Razorpay({
        key: rzpData.key_id,
        amount: rzpData.amount_paise,
        currency: rzpData.currency,
        name: 'REVON',
        description: `Order ${rzpData.order_number}`,
        order_id: rzpData.razorpay_order_id,
        prefill: { name: user.full_name, email: user.email, contact: contactPhone },
        theme: { color: '#C8792C' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await api.post('/payments/verify', {
              order_id: order.id,
              ...response,
            });
            clearCart();
            showToast('Payment verified & order confirmed!', 'success');
            navigate(`/orders?track=${order.id}`);
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Payment verification failed');
          }
        },
        modal: {
          ondismiss: () => {
            showToast('Payment cancelled. Your order remains pending payment.', 'info');
            navigate(`/orders?track=${order.id}`);
          },
        },
      });
      rzp.open();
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
          {items.map((c, idx) => (
            <div
              key={`${c.menuItem.id}-${idx}`}
              className="flex items-center gap-4 rounded-2xl border border-softborder bg-white p-3.5 shadow-card"
            >
              <img
                src={c.menuItem.image_url}
                alt={c.menuItem.name}
                className="h-16 w-16 rounded-xl object-cover"
              />
              <div className="flex-1">
                <h3 className="text-sm font-bold text-chocolate">{c.menuItem.name}</h3>
                {(c.variant || (c.addons && c.addons.length > 0)) && (
                  <p className="text-[11px] text-mocha">
                    {[c.variant?.label, ...(c.addons || []).map((a) => `+${a.name}`)]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                <p className="text-xs font-semibold text-chocolate">
                  ₹{(itemUnitPrice(c) * c.quantity).toFixed(0)}
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-softborder bg-cream px-2 py-1 text-chocolate">
                <button onClick={() => updateQty(idx, -1)} className="p-0.5">
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[18px] text-center text-xs font-bold">{c.quantity}</span>
                <button onClick={() => updateQty(idx, 1)} className="p-0.5">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Contact & Tip & Instructions */}
        <div className="grid gap-4 rounded-2xl border border-softborder bg-cardlight p-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-mocha">
              Contact Phone
            </label>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-softborder bg-white px-3 py-2 text-sm outline-none focus:border-amberbrand"
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-mocha">
              Tip Your Delivery Partner
            </label>
            <div className="mt-1.5 flex gap-2">
              {[0, 20, 30, 50].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTip(amt)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
                    tip === amt
                      ? 'border-amberbrand bg-amberbrand text-white'
                      : 'border-softborder bg-white text-mocha'
                  }`}
                >
                  {amt === 0 ? 'None' : `₹${amt}`}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-mocha">
              Delivery / Cooking Instructions
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Less spicy, extra chutney, leave at gate..."
              className="mt-1.5 w-full rounded-xl border border-softborder bg-white p-3 text-sm outline-none focus:border-amberbrand"
            />
          </div>
        </div>
      </div>

      {/* Checkout Summary */}
      <div className="lg:col-span-5">
        <div className="sticky top-24 space-y-5 rounded-3xl border border-softborder bg-white p-6 shadow-soft">
          <h2 className="font-serif text-xl font-bold text-chocolate">Checkout Summary</h2>
          <p className="text-xs text-mocha">Delivering to: <span className="font-semibold text-chocolate">{deliveryAddress}</span></p>

          {/* Coupon Input + Quick Picks */}
          <div>
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-softborder bg-cream px-3">
                <Tag className="h-4 w-4 text-amberbrand" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="w-full bg-transparent py-2.5 text-sm outline-none"
                />
              </div>
              <button
                onClick={() => applyCoupon()}
                className="rounded-xl bg-chocolate px-4 py-2.5 text-xs font-semibold text-cream hover:bg-amberbrand"
              >
                Apply
              </button>
            </div>
            {coupons.length > 0 && !appliedCoupon && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {coupons.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => applyCoupon(c.code)}
                    className="rounded-full border border-dashed border-amberbrand/60 bg-cream px-2.5 py-0.5 text-[10px] font-bold text-chocolate hover:bg-champagne/50"
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            )}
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
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setPaymentMethod('RAZORPAY')}
                className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                  paymentMethod === 'RAZORPAY'
                    ? 'border-amberbrand bg-champagne/50 text-chocolate'
                    : 'border-softborder bg-cream/60 text-mocha'
                }`}
              >
                UPI / Card (Razorpay)
              </button>
              <button
                onClick={() => setPaymentMethod('COD')}
                className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                  paymentMethod === 'COD'
                    ? 'border-amberbrand bg-champagne/50 text-chocolate'
                    : 'border-softborder bg-cream/60 text-mocha'
                }`}
              >
                Cash on Delivery
              </button>
            </div>
            {paymentMethod === 'RAZORPAY' && !authConfig.razorpay_enabled && (
              <div className="mt-2 flex items-start gap-2 rounded-xl border border-amberbrand/40 bg-champagne/30 p-2.5 text-[11px] text-chocolate">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amberbrand" />
                <span>
                  Razorpay keys aren’t configured on this server yet. Set{' '}
                  <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> or use Cash on Delivery.
                </span>
              </div>
            )}
          </div>

          {/* Exact Restaurant-Synced Price Breakdown */}
          <div className="space-y-2 border-t border-softborder pt-4 text-sm">
            <div className="flex justify-between text-mocha">
              <span>Item Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>Restaurant Delivery Fee</span>
              <span>₹{deliveryFee.toFixed(2)}</span>
            </div>
            {packagingFee > 0 && (
              <div className="flex justify-between text-mocha">
                <span>Packaging Charge</span>
                <span>₹{packagingFee.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-mocha">
              <span>Platform Fee</span>
              <span>₹{platformFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>GST (5% food + 18% service)</span>
              <span>₹{taxes.toFixed(2)}</span>
            </div>
            {tip > 0 && (
              <div className="flex justify-between text-mocha">
                <span>Delivery Partner Tip</span>
                <span>₹{tip.toFixed(2)}</span>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between font-semibold text-green-700">
                <span>Coupon Discount</span>
                <span>-₹{discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-softborder pt-3 text-base font-bold text-chocolate">
              <span>To Pay (estimated)</span>
              <span>₹{total.toFixed(2)}</span>
            </div>
            <p className="text-[10px] text-mocha/70">
              Final amount is strictly validated &amp; calculated on the REVON backend.
            </p>
          </div>

          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

          <button
            disabled={placing}
            onClick={placeOrder}
            className="w-full rounded-full bg-amberbrand py-3.5 text-sm font-bold text-white shadow-card transition hover:bg-chocolate disabled:opacity-60"
          >
            {placing
              ? 'Processing...'
              : user
              ? `Place Order • ₹${total.toFixed(0)}`
              : 'Sign In to Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
}
