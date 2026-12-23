import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Navigation,
  Package,
  Star,
  X,
} from 'lucide-react';
import { api, openReconnectingSocket } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Order } from '../types';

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
  const { user } = useAuth();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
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
    api
      .get<Order[]>('/orders')
      .then(setOrders)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrders();
  }, [user]);

  // Connect authenticated WebSockets for active orders (with auto-reconnect + REST recovery)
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
          const msg = data as {
            event?: string;
            order?: Order;
            lat?: number;
            lng?: number;
          };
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
      <div className="mx-auto max-w-md rounded-3xl border border-softborder bg-cardlight p-10 text-center shadow-card">
        <Package className="mx-auto h-10 w-10 text-amberbrand" />
        <h2 className="mt-3 font-serif text-2xl font-bold text-chocolate">Track Your Orders</h2>
        <p className="mt-2 text-sm text-mocha">
          Sign in to view real-time WebSocket updates, GPS tracking, delivery OTP, and GST invoices.
        </p>
        <Link
          to="/account"
          className="mt-5 inline-block rounded-full bg-amberbrand px-6 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-chocolate">My Orders</h1>
        <p className="text-sm text-mocha">
          Live WebSocket updates from kitchen to doorstep • Secure OTP handoff.
        </p>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-3xl bg-champagne/40" />
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-softborder bg-cardlight p-10 text-center">
          <p className="font-serif text-xl text-chocolate">No orders yet</p>
          <Link to="/discover" className="mt-3 inline-block text-sm font-semibold text-amberbrand">
            Order your first meal →
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const stepIndex = Math.max(0, STEPS.indexOf(order.status));
            const gps = liveGps[order.id];
            const isCancelled = order.status === 'CANCELLED' || order.status === 'REJECTED';

            return (
              <div
                key={order.id}
                className="rounded-3xl border border-softborder bg-white p-5 shadow-card sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amberbrand">
                      {order.order_number}
                    </span>
                    <h3 className="text-xl font-bold text-chocolate">{order.restaurant_name}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-mocha">
                      <MapPin className="h-3.5 w-3.5 text-amberbrand" />
                      {order.delivery_address}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                        isCancelled
                          ? 'bg-red-100 text-red-800'
                          : order.status === 'DELIVERED'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-champagne/70 text-chocolate'
                      }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                    <div className="mt-1 text-xs text-mocha">
                      Payment: <span className="font-semibold">{order.payment_status}</span>
                    </div>
                    <div className="mt-1 text-lg font-bold text-chocolate">
                      ₹{order.total_amount.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Progress Timeline */}
                {!isCancelled && (
                  <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {STEPS.map((st, idx) => {
                      const done = idx <= stepIndex;
                      return (
                        <div key={st} className="flex flex-col items-center text-center">
                          <div
                            className={`flex h-7 w-7 items-center justify-center rounded-full ${
                              done
                                ? 'bg-amberbrand text-white'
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

                {/* Live GPS banner */}
                {gps && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amberbrand/40 bg-champagne/30 px-4 py-2.5 text-xs">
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
                      Open in Maps →
                    </a>
                  </div>
                )}

                {/* Items & Actions */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-softborder pt-4 text-xs text-mocha">
                  <div>{order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {order.delivery_otp && !isCancelled && order.status !== 'DELIVERED' && (
                      <span className="rounded-xl bg-cream px-3 py-1.5 font-semibold text-chocolate">
                        Delivery OTP: <span className="text-amberbrand">{order.delivery_otp}</span>
                      </span>
                    )}
                    <button
                      onClick={() => openInvoice(order.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-softborder bg-cream px-3 py-1.5 font-semibold text-chocolate hover:border-amberbrand"
                    >
                      <FileText className="h-3.5 w-3.5" /> Invoice
                    </button>
                    {['PENDING_PAYMENT', 'PLACED', 'CONFIRMED'].includes(order.status) && (
                      <button
                        onClick={() => cancelOrder(order.id)}
                        className="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700"
                      >
                        Cancel
                      </button>
                    )}
                    {order.status === 'DELIVERED' && (
                      <button
                        onClick={() => {
                          setReviewOrder(order);
                          setRating(5);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-3 py-1.5 font-semibold text-white"
                      >
                        <Star className="h-3.5 w-3.5" /> Rate Order
                      </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-softborder bg-white p-6 shadow-soft">
            <div className="flex items-center justify-between border-b border-softborder pb-3">
              <div>
                <h3 className="font-serif text-xl font-bold text-chocolate">Tax Invoice</h3>
                <p className="text-xs text-mocha">{invoice.invoice_number} • {invoice.order_number}</p>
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
                  className={`flex justify-between ${k === 'grand_total' ? 'pt-2 text-sm font-bold text-chocolate' : ''}`}
                >
                  <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                  <span>₹{Number(v).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-mocha/70">{invoice.compliance_note}</p>
            <button
              onClick={() => window.print()}
              className="mt-4 w-full rounded-full bg-chocolate py-2.5 text-xs font-semibold text-cream"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-softborder bg-cardlight p-6 shadow-soft">
            <h3 className="font-serif text-xl font-bold text-chocolate">
              Rate {reviewOrder.restaurant_name}
            </h3>
            <div className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} onClick={() => setRating(s)}>
                  <Star
                    className={`h-7 w-7 ${
                      s <= rating ? 'fill-amberbrand text-amberbrand' : 'text-softborder'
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
              className="mt-4 w-full rounded-xl border border-softborder bg-white p-3 text-sm outline-none focus:border-amberbrand"
            />
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setReviewOrder(null)}
                className="flex-1 rounded-xl border border-softborder py-2.5 text-xs font-semibold text-mocha"
              >
                Cancel
              </button>
              <button
                onClick={submitReview}
                className="flex-1 rounded-xl bg-amberbrand py-2.5 text-xs font-semibold text-white"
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
