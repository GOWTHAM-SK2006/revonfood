import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { itemUnitPrice, useCart } from '../context/CartContext';
import { formatSavedAddress, sanitizeDisplayAddress } from '../lib/location';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Address, Coupon, Order } from '../types';
import { EmptyState, VegBadge, optimizeImageUrl } from '../components/ui';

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
    setDeliveryAddress,
    updateQty,
    clearCart,
    subtotal,
  } = useCart();

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'COD'>(
    authConfig.razorpay_enabled ? 'RAZORPAY' : 'COD'
  );
  const [tip, setTip] = useState(0);
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Coupon[]>('/coupons').then(setCoupons).catch(() => {});
    if (user) {
      api.get<Address[]>('/addresses').then(setSavedAddresses).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (user?.phone) setContactPhone(user.phone);
  }, [user?.phone]);

  if (items.length === 0) {
    return (
      <div className="py-8">
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="Explore curated restaurants near you and add your favourite dishes to begin checkout."
          actionLabel="Browse Restaurants"
          actionTo="/discover"
        />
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
    if (!deliveryAddress || deliveryAddress === 'Set your delivery address' || deliveryAddress === 'Select your delivery location') {
      setError('Please select a valid delivery address before placing your order.');
      return;
    }
    if (contactPhone.trim().length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }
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
            await api.post('/payments/verify', { order_id: order.id, ...response });
            clearCart();
            showToast('Payment verified & order confirmed!', 'success');
            navigate(`/orders?track=${order.id}`);
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Payment verification failed');
          }
        },
        modal: {
          ondismiss: () => {
            showToast('Payment cancelled. Order remains pending payment.', 'info');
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
    <div className="animate-fade-up grid gap-6 lg:grid-cols-12">
      {/* Left Column */}
      <div className="space-y-5 lg:col-span-7">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-serif text-3xl font-bold text-chocolate">Checkout</h1>
            <p className="text-sm text-mocha">
              Ordering from{' '}
              <span className="font-semibold text-chocolate">{restaurantName}</span>
            </p>
          </div>
          <button
            onClick={clearCart}
            className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Cart
          </button>
        </div>

        {/* Cart Items */}
        <div className="space-y-3">
          {items.map((c, idx) => (
            <div
              key={`${c.menuItem.id}-${idx}`}
              className="flex items-center gap-4 rounded-[24px] border border-softborder bg-white p-4 shadow-card"
            >
              <img
                src={optimizeImageUrl(c.menuItem.image_url, 240)}
                alt={c.menuItem.name}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <VegBadge isVeg={c.menuItem.is_veg} size="sm" />
                  <h3 className="truncate text-sm font-bold text-chocolate">{c.menuItem.name}</h3>
                </div>
                {(c.variant || (c.addons && c.addons.length > 0)) && (
                  <p className="mt-0.5 truncate text-[11px] text-mocha">
                    {[c.variant?.label, ...(c.addons || []).map((a) => `+${a.name}`)]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                <p className="mt-1 text-xs font-bold text-chocolate">
                  ₹{(itemUnitPrice(c) * c.quantity).toFixed(0)}
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-softborder bg-cream px-2 py-1 text-chocolate">
                <button
                  onClick={() => updateQty(idx, -1)}
                  aria-label="Decrease quantity"
                  className="rounded-full p-1 transition hover:bg-champagne/60"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[18px] text-center text-xs font-bold">{c.quantity}</span>
                <button
                  onClick={() => updateQty(idx, 1)}
                  aria-label="Increase quantity"
                  className="rounded-full p-1 transition hover:bg-champagne/60"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Delivery Address Picker */}
        <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-chocolate">
              <MapPin className="h-4 w-4 text-amberbrand" /> Delivery Address
            </h2>
            <Link to="/account" className="text-xs font-semibold text-amberbrand hover:underline">
              Manage
            </Link>
          </div>
          <p className="rounded-2xl border border-amberbrand/40 bg-champagne/25 px-4 py-2.5 text-xs font-semibold text-chocolate">
            {sanitizeDisplayAddress(deliveryAddress)}
          </p>
          {savedAddresses.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {savedAddresses.map((addr) => {
                const formatted = formatSavedAddress(addr);
                const active = deliveryAddress === formatted;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() =>
                      setDeliveryAddress(
                        formatted,
                        addr.lat != null && addr.lng != null ? { lat: addr.lat, lng: addr.lng } : null,
                        addr.label,
                        addr.id
                      )
                    }
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-amberbrand bg-amberbrand text-white'
                        : 'border-softborder bg-cream text-mocha hover:border-amberbrand'
                    }`}
                  >
                    {addr.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Contact, Tip & Notes */}
        <div className="grid gap-4 rounded-[28px] border border-softborder bg-white p-5 shadow-card sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-mocha">
              Contact Phone
            </label>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="revon-input py-2.5"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-mocha">
              Tip Your Delivery Partner
            </label>
            <div className="flex gap-2">
              {[0, 20, 30, 50].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTip(amt)}
                  className={`flex-1 rounded-2xl border py-2.5 text-xs font-bold transition ${
                    tip === amt
                      ? 'border-amberbrand bg-amberbrand text-white shadow-sm'
                      : 'border-softborder bg-cream text-mocha hover:border-amberbrand'
                  }`}
                >
                  {amt === 0 ? 'None' : `₹${amt}`}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-mocha">
              Delivery &amp; Cooking Instructions
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Less spicy, extra chutney, ring the bell, leave at gate..."
              className="revon-input"
            />
          </div>
        </div>
      </div>

      {/* Right Summary Column */}
      <div className="lg:col-span-5">
        <div className="sticky top-24 space-y-5 rounded-[30px] border border-softborder bg-white p-6 shadow-soft">
          <h2 className="font-serif text-xl font-bold text-chocolate">Bill Summary</h2>

          {/* Coupons */}
          <div>
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-2xl border border-softborder bg-cream px-3.5">
                <Tag className="h-4 w-4 shrink-0 text-amberbrand" />
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="w-full bg-transparent py-2.5 text-sm font-medium outline-none"
                />
              </div>
              <button
                onClick={() => applyCoupon()}
                className="rounded-2xl bg-chocolate px-5 py-2.5 text-xs font-semibold text-cream transition hover:bg-amberbrand"
              >
                Apply
              </button>
            </div>
            {coupons.length > 0 && !appliedCoupon && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {coupons.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => applyCoupon(c.code)}
                    className="rounded-full border border-dashed border-amberbrand/60 bg-cream px-3 py-1 text-[11px] font-bold text-chocolate transition hover:bg-champagne/50"
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            )}
            {couponError && <p className="mt-1.5 text-xs font-medium text-red-700">{couponError}</p>}
            {appliedCoupon && (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                <span>
                  {appliedCoupon.code} applied • saved ₹{appliedCoupon.discount.toFixed(0)}
                </span>
                <button
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                  className="underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mocha">
              Payment Method
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setPaymentMethod('RAZORPAY')}
                className={`flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-semibold transition ${
                  paymentMethod === 'RAZORPAY'
                    ? 'border-amberbrand bg-champagne/50 text-chocolate shadow-sm'
                    : 'border-softborder bg-cream/60 text-mocha'
                }`}
              >
                <CreditCard className="h-4 w-4 text-amberbrand" />
                UPI / Card
              </button>
              <button
                onClick={() => setPaymentMethod('COD')}
                className={`flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs font-semibold transition ${
                  paymentMethod === 'COD'
                    ? 'border-amberbrand bg-champagne/50 text-chocolate shadow-sm'
                    : 'border-softborder bg-cream/60 text-mocha'
                }`}
              >
                <Banknote className="h-4 w-4 text-amberbrand" />
                Cash on Delivery
              </button>
            </div>
            {paymentMethod === 'RAZORPAY' && !authConfig.razorpay_enabled && (
              <div className="mt-2.5 flex items-start gap-2 rounded-2xl border border-amberbrand/40 bg-champagne/30 p-3 text-[11px] text-chocolate">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amberbrand" />
                <span>Online payments are currently unavailable. Please choose Cash on Delivery.</span>
              </div>
            )}
          </div>

          {/* Breakdown */}
          <div className="space-y-2 border-t border-softborder pt-4 text-sm">
            <div className="flex justify-between text-mocha">
              <span>Item Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-mocha">
              <span>Delivery Fee</span>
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
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Coupon Discount</span>
                <span>-₹{discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-softborder pt-3 text-base font-bold text-chocolate">
              <span>To Pay</span>
              <span>₹{total.toFixed(2)}</span>
            </div>
            <p className="text-[10px] text-mocha/70">
              Final bill is verified and calculated strictly on the server.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <button disabled={placing} onClick={placeOrder} className="revon-btn-primary w-full py-3.5">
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
