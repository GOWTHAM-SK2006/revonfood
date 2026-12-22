import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  CheckCircle2,
  HeadphonesIcon,
  IndianRupee,
  LayoutDashboard,
  Shield,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Order, SupportTicket } from '../types';

interface Summary {
  total_users: number;
  total_customers: number;
  total_restaurants: number;
  total_delivery_partners: number;
  total_orders: number;
  active_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  gross_order_value: number;
  platform_revenue: number;
  average_order_value: number;
  open_tickets: number;
}

const PORTAL_TABS = [
  { key: 'admin', label: 'Super Admin', icon: Shield },
  { key: 'restaurant', label: 'Restaurant', icon: Store },
  { key: 'delivery', label: 'Delivery', icon: Bike },
  { key: 'support', label: 'Support', icon: HeadphonesIcon },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('admin');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const loadData = () => {
    if (!user) return;
    api.get<Summary>('/dashboard/summary').then(setSummary).catch(() => {});
    api.get<Order[]>('/orders').then(setOrders).catch(() => {});
    api.get<SupportTicket[]>('/support/tickets').then(setTickets).catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const advanceOrder = async (orderId: string, status: string) => {
    await api.patch(`/orders/${orderId}/status`, { status });
    loadData();
  };

  const resolveTicket = async (ticketId: string, status: string) => {
    await api.patch(`/support/tickets/${ticketId}`, { status });
    loadData();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-softborder bg-cardlight p-10 text-center shadow-card">
        <LayoutDashboard className="mx-auto h-10 w-10 text-amberbrand" />
        <h2 className="mt-3 font-serif text-2xl font-bold text-chocolate">REVON Operations Portals</h2>
        <p className="mt-2 text-sm text-mocha">
          Sign in with any demo role account (Admin, Restaurant, Delivery, or Support) to access live dashboards.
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-chocolate">REVON Operations Hub</h1>
          <p className="text-sm text-mocha">
            Live database metrics & workflows • Signed in as {user.role.replace(/_/g, ' ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PORTAL_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  tab === t.key
                    ? 'border-chocolate bg-chocolate text-cream'
                    : 'border-softborder bg-white text-mocha hover:border-amberbrand'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
              <IndianRupee className="h-4 w-4 text-amberbrand" /> Gross Order Value
            </div>
            <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
              ₹{summary.gross_order_value.toLocaleString()}
            </div>
          </div>
          <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
              <ShoppingBag className="h-4 w-4 text-amberbrand" /> Total Orders
            </div>
            <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
              {summary.total_orders}{' '}
              <span className="font-sans text-xs font-medium text-amberbrand">
                ({summary.active_orders} active)
              </span>
            </div>
          </div>
          <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
              <Store className="h-4 w-4 text-amberbrand" /> Restaurants
            </div>
            <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
              {summary.total_restaurants}
            </div>
          </div>
          <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
              <Users className="h-4 w-4 text-amberbrand" /> Platform Users
            </div>
            <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
              {summary.total_users}
            </div>
          </div>
        </div>
      )}

      {/* Orders Management Table (Restaurant / Delivery / Admin) */}
      {tab !== 'support' && (
        <div className="overflow-hidden rounded-3xl border border-softborder bg-white shadow-card">
          <div className="border-b border-softborder px-6 py-4">
            <h2 className="font-serif text-xl font-bold text-chocolate">
              {tab === 'delivery'
                ? 'Active Delivery Assignments'
                : tab === 'restaurant'
                ? 'Incoming Kitchen Orders'
                : 'All Platform Orders'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream text-xs uppercase tracking-wider text-mocha">
                <tr>
                  <th className="px-6 py-3">Order</th>
                  <th className="px-6 py-3">Restaurant</th>
                  <th className="px-6 py-3">Total</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-softborder">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-cream/50">
                    <td className="px-6 py-4 font-semibold text-chocolate">{o.order_number}</td>
                    <td className="px-6 py-4 text-mocha">{o.restaurant_name}</td>
                    <td className="px-6 py-4 font-semibold text-chocolate">
                      ₹{o.total_amount.toFixed(0)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-champagne/70 px-3 py-1 text-xs font-bold text-chocolate">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        {['SUPER_ADMIN', 'RESTAURANT_OWNER', 'DELIVERY_PARTNER', 'SUPPORT'].includes(
                          user.role
                        ) ? (
                          <>
                            {o.status === 'PLACED' && (
                              <button
                                onClick={() => advanceOrder(o.id, 'CONFIRMED')}
                                className="rounded-full bg-amberbrand px-3 py-1 text-xs font-semibold text-white"
                              >
                                Accept
                              </button>
                            )}
                            {o.status === 'CONFIRMED' && (
                              <button
                                onClick={() => advanceOrder(o.id, 'PREPARING')}
                                className="rounded-full bg-amberbrand px-3 py-1 text-xs font-semibold text-white"
                              >
                                Prepare
                              </button>
                            )}
                            {o.status === 'PREPARING' && (
                              <button
                                onClick={() => advanceOrder(o.id, 'READY_FOR_PICKUP')}
                                className="rounded-full bg-amberbrand px-3 py-1 text-xs font-semibold text-white"
                              >
                                Ready
                              </button>
                            )}
                            {o.status !== 'DELIVERED' && (
                              <button
                                onClick={() => advanceOrder(o.id, 'DELIVERED')}
                                className="inline-flex items-center gap-1 rounded-full bg-green-700 px-3 py-1 text-xs font-semibold text-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Deliver
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-mocha/60">Staff role required</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Support Tickets */}
      {tab === 'support' && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-softborder bg-white p-5 shadow-card"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-amberbrand">{t.ticket_number}</span>
                  <span className="rounded-full bg-champagne/60 px-2.5 py-0.5 text-[10px] font-bold text-chocolate">
                    {t.status}
                  </span>
                </div>
                <h3 className="mt-1 font-bold text-chocolate">{t.subject}</h3>
                <p className="text-xs text-mocha">{t.description}</p>
              </div>
              {['SUPPORT', 'SUPER_ADMIN'].includes(user.role) && t.status !== 'RESOLVED' && (
                <button
                  onClick={() => resolveTicket(t.id, 'RESOLVED')}
                  className="rounded-full bg-green-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

