import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, MapPin, Package } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Order } from '../types';

const STEPS = [
  'PLACED',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api
      .get<Order[]>('/orders')
      .then(setOrders)
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-softborder bg-cardlight p-10 text-center shadow-card">
        <Package className="mx-auto h-10 w-10 text-amberbrand" />
        <h2 className="mt-3 font-serif text-2xl font-bold text-chocolate">Track Your Orders</h2>
        <p className="mt-2 text-sm text-mocha">
          Sign in to view live order updates, delivery OTP, and past receipts.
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
        <p className="text-sm text-mocha">Real-time tracking from kitchen to your doorstep.</p>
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
                    <span className="inline-block rounded-full bg-champagne/70 px-3 py-1 text-xs font-bold text-chocolate">
                      {order.status.replace(/_/g, ' ')}
                    </span>
                    <div className="mt-1.5 text-lg font-bold text-chocolate">
                      ₹{order.total_amount.toFixed(0)}
                    </div>
                  </div>
                </div>

                {/* Tracking Progress */}
                <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {STEPS.map((st, idx) => {
                    const done = idx <= stepIndex;
                    return (
                      <div key={st} className="flex flex-col items-center text-center">
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full ${
                            done ? 'bg-amberbrand text-white' : 'bg-cream text-mocha/40 border border-softborder'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <span
                          className={`mt-1.5 text-[10px] font-semibold ${
                            done ? 'text-chocolate' : 'text-mocha/50'
                          }`}
                        >
                          {st.replace(/_/g, ' ')}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Items & OTP */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-softborder pt-4 text-xs text-mocha">
                  <div>
                    {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </div>
                  <div className="rounded-xl bg-cream px-3 py-1.5 font-semibold text-chocolate">
                    Delivery OTP: <span className="text-amberbrand">{order.delivery_otp}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

