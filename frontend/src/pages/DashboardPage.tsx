import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  CheckCircle2,
  HeadphonesIcon,
  IndianRupee,
  LayoutDashboard,
  Navigation,
  Plus,
  Shield,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Order, Restaurant, SupportTicket } from '../types';

interface Summary {
  total_users: number;
  total_restaurants: number;
  pending_restaurants: number;
  pending_riders: number;
  total_orders: number;
  active_orders: number;
  gross_order_value: number;
  platform_revenue: number;
  open_tickets: number;
}

interface DeliveryOffer {
  id: string;
  order_id: string;
  order_number: string;
  restaurant_name: string;
  delivery_address: string;
  payout_amount: number;
  distance_km?: number | null;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const defaultTab =
    user?.role === 'RESTAURANT_OWNER'
      ? 'restaurant'
      : user?.role === 'DELIVERY_PARTNER'
      ? 'delivery'
      : user?.role === 'SUPPORT'
      ? 'support'
      : 'admin';

  const [tab, setTab] = useState(defaultTab);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [myRestaurants, setMyRestaurants] = useState<Restaurant[]>([]);
  const [adminRestaurants, setAdminRestaurants] = useState<Restaurant[]>([]);
  const [adminRiders, setAdminRiders] = useState<
    { id: string; full_name: string; vehicle_type: string; kyc_status: string; is_online: boolean }[]
  >([]);
  const [ledger, setLedger] = useState<
    { id: string; entry_type: string; debit: number; credit: number; description: string }[]
  >([]);
  const [offers, setOffers] = useState<DeliveryOffer[]>([]);
  const [riderProfile, setRiderProfile] = useState<{
    kyc_status: string;
    is_online: boolean;
    total_earnings: number;
  } | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [newDish, setNewDish] = useState({ name: '', price: '', category_section: 'Recommended', is_veg: true });

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const loadData = () => {
    if (!user) return;
    api.get<Order[]>('/orders').then(setOrders).catch(() => {});
    api.get<SupportTicket[]>('/support/tickets').then(setTickets).catch(() => {});

    if (user.role === 'SUPER_ADMIN' || user.role === 'SUPPORT') {
      api.get<Summary>('/dashboard/summary').then(setSummary).catch(() => {});
    }
    if (user.role === 'SUPER_ADMIN') {
      api.get<Restaurant[]>('/admin/restaurants').then(setAdminRestaurants).catch(() => {});
      api.get<typeof adminRiders>('/admin/riders').then(setAdminRiders).catch(() => {});
      api.get<typeof ledger>('/admin/ledger').then(setLedger).catch(() => {});
    }
    if (user.role === 'RESTAURANT_OWNER' || user.role === 'SUPER_ADMIN') {
      api.get<Restaurant[]>('/restaurant-portal/restaurants').then(setMyRestaurants).catch(() => {});
    }
    if (user.role === 'DELIVERY_PARTNER') {
      api.get<DeliveryOffer[]>('/delivery/offers').then(setOffers).catch(() => {});
      api.get<typeof riderProfile>('/delivery/profile').then(setRiderProfile).catch(() => {});
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-softborder bg-cardlight p-10 text-center shadow-card">
        <LayoutDashboard className="mx-auto h-10 w-10 text-amberbrand" />
        <h2 className="mt-3 font-serif text-2xl font-bold text-chocolate">REVON Operations Portals</h2>
        <p className="mt-2 text-sm text-mocha">
          Sign in with your Restaurant, Delivery, Support, or Admin account to continue.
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

  if (user.role === 'CUSTOMER') {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-softborder bg-cardlight p-10 text-center shadow-card">
        <Shield className="mx-auto h-10 w-10 text-amberbrand" />
        <h2 className="mt-3 font-serif text-2xl font-bold text-chocolate">Partner Access Required</h2>
        <p className="mt-2 text-sm text-mocha">
          Operations portals are restricted to Restaurant Owners, Delivery Partners, Support, and Admins.
        </p>
        <Link to="/" className="mt-5 inline-block rounded-full bg-amberbrand px-6 py-2.5 text-sm font-semibold text-white">
          Return Home
        </Link>
      </div>
    );
  }

  const advanceOrder = async (orderId: string, status: string, otp?: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status, delivery_otp: otp || null });
      showToast(`Order updated to ${status.replace(/_/g, ' ')}`, 'success');
      loadData();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Status update failed', 'error');
    }
  };

  const tabs = [
    ...(user.role === 'SUPER_ADMIN' ? [{ key: 'admin', label: 'Super Admin', icon: Shield }] : []),
    ...(['RESTAURANT_OWNER', 'SUPER_ADMIN'].includes(user.role)
      ? [{ key: 'restaurant', label: 'Restaurant', icon: Store }]
      : []),
    ...(user.role === 'DELIVERY_PARTNER' ? [{ key: 'delivery', label: 'Delivery', icon: Bike }] : []),
    ...(['SUPPORT', 'SUPER_ADMIN'].includes(user.role)
      ? [{ key: 'support', label: 'Support', icon: HeadphonesIcon }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-chocolate">REVON Operations Hub</h1>
          <p className="text-sm text-mocha">Signed in as {user.role.replace(/_/g, ' ')} • Live backend data</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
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

      {/* Super Admin KPIs & Approvals */}
      {tab === 'admin' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
                <IndianRupee className="h-4 w-4 text-amberbrand" /> Gross Order Value
              </div>
              <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
                ₹{summary.gross_order_value.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-[11px] text-mocha">
                Ledger commission: ₹{summary.platform_revenue.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
                <ShoppingBag className="h-4 w-4 text-amberbrand" /> Orders
              </div>
              <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
                {summary.total_orders}{' '}
                <span className="font-sans text-xs text-amberbrand">({summary.active_orders} active)</span>
              </div>
            </div>
            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
                <Store className="h-4 w-4 text-amberbrand" /> Restaurants
              </div>
              <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
                {summary.total_restaurants}{' '}
                <span className="font-sans text-xs text-amberbrand">({summary.pending_restaurants} pending)</span>
              </div>
            </div>
            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
                <Users className="h-4 w-4 text-amberbrand" /> Users / Tickets
              </div>
              <div className="mt-2 font-serif text-2xl font-bold text-chocolate">
                {summary.total_users}{' '}
                <span className="font-sans text-xs text-amberbrand">({summary.open_tickets} open)</span>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <h2 className="font-serif text-xl font-bold text-chocolate">Restaurant Approvals</h2>
              <div className="mt-3 space-y-2">
                {adminRestaurants.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-2xl bg-cream/60 p-3 text-xs">
                    <div>
                      <div className="font-bold text-chocolate">{r.name}</div>
                      <div className="text-mocha">{r.approval_status} • FSSAI: {r.fssai_license || 'Pending'}</div>
                    </div>
                    <div className="flex gap-1.5">
                      {r.approval_status !== 'APPROVED' && (
                        <button
                          onClick={async () => {
                            await api.patch(`/admin/restaurants/${r.id}`, { approval_status: 'APPROVED' });
                            loadData();
                          }}
                          className="rounded-full bg-green-700 px-3 py-1 font-semibold text-white"
                        >
                          Approve
                        </button>
                      )}
                      {r.approval_status !== 'SUSPENDED' && (
                        <button
                          onClick={async () => {
                            await api.patch(`/admin/restaurants/${r.id}`, { approval_status: 'SUSPENDED' });
                            loadData();
                          }}
                          className="rounded-full border border-red-200 px-3 py-1 font-semibold text-red-700"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-softborder bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-chocolate">Rider KYC &amp; Settlements</h2>
                <button
                  onClick={async () => {
                    const res = await api.post<{ settlements_created: number }>('/admin/settlements/generate', {});
                    showToast(`Generated ${res.settlements_created} settlements`, 'success');
                  }}
                  className="rounded-full bg-amberbrand px-3 py-1 text-xs font-bold text-white"
                >
                  Generate Settlements
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {adminRiders.map((rd) => (
                  <div key={rd.id} className="flex items-center justify-between rounded-2xl bg-cream/60 p-3 text-xs">
                    <div>
                      <div className="font-bold text-chocolate">{rd.full_name}</div>
                      <div className="text-mocha">{rd.vehicle_type} • {rd.kyc_status}</div>
                    </div>
                    {rd.kyc_status !== 'APPROVED' && (
                      <button
                        onClick={async () => {
                          await api.patch(`/admin/riders/${rd.id}`, { kyc_status: 'APPROVED' });
                          loadData();
                        }}
                        className="rounded-full bg-green-700 px-3 py-1 font-semibold text-white"
                      >
                        Approve KYC
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {ledger.length > 0 && (
                <div className="mt-4 border-t border-softborder pt-3">
                  <p className="text-xs font-bold text-mocha">Recent Ledger Entries ({ledger.length})</p>
                  <div className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[11px]">
                    {ledger.slice(0, 10).map((l) => (
                      <div key={l.id} className="flex justify-between">
                        <span className="text-chocolate">{l.entry_type}</span>
                        <span className="font-mono text-mocha">
                          D:₹{l.debit} / C:₹{l.credit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Restaurant Owner Portal */}
      {tab === 'restaurant' && myRestaurants.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div>
              <h2 className="font-serif text-xl font-bold text-chocolate">{myRestaurants[0].name}</h2>
              <p className="text-xs text-mocha">
                Status: {myRestaurants[0].is_open ? 'Open for Orders' : 'Paused/Closed'} •{' '}
                FSSAI: {myRestaurants[0].fssai_license || 'Not submitted'}
              </p>
            </div>
            <button
              onClick={async () => {
                await api.patch(`/restaurant-portal/restaurants/${myRestaurants[0].id}`, {
                  is_open: !myRestaurants[0].is_open,
                });
                loadData();
              }}
              className={`rounded-full px-5 py-2 text-xs font-bold text-white ${
                myRestaurants[0].is_open ? 'bg-red-700' : 'bg-green-700'
              }`}
            >
              {myRestaurants[0].is_open ? 'Pause Kitchen' : 'Open Kitchen'}
            </button>
          </div>

          <div className="rounded-3xl border border-softborder bg-cardlight p-5">
            <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-chocolate">
              <Plus className="h-4 w-4 text-amberbrand" /> Add Menu Item
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <input
                value={newDish.name}
                onChange={(e) => setNewDish((d) => ({ ...d, name: e.target.value }))}
                placeholder="Dish name"
                className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="number"
                value={newDish.price}
                onChange={(e) => setNewDish((d) => ({ ...d, price: e.target.value }))}
                placeholder="Price (₹)"
                className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm"
              />
              <button
                onClick={async () => {
                  await api.post('/restaurant-portal/menu', {
                    restaurant_id: myRestaurants[0].id,
                    name: newDish.name,
                    price: Number(newDish.price),
                    category_section: newDish.category_section,
                    is_veg: newDish.is_veg,
                    image_url:
                      'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
                  });
                  setNewDish({ name: '', price: '', category_section: 'Recommended', is_veg: true });
                  showToast('Menu item added', 'success');
                  loadData();
                }}
                className="rounded-xl bg-amberbrand px-4 py-2 text-xs font-bold text-white"
              >
                Add Dish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Partner Controls */}
      {tab === 'delivery' && riderProfile && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-softborder bg-white p-5 shadow-card">
            <div>
              <h2 className="font-serif text-xl font-bold text-chocolate">Delivery Partner Status</h2>
              <p className="text-xs text-mocha">
                KYC: {riderProfile.kyc_status} • Total Earnings: ₹{riderProfile.total_earnings.toFixed(0)}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  navigator.geolocation?.getCurrentPosition(
                    (pos) => {
                      api
                        .post('/delivery/location', {
                          lat: pos.coords.latitude,
                          lng: pos.coords.longitude,
                        })
                        .then(() => showToast('GPS location pushed', 'success'));
                    },
                    () => showToast('Allow GPS permission to share location', 'error')
                  );
                }}
                className="inline-flex items-center gap-1 rounded-full border border-softborder bg-cream px-4 py-2 text-xs font-bold text-chocolate"
              >
                <Navigation className="h-3.5 w-3.5 text-amberbrand" /> Push GPS
              </button>
              <button
                onClick={async () => {
                  try {
                    await api.patch('/delivery/online', { is_online: !riderProfile.is_online });
                    loadData();
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Cannot toggle status', 'error');
                  }
                }}
                className={`rounded-full px-5 py-2 text-xs font-bold text-white ${
                  riderProfile.is_online ? 'bg-green-700' : 'bg-chocolate'
                }`}
              >
                {riderProfile.is_online ? 'Online' : 'Go Online'}
              </button>
            </div>
          </div>

          {offers.map((of) => (
            <div key={of.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amberbrand bg-champagne/30 p-4">
              <div>
                <div className="text-sm font-bold text-chocolate">
                  Offer: {of.order_number} • Earn ₹{of.payout_amount}
                </div>
                <div className="text-xs text-mocha">
                  {of.restaurant_name} → {of.delivery_address}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    await api.post(`/delivery/offers/${of.id}/accept`, {});
                    showToast('Delivery accepted!', 'success');
                    loadData();
                  }}
                  className="rounded-full bg-green-700 px-4 py-1.5 text-xs font-bold text-white"
                >
                  Accept
                </button>
                <button
                  onClick={async () => {
                    await api.post(`/delivery/offers/${of.id}/reject`, {});
                    loadData();
                  }}
                  className="rounded-full border border-red-200 bg-white px-4 py-1.5 text-xs font-bold text-red-700"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Orders Table (Admin / Restaurant / Delivery) */}
      {tab !== 'support' && (
        <div className="overflow-hidden rounded-3xl border border-softborder bg-white shadow-card">
          <div className="border-b border-softborder px-6 py-4">
            <h2 className="font-serif text-xl font-bold text-chocolate">Orders Queue</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream text-xs uppercase tracking-wider text-mocha">
                <tr>
                  <th className="px-6 py-3">Order</th>
                  <th className="px-6 py-3">Restaurant</th>
                  <th className="px-6 py-3">Total</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Workflow Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-softborder">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-cream/50">
                    <td className="px-6 py-4 font-semibold text-chocolate">{o.order_number}</td>
                    <td className="px-6 py-4 text-mocha">{o.restaurant_name}</td>
                    <td className="px-6 py-4 font-semibold text-chocolate">₹{o.total_amount.toFixed(0)}</td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-champagne/70 px-3 py-1 text-xs font-bold text-chocolate">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap items-center gap-2">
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
                        {o.status === 'READY_FOR_PICKUP' &&
                          !o.delivery_partner_id &&
                          ['RESTAURANT_OWNER', 'SUPER_ADMIN', 'SUPPORT'].includes(user.role) && (
                            <button
                              onClick={async () => {
                                try {
                                  await api.post(`/delivery/assign/${o.id}`, {});
                                  showToast('Offered to nearest online rider', 'success');
                                  loadData();
                                } catch (e: unknown) {
                                  showToast(e instanceof Error ? e.message : 'No riders online', 'error');
                                }
                              }}
                              className="rounded-full bg-chocolate px-3 py-1 text-xs font-semibold text-cream"
                            >
                              Auto-Assign Rider
                            </button>
                          )}
                        {o.status === 'OUT_FOR_DELIVERY' && user.role === 'DELIVERY_PARTNER' && (
                          <input
                            value={otpInputs[o.id] || ''}
                            onChange={(e) => setOtpInputs((p) => ({ ...p, [o.id]: e.target.value }))}
                            placeholder="4-digit OTP"
                            maxLength={4}
                            className="w-24 rounded-full border border-softborder px-3 py-1 text-xs outline-none"
                          />
                        )}
                        {['OUT_FOR_DELIVERY', 'DELIVERY_PARTNER_ASSIGNED', 'PICKED_UP'].includes(o.status) &&
                          o.status !== 'OUT_FOR_DELIVERY' && (
                            <button
                              onClick={() => advanceOrder(o.id, o.status === 'PICKED_UP' ? 'OUT_FOR_DELIVERY' : 'PICKED_UP')}
                              className="rounded-full bg-amberbrand px-3 py-1 text-xs font-semibold text-white"
                            >
                              {o.status === 'PICKED_UP' ? 'Out for Delivery' : 'Picked Up'}
                            </button>
                          )}
                        {o.status === 'OUT_FOR_DELIVERY' && (
                          <button
                            onClick={() => advanceOrder(o.id, 'DELIVERED', otpInputs[o.id])}
                            className="inline-flex items-center gap-1 rounded-full bg-green-700 px-3 py-1 text-xs font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                          </button>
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

      {/* Support Queue */}
      {tab === 'support' && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-softborder bg-white p-5 shadow-card">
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
              {t.status !== 'RESOLVED' && (
                <button
                  onClick={async () => {
                    await api.patch(`/support/tickets/${t.id}`, { status: 'RESOLVED' });
                    showToast('Ticket resolved', 'success');
                    loadData();
                  }}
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
