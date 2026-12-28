import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Navigation,
  Package,
  Radio,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { api, openReconnectingSocket } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Order, Restaurant } from '../types';
import { EmptyState, ErrorBanner, optimizeImageUrl } from '../components/ui';

const STEPS = [
  'PLACED',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'DELIVERY_PARTNER_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

interface InvoicePayload {
  invoice_number: string;
  order_number: string;
  issued_at: string;
  supplier: { legal_name: string; gstin: string; address: string };
  restaurant: { name: string; address: string; fssai_license?: string; gstin?: string };
  items: { name: string; quantity: number; unit_price: number; total_price: number; hsn_sac: string }[];
  breakdown: Record<string, number>;
  compliance_note: string;
}

export function OrdersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { forceReplaceAndAdd, addItem } = useCart();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'past'>('all');
  const [liveGps, setLiveGps] = useState<Record<string, { lat: number; lng: number }>>({});
  const [invoice, setInvoice] = useState<InvoicePayload | null>(null);
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const fetchOrders = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setError('');
    api
      .get<Order[]>('/orders')
      .then(setOrders)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load orders'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrders();
  }, [user]);

  const activeOrderIds = orders
    .filter((o) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status))
    .map((o) => o.id)
    .join(',');

  useEffect(() => {
    if (!user || !activeOrderIds) return;
    const ids = activeOrderIds.split(',');
    const closers = ids.map((id) =>
      openReconnectingSocket(
        `/ws/orders/${id}`,
        (data) => {
          const msg = data as { event?: string; lat?: number; lng?: number };
          if (msg.event === 'GPS_UPDATE' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
            setLiveGps((prev) => ({ ...prev, [id]: { lat: msg.lat!, lng: msg.lng! } }));
          } else if (msg.event === 'STATUS_UPDATED' || msg.event === 'PAYMENT_VERIFIED') {
            fetchOrders();
            showToast('Order status updated live!', 'info');
          }
        },
        fetchOrders
      )
    );
    return () => closers.forEach((fn) => fn());
  }, [user, activeOrderIds]);

  const handleReorder = async (order: Order) => {
    try {
      const rest = await api.get<Restaurant>(`/restaurants/${order.restaurant_id}`);
      const menuMap = new Map((rest.menu_items || []).map((m) => [m.id, m]));
      let added = 0;
      order.items.forEach((oi, idx) => {
        const mi = oi.menu_item_id ? menuMap.get(oi.menu_item_id) : undefined;
        if (mi && mi.is_available) {
          if (idx === 0) forceReplaceAndAdd(mi, rest);
          else addItem(mi, rest);
          added += 1;
        }
      });
      if (added > 0) {
        showToast(`${added} item(s) added to cart from ${order.restaurant_name}`, 'success');
        navigate('/cart');
      } else {
        navigate(`/restaurant/${rest.slug}`);
      }
    } catch {
      showToast('Restaurant menu unavailable right now', 'error');
    }
  };

  const cancelOrder = async (orderId: string) => {
    try {
      await api.post(`/orders/${orderId}/cancel`, { reason: 'Cancelled by customer' });
      showToast('Order cancelled', 'info');
      fetchOrders();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Cannot cancel order', 'error');
    }
  };

  const openInvoice = async (orderId: string) => {
    try {
      const inv = await api.get<InvoicePayload>(`/orders/${orderId}/invoice`);
      setInvoice(inv);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Invoice unavailable', 'error');
    }
  };

  const submitReview = async () => {
    if (!reviewOrder) return;
    try {
      await api.post('/reviews', {
        order_id: reviewOrder.id,
        rating,
        comment,
        delivery_rating: rating,
      });
      showToast('Thank you for your review!', 'success');
      setReviewOrder(null);
      setComment('');
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Review failed', 'error');
    }
  };

  if (!user) {
    return (
      <div className="py-8">
        <EmptyState
          icon={Package}
          title="Track Your Orders"
          description="Sign in to follow live kitchen updates, view rider GPS location, delivery OTP, and GST invoices."
          actionLabel="Sign In"
          actionTo="/account"
        />
      </div>
    );
  }

  const activeCount = orders.filter((o) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status)).length;
  const visibleOrders = orders.filter((o) => {
    const isPast = ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status);
    if (filter === 'active') return !isPast;
    if (filter === 'past') return isPast;
    return true;
  });

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-chocolate sm:text-4xl">My Orders</h1>
          <p className="mt-1 text-sm text-mocha">
            Real-time order tracking from kitchen confirmation to your doorstep.
          </p>
        </div>
        {activeCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
            <Radio className="h-3.5 w-3.5 animate-pulse" /> {activeCount} Live
          </span>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex gap-2">
        {(
          [
            ['all', `All (${orders.length})`],
            ['active', `Active (${activeCount})`],
            ['past', `Past (${orders.length - activeCount})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              filter === k
                ? 'border-amberbrand bg-amberbrand text-white shadow-sm'
                : 'border-softborder bg-white text-mocha hover:border-amberbrand/50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchOrders} />}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-[28px] bg-champagne/40" />
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          icon={Package}
          title={filter === 'active' ? 'No active orders' : 'No orders yet'}
          description="Hungry? Discover top-rated restaurants delivering fresh near you."
          actionLabel="Order Now"
          actionTo="/discover"
        />
      ) : (
        <div className="space-y-5">
          {visibleOrders.map((order) => {
            const stepIndex = Math.max(0, STEPS.indexOf(order.status));
            const gps = liveGps[order.id];
            const isCancelled = order.status === 'CANCELLED' || order.status === 'REJECTED';

            return (
              <div
                key={order.id}
                className="rounded-[30px] border border-softborder bg-white p-5 shadow-card sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <img
                      src={optimizeImageUrl(order.restaurant_image, 220)}
                      alt={order.restaurant_name}
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                    />
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amberbrand">
                        {order.order_number}
                      </span>
                      <h3 className="text-lg font-bold text-chocolate sm:text-xl">
                        {order.restaurant_name}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-mocha">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-amberbrand" />
                        {order.delivery_address}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                        isCancelled
                          ? 'bg-red-100 text-red-800'
                          : order.status === 'DELIVERED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-champagne/75 text-chocolate'
                      }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                    <div className="mt-1 text-[11px] text-mocha">
                      Payment: <span className="font-semibold text-chocolate">{order.payment_status}</span>
                    </div>
                    <div className="mt-0.5 text-lg font-bold text-chocolate">
                      ₹{order.total_amount.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Live Timeline */}
                {!isCancelled && (
                  <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {STEPS.map((st, idx) => {
                      const done = idx <= stepIndex;
                      return (
                        <div key={st} className="flex flex-col items-center text-center">
                          <div
                            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                              done
                                ? 'bg-amberbrand text-white shadow-sm'
                                : 'border border-softborder bg-cream text-mocha/40'
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <span
                            className={`mt-1 text-[9px] font-semibold leading-tight ${
                              done ? 'text-chocolate' : 'text-mocha/50'
                            }`}
                          >
                            {st.replace(/_/g, ' ')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {gps && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amberbrand/35 bg-champagne/30 px-4 py-2.5 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-chocolate">
                      <Navigation className="h-4 w-4 text-amberbrand" />
                      Live rider GPS: {gps.lat.toFixed(4)}, {gps.lng.toFixed(4)}
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${gps.lat},${gps.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-amberbrand hover:underline"
                    >
                      Open in Google Maps →
                    </a>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-softborder pt-4 text-xs text-mocha">
                  <div className="font-medium text-chocolate">
                    {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {order.delivery_otp && !isCancelled && order.status !== 'DELIVERED' && (
                      <span className="rounded-full bg-cream px-3.5 py-1.5 font-semibold text-chocolate">
                        OTP: <span className="text-amberbrand">{order.delivery_otp}</span>
                      </span>
                    )}
                    <button
                      onClick={() => openInvoice(order.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-softborder bg-white px-3.5 py-1.5 font-semibold text-chocolate hover:border-amberbrand"
                    >
                      <FileText className="h-3.5 w-3.5" /> Invoice
                    </button>
                    {['PENDING_PAYMENT', 'PLACED', 'CONFIRMED'].includes(order.status) && (
                      <button
                        onClick={() => cancelOrder(order.id)}
                        className="rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 font-semibold text-red-700"
                      >
                        Cancel
                      </button>
                    )}
                    {order.status === 'DELIVERED' && (
                      <>
                        <button
                          onClick={() => handleReorder(order)}
                          className="inline-flex items-center gap-1 rounded-full border border-softborder bg-cream px-3.5 py-1.5 font-semibold text-chocolate hover:border-amberbrand"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-amberbrand" /> Reorder
                        </button>
                        <button
                          onClick={() => {
                            setReviewOrder(order);
                            setRating(5);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-3.5 py-1.5 font-semibold text-white"
                        >
                          <Star className="h-3.5 w-3.5" /> Rate
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* GST Invoice Modal */}
      {invoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/45 p-4 backdrop-blur-sm"
          onClick={() => setInvoice(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[30px] border border-softborder bg-white p-6 shadow-soft"
          >
            <div className="flex items-center justify-between border-b border-softborder pb-3">
              <div>
                <h3 className="font-serif text-xl font-bold text-chocolate">Tax Invoice</h3>
                <p className="text-xs text-mocha">
                  {invoice.invoice_number} • {invoice.order_number}
                </p>
              </div>
              <button onClick={() => setInvoice(null)}>
                <X className="h-5 w-5 text-mocha" />
              </button>
            </div>
            <div className="mt-3 text-xs text-mocha">
              <div className="font-bold text-chocolate">{invoice.supplier.legal_name}</div>
              <div>GSTIN: {invoice.supplier.gstin}</div>
              <div className="mt-2 font-bold text-chocolate">{invoice.restaurant.name}</div>
              {invoice.restaurant.fssai_license && (
                <div>FSSAI License: {invoice.restaurant.fssai_license}</div>
              )}
            </div>
            <table className="mt-4 w-full text-xs">
              <thead className="border-b border-softborder text-left text-mocha">
                <tr>
                  <th className="py-2">Item (SAC 996331)</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-softborder/60">
                {invoice.items.map((i, idx) => (
                  <tr key={idx}>
                    <td className="py-2 text-chocolate">{i.name}</td>
                    <td className="py-2 text-right">{i.quantity}</td>
                    <td className="py-2 text-right font-semibold">₹{i.total_price.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 space-y-1 border-t border-softborder pt-3 text-xs text-mocha">
              {Object.entries(invoice.breakdown).map(([k, v]) => (
                <div
                  key={k}
                  className={`flex justify-between ${
                    k === 'grand_total' ? 'pt-2 text-sm font-bold text-chocolate' : ''
                  }`}
                >
                  <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                  <span>₹{Number(v).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-mocha/70">{invoice.compliance_note}</p>
            <button
              onClick={() => window.print()}
              className="revon-btn-dark mt-4 w-full py-2.5 text-xs"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/45 p-4 backdrop-blur-sm"
          onClick={() => setReviewOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[28px] border border-softborder bg-cardlight p-6 shadow-soft"
          >
            <h3 className="font-serif text-xl font-bold text-chocolate">
              Rate {reviewOrder.restaurant_name}
            </h3>
            <div className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} onClick={() => setRating(s)}>
                  <Star
                    className={`h-8 w-8 transition ${
                      s <= rating ? 'fill-amberbrand text-amberbrand scale-105' : 'text-softborder'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Share feedback about the food and delivery..."
              className="revon-input mt-4"
            />
            <div className="mt-4 flex gap-2.5">
              <button
                onClick={() => setReviewOrder(null)}
                className="revon-btn-outline flex-1 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={submitReview}
                className="revon-btn-primary flex-1 py-2.5 text-xs"
              >
                Submit Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
