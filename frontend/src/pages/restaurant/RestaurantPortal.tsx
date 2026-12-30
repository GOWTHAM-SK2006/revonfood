import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bike,
  Clock,
  IndianRupee,
  LayoutDashboard,
  Plus,
  Printer,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  UtensilsCrossed,
  Volume2,
  Wallet,
} from 'lucide-react';
import { api, openReconnectingSocket } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { MenuItem, Order, Restaurant } from '../../types';
import { PortalNavItem, PortalShell } from '../../components/portal/PortalShell';
import {
  EmptyCard,
  fmtInr,
  KpiCard,
  MiniBarChart,
  PortalModal,
  StatusBadge,
} from '../../components/portal/PortalUI';

interface RestAnalytics {
  kpis: Record<string, number>;
  series: { date: string; label: string; revenue: number; orders: number }[];
  popular_dishes: { name: string; qty: number; revenue: number }[];
  reviews: { id: string; user_name: string; rating: number; comment: string; created_at: string }[];
}

interface RestFinance {
  restaurant_name: string;
  total_orders: number;
  delivered_orders: number;
  pending_orders: number;
  gross_sales: number;
  commission_rate: number;
  commission_amount: number;
  net_earnings: number;
  settlements: { id: string; reference_id: string; gross_sales: number; commission_amount: number; net_payable: number; status: string }[];
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // AudioContext blocked until user gesture
  }
}

export function RestaurantPortal() {
  const { pathname } = useLocation();
  const { showToast } = useToast();

  const section = (() => {
    const seg = pathname.split('/').filter(Boolean)[1];
    return seg && seg !== 'portal' ? seg : 'dashboard';
  })();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [analytics, setAnalytics] = useState<RestAnalytics | null>(null);
  const [finance, setFinance] = useState<RestFinance | null>(null);
  const [menuCats, setMenuCats] = useState<{ id: string; name: string; sort_order: number }[]>([]);
  const [newCatName, setNewCatName] = useState('');

  const [kotOrder, setKotOrder] = useState<Order | null>(null);
  const [rejectOrder, setRejectOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [dishModal, setDishModal] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishForm, setDishForm] = useState({
    name: '',
    description: '',
    category_section: 'Recommended',
    food_category_slug: 'biryani',
    price: '',
    discount_price: '',
    image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
    is_veg: true,
    allergen_info: '',
  });
  const [variantDraft, setVariantDraft] = useState({ label: '', price_delta: '0' });
  const [addonDraft, setAddonDraft] = useState({ name: '', price: '0' });

  const [profileForm, setProfileForm] = useState<Record<string, string>>({});
  const [hours, setHours] = useState(
    DAYS.map((_, idx) => ({ day_of_week: idx, open_time: '10:00', close_time: '23:00', is_closed: false }))
  );

  const activeRest = restaurants.find((r) => r.id === selectedId) || restaurants[0];

  const loadRestaurants = async () => {
    const list = await api.get<Restaurant[]>('/restaurant-portal/restaurants');
    setRestaurants(list);
    const chosen = list.find((r) => r.id === selectedId) || list[0];
    if (chosen) {
      setSelectedId(chosen.id);
      setProfileForm({
        name: chosen.name,
        description: chosen.description || '',
        cuisines: chosen.cuisines || '',
        address: chosen.address || '',
        area: chosen.area || '',
        city: chosen.city || '',
        opening_hours: chosen.opening_hours || '',
        delivery_time_min: String(chosen.delivery_time_min),
        delivery_time_max: String(chosen.delivery_time_max),
        delivery_fee: String(chosen.delivery_fee),
        packaging_fee: String(chosen.packaging_fee || 0),
        fssai_license: chosen.fssai_license || '',
        gstin: chosen.gstin || '',
      });
    }
  };

  const loadRestData = async (rid: string) => {
    if (!rid) return;
    const [ords, an, fn, cats] = await Promise.all([
      api.get<Order[]>('/orders'),
      api.get<RestAnalytics>(`/restaurant-portal/${rid}/analytics`),
      api.get<RestFinance>(`/restaurant-portal/finance/${rid}`),
      api.get<typeof menuCats>(`/restaurant-portal/${rid}/categories`),
    ]);
    setOrders(ords.filter((o) => o.restaurant_id === rid));
    setAnalytics(an);
    setFinance(fn);
    setMenuCats(cats);
  };

  useEffect(() => {
    loadRestaurants().catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeRest) return;
    loadRestData(activeRest.id).catch(() => {});
    const close = openReconnectingSocket(
      `/ws/restaurant/${activeRest.id}`,
      (data) => {
        setWsConnected(true);
        const msg = data as { event?: string };
        if (msg.event === 'NEW_ORDER') {
          playOrderChime();
          showToast('New incoming order received!', 'success');
        }
        loadRestData(activeRest.id).catch(() => {});
      },
      () => {
        setWsConnected(true);
        loadRestData(activeRest.id).catch(() => {});
      }
    );
    setWsConnected(true);
    return () => {
      setWsConnected(false);
      close();
    };
  }, [activeRest?.id]);

  const advanceOrder = async (orderId: string, status: string, note?: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status, note });
      showToast(`Order moved to ${status.replace(/_/g, ' ')}`, 'success');
      if (activeRest) loadRestData(activeRest.id);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Status update failed', 'error');
    }
  };

  const assignRider = async (orderId: string) => {
    try {
      await api.post(`/delivery/assign/${orderId}`, {});
      showToast('Offered to nearest available rider!', 'success');
      if (activeRest) loadRestData(activeRest.id);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'No online rider available', 'error');
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'PLACED').length;
  const navItems: PortalNavItem[] = [
    { label: 'Dashboard', to: '/restaurant/dashboard', icon: LayoutDashboard },
    { label: 'Live Orders', to: '/restaurant/orders', icon: ShoppingBag, badge: pendingCount },
    { label: 'Menu Manager', to: '/restaurant/menu', icon: UtensilsCrossed },
    { label: 'Availability', to: '/restaurant/availability', icon: Clock },
    { label: 'Profile & Docs', to: '/restaurant/profile', icon: Store },
    { label: 'Finance', to: '/restaurant/finance', icon: Wallet },
    { label: 'Reviews', to: '/restaurant/reviews', icon: Star },
  ];

  const openNewDish = () => {
    setEditingDish(null);
    setDishForm({
      name: '',
      description: '',
      category_section: 'Recommended',
      food_category_slug: 'biryani',
      price: '',
      discount_price: '',
      image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
      is_veg: true,
      allergen_info: '',
    });
    setDishModal(true);
  };

  const saveDish = async () => {
    if (!activeRest) return;
    const payload = {
      restaurant_id: activeRest.id,
      name: dishForm.name,
      description: dishForm.description,
      category_section: dishForm.category_section,
      food_category_slug: dishForm.food_category_slug,
      price: Number(dishForm.price),
      discount_price: dishForm.discount_price ? Number(dishForm.discount_price) : null,
      image_url: dishForm.image_url,
      is_veg: dishForm.is_veg,
      allergen_info: dishForm.allergen_info || null,
    };
    if (editingDish) {
      await api.patch(`/restaurant-portal/menu/${editingDish.id}`, payload);
      showToast('Dish updated', 'success');
    } else {
      await api.post('/restaurant-portal/menu', payload);
      showToast('Dish added to live menu', 'success');
    }
    setDishModal(false);
    loadRestaurants();
  };

  if (!activeRest) {
    return (
      <PortalShell portalTitle="Restaurant Portal" portalSubtitle="Partner kitchen workspace" navItems={navItems}>
        <EmptyCard title="No restaurant linked yet" description="Submit your restaurant application or ask Super Admin to link your owner account." />
      </PortalShell>
    );
  }

  return (
    <PortalShell
      portalTitle={activeRest.name}
      portalSubtitle={`${activeRest.approval_status} • ${activeRest.is_open ? 'Accepting orders' : 'Paused'}`}
      navItems={navItems}
      wsConnected={wsConnected}
      headerRight={
        <div className="flex items-center gap-2">
          <button
            onClick={playOrderChime}
            title="Test order chime"
            className="hidden h-9 w-9 items-center justify-center rounded-full border border-revborder bg-white text-chocolate sm:flex"
          >
            <Volume2 className="h-4 w-4" />
          </button>
          <button
            onClick={async () => {
              await api.patch(`/restaurant-portal/restaurants/${activeRest.id}`, { is_open: !activeRest.is_open });
              showToast(activeRest.is_open ? 'Kitchen paused' : 'Kitchen is now OPEN', 'info');
              loadRestaurants();
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold text-white ${activeRest.is_open ? 'bg-[#16834A]' : 'bg-[#DC2626]'}`}
          >
            {activeRest.is_open ? 'OPEN' : 'PAUSED'}
          </button>
        </div>
      }
    >
      {/* DASHBOARD */}
      {section === 'dashboard' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard label="Today Revenue" value={fmtInr(analytics.kpis.today_revenue)} sub={`Total: ${fmtInr(analytics.kpis.total_revenue)}`} icon={IndianRupee} highlight />
            <KpiCard label="Today Orders" value={analytics.kpis.today_orders} sub={`Total: ${analytics.kpis.total_orders}`} icon={ShoppingBag} />
            <KpiCard label="Avg Order Value" value={fmtInr(analytics.kpis.average_order_value)} icon={Wallet} />
            <KpiCard label="Rating" value={`${analytics.kpis.rating.toFixed(1)}★`} sub={`${analytics.kpis.review_count} reviews`} icon={Star} />
            <KpiCard label="New / Pending" value={analytics.kpis.pending_orders} icon={Clock} />
            <KpiCard label="Preparing" value={analytics.kpis.preparing_orders} icon={UtensilsCrossed} />
            <KpiCard label="Ready" value={analytics.kpis.ready_orders} icon={Bike} />
            <KpiCard label="Completed" value={analytics.kpis.completed_orders} sub={`Cancelled: ${analytics.kpis.cancelled_orders}`} icon={ShoppingBag} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <MiniBarChart title="Sales Trend (14 Days)" data={analytics.series} valueKey="revenue" prefix="₹" />
            <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
              <h3 className="mb-3 text-sm font-black text-chocolate">Best-Selling Dishes</h3>
              {analytics.popular_dishes.length === 0 ? (
                <p className="text-xs text-sectext">No sales data yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {analytics.popular_dishes.map((d) => (
                    <div key={d.name} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
                      <span className="font-bold text-chocolate">{d.name}</span>
                      <span className="font-semibold text-sectext">{d.qty} sold • {fmtInr(d.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LIVE ORDERS */}
      {section === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyCard title="No orders yet" description="New customer orders will ring and appear live here." />
          ) : (
            orders.map((o) => (
              <div key={o.id} className={`rounded-2xl border bg-white p-4 shadow-card sm:p-5 ${o.status === 'PLACED' ? 'border-[#FDD103] ring-2 ring-[#FFF2B8]' : 'border-revborder'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-chocolate">{o.order_number}</span>
                      <StatusBadge status={o.status} />
                      <StatusBadge status={o.payment_status} />
                    </div>
                    <p className="mt-1 text-xs text-sectext">{o.delivery_address} • {o.payment_method}</p>
                    <ul className="mt-2 space-y-0.5 text-xs font-semibold text-chocolate">
                      {o.items.map((i) => (
                        <li key={i.id}>{i.quantity}× {i.name} {i.customization ? <span className="font-normal text-sectext">({i.customization})</span> : null}</li>
                      ))}
                    </ul>
                    {o.special_instructions && (
                      <p className="mt-1.5 rounded-lg bg-lightyellow/70 px-2.5 py-1 text-[11px] font-semibold text-chocolate">Note: {o.special_instructions}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-black text-chocolate">{fmtInr(o.total_amount, 2)}</div>
                    <button onClick={() => setKotOrder(o)} className="mt-1 inline-flex items-center gap-1 rounded-full border border-revborder px-3 py-1 text-[11px] font-bold text-chocolate hover:border-brandyellow">
                      <Printer className="h-3.5 w-3.5" /> KOT
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {o.status === 'PLACED' && (
                    <>
                      <button onClick={() => advanceOrder(o.id, 'CONFIRMED')} className="rounded-full bg-[#16834A] px-4 py-2 text-xs font-extrabold text-white">Accept Order</button>
                      <button onClick={() => { setRejectOrder(o); setRejectReason(''); }} className="rounded-full bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white">Reject</button>
                    </>
                  )}
                  {o.status === 'CONFIRMED' && (
                    <button onClick={() => advanceOrder(o.id, 'PREPARING')} className="rounded-full bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate">Start Preparing</button>
                  )}
                  {o.status === 'PREPARING' && (
                    <button onClick={() => advanceOrder(o.id, 'READY_FOR_PICKUP')} className="rounded-full bg-chocolate px-4 py-2 text-xs font-extrabold text-white">Mark Ready for Pickup</button>
                  )}
                  {o.status === 'READY_FOR_PICKUP' && !o.delivery_partner_id && (
                    <button onClick={() => assignRider(o.id)} className="rounded-full bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate">Assign Nearest Rider</button>
                  )}
                </div>
              </div>
            ))
          )}

          <PortalModal open={Boolean(rejectOrder)} title={`Reject ${rejectOrder?.order_number || ''}`} onClose={() => setRejectOrder(null)}>
            <div className="space-y-3 text-xs">
              <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={3} placeholder="Reason (out of stock, kitchen overload, closing soon)..." className="revon-input" />
              <button onClick={() => { if (!rejectOrder) return; advanceOrder(rejectOrder.id, 'REJECTED', rejectReason || 'Rejected by kitchen'); setRejectOrder(null); }} className="w-full rounded-full bg-[#DC2626] py-2.5 font-extrabold text-white">Confirm Rejection</button>
            </div>
          </PortalModal>

          <PortalModal open={Boolean(kotOrder)} title={`Kitchen Order Ticket — ${kotOrder?.order_number || ''}`} onClose={() => setKotOrder(null)}>
            {kotOrder && (
              <div className="space-y-3 font-mono text-xs">
                <div className="border-b border-dashed pb-2">
                  <div className="font-bold">{activeRest.name}</div>
                  <div>{kotOrder.order_number} • {kotOrder.payment_method}</div>
                </div>
                {kotOrder.items.map((i) => (
                  <div key={i.id} className="flex justify-between">
                    <span>{i.quantity}× {i.name} {i.customization ? `[${i.customization}]` : ''}</span>
                    <span>{fmtInr(i.total_price)}</span>
                  </div>
                ))}
                {kotOrder.special_instructions && <div className="border-t border-dashed pt-2">NOTE: {kotOrder.special_instructions}</div>}
                <button onClick={() => window.print()} className="mt-3 w-full rounded-full bg-chocolate py-2 font-sans text-xs font-bold text-white">Print KOT</button>
              </div>
            )}
          </PortalModal>
        </div>
      )}

      {/* MENU MANAGER */}
      {section === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New menu section..." className="rounded-xl border border-revborder bg-white px-3 py-2 text-xs" />
              <button onClick={async () => { if (!newCatName.trim()) return; await api.post(`/restaurant-portal/${activeRest.id}/categories`, { name: newCatName }); setNewCatName(''); loadRestData(activeRest.id); }} className="rounded-xl border border-revborder bg-white px-3 py-2 text-xs font-bold">Add Category</button>
            </div>
            <button onClick={openNewDish} className="inline-flex items-center gap-1 rounded-full bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate"><Plus className="h-4 w-4" /> Add Dish</button>
          </div>

          {menuCats.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {menuCats.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-lightyellow px-3 py-1 text-xs font-bold">
                  {c.name}
                  <button onClick={async () => { await api.del(`/restaurant-portal/categories/${c.id}`); loadRestData(activeRest.id); }} className="text-red-700">×</button>
                </span>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(activeRest.menu_items || []).map((m) => (
              <div key={m.id} className={`rounded-2xl border bg-white p-4 shadow-card ${m.is_available ? 'border-revborder' : 'border-red-200 opacity-75'}`}>
                <div className="flex items-start gap-3">
                  <img src={m.image_url} alt={m.name} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-black text-chocolate">{m.name}</div>
                    <div className="text-[11px] text-sectext">{m.category_section} • {m.is_veg ? 'VEG' : 'NON-VEG'}</div>
                    <div className="mt-1 text-sm font-black text-chocolate">{fmtInr(m.discount_price ?? m.price)}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <button onClick={async () => { await api.patch(`/restaurant-portal/menu/${m.id}`, { is_available: !m.is_available }); loadRestaurants(); }} className={`rounded-full px-3 py-1 ${m.is_available ? 'bg-emerald-50 text-[#16834A]' : 'bg-red-50 text-[#DC2626]'}`}>
                    {m.is_available ? 'In Stock' : 'Out of Stock'}
                  </button>
                  <button onClick={() => { setEditingDish(m); setDishForm({ name: m.name, description: m.description, category_section: m.category_section, food_category_slug: m.food_category_slug, price: String(m.price), discount_price: m.discount_price ? String(m.discount_price) : '', image_url: m.image_url, is_veg: m.is_veg, allergen_info: m.allergen_info || '' }); setDishModal(true); }} className="rounded-full bg-lightyellow px-3 py-1 text-chocolate">Edit</button>
                  <button onClick={async () => { await api.del(`/restaurant-portal/menu/${m.id}`); loadRestaurants(); }} className="ml-auto text-red-700"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>

          <PortalModal open={dishModal} title={editingDish ? 'Edit Dish' : 'Add Dish'} onClose={() => setDishModal(false)} maxWidth="max-w-xl">
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <input placeholder="Dish Name *" value={dishForm.name} onChange={(e) => setDishForm((f) => ({ ...f, name: e.target.value }))} className="revon-input sm:col-span-2" />
                <input placeholder="Price ₹ *" type="number" value={dishForm.price} onChange={(e) => setDishForm((f) => ({ ...f, price: e.target.value }))} className="revon-input" />
                <input placeholder="Discount Price ₹ (optional)" type="number" value={dishForm.discount_price} onChange={(e) => setDishForm((f) => ({ ...f, discount_price: e.target.value }))} className="revon-input" />
                <input placeholder="Section (Starters, Main Course)" value={dishForm.category_section} onChange={(e) => setDishForm((f) => ({ ...f, category_section: e.target.value }))} className="revon-input" />
                <input placeholder="Category slug (biryani, pizza)" value={dishForm.food_category_slug} onChange={(e) => setDishForm((f) => ({ ...f, food_category_slug: e.target.value }))} className="revon-input" />
                <input placeholder="Image URL" value={dishForm.image_url} onChange={(e) => setDishForm((f) => ({ ...f, image_url: e.target.value }))} className="revon-input sm:col-span-2" />
                <input placeholder="Allergen info (nuts, dairy...)" value={dishForm.allergen_info} onChange={(e) => setDishForm((f) => ({ ...f, allergen_info: e.target.value }))} className="revon-input sm:col-span-2" />
                <textarea placeholder="Description" value={dishForm.description} onChange={(e) => setDishForm((f) => ({ ...f, description: e.target.value }))} rows={2} className="revon-input sm:col-span-2" />
                <label className="flex items-center gap-2 font-bold">
                  <input type="checkbox" checked={dishForm.is_veg} onChange={(e) => setDishForm((f) => ({ ...f, is_veg: e.target.checked }))} /> Vegetarian
                </label>
              </div>
              <button onClick={saveDish} className="w-full rounded-full bg-brandyellow py-2.5 font-extrabold text-chocolate">Save Dish</button>

              {editingDish && (
                <div className="space-y-3 border-t border-revborder pt-3">
                  <div>
                    <div className="mb-1 font-black">Portion Variants</div>
                    <div className="flex gap-2">
                      <input placeholder="Label (Half / Full)" value={variantDraft.label} onChange={(e) => setVariantDraft((v) => ({ ...v, label: e.target.value }))} className="revon-input flex-1 py-1.5" />
                      <input type="number" placeholder="+₹" value={variantDraft.price_delta} onChange={(e) => setVariantDraft((v) => ({ ...v, price_delta: e.target.value }))} className="revon-input w-20 py-1.5" />
                      <button onClick={async () => { await api.post(`/restaurant-portal/menu/${editingDish.id}/variants`, { label: variantDraft.label, price_delta: Number(variantDraft.price_delta) }); setVariantDraft({ label: '', price_delta: '0' }); loadRestaurants(); }} className="rounded-xl bg-chocolate px-3 font-bold text-white">Add</button>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 font-black">Add-ons</div>
                    <div className="flex gap-2">
                      <input placeholder="Extra Cheese / Raita" value={addonDraft.name} onChange={(e) => setAddonDraft((a) => ({ ...a, name: e.target.value }))} className="revon-input flex-1 py-1.5" />
                      <input type="number" placeholder="₹" value={addonDraft.price} onChange={(e) => setAddonDraft((a) => ({ ...a, price: e.target.value }))} className="revon-input w-20 py-1.5" />
                      <button onClick={async () => { await api.post(`/restaurant-portal/menu/${editingDish.id}/addons`, { name: addonDraft.name, price: Number(addonDraft.price) }); setAddonDraft({ name: '', price: '0' }); loadRestaurants(); }} className="rounded-xl bg-chocolate px-3 font-bold text-white">Add</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </PortalModal>
        </div>
      )}

      {/* AVAILABILITY & HOURS */}
      {section === 'availability' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
            <h3 className="text-sm font-black text-chocolate">Weekly Operating Hours</h3>
            <div className="mt-3 space-y-2 text-xs">
              {hours.map((h, i) => (
                <div key={h.day_of_week} className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas px-3 py-2">
                  <span className="w-12 font-black text-chocolate">{DAYS[h.day_of_week]}</span>
                  <input type="time" value={h.open_time} disabled={h.is_closed} onChange={(e) => setHours((prev) => prev.map((x, j) => (j === i ? { ...x, open_time: e.target.value } : x)))} className="rounded-lg border border-revborder px-2 py-1" />
                  <span>to</span>
                  <input type="time" value={h.close_time} disabled={h.is_closed} onChange={(e) => setHours((prev) => prev.map((x, j) => (j === i ? { ...x, close_time: e.target.value } : x)))} className="rounded-lg border border-revborder px-2 py-1" />
                  <label className="ml-auto flex items-center gap-1.5 font-semibold">
                    <input type="checkbox" checked={h.is_closed} onChange={(e) => setHours((prev) => prev.map((x, j) => (j === i ? { ...x, is_closed: e.target.checked } : x)))} /> Weekly Off
                  </label>
                </div>
              ))}
            </div>
            <button onClick={async () => { await api.put(`/restaurant-portal/${activeRest.id}/hours`, hours); showToast('Operating hours saved', 'success'); }} className="mt-4 rounded-full bg-brandyellow px-6 py-2.5 text-xs font-extrabold text-chocolate">Save Schedule</button>
          </div>
        </div>
      )}

      {/* PROFILE & COMPLIANCE */}
      {section === 'profile' && (
        <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
          <h3 className="mb-4 text-sm font-black text-chocolate">Restaurant Profile &amp; Compliance</h3>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            {[['name', 'Restaurant Name'], ['cuisines', 'Cuisines'], ['address', 'Street Address'], ['area', 'Area'], ['city', 'City'], ['opening_hours', 'Hours Text'], ['delivery_time_min', 'Min Prep (mins)'], ['delivery_time_max', 'Max Delivery (mins)'], ['delivery_fee', 'Delivery Fee (₹)'], ['packaging_fee', 'Packaging Fee (₹)'], ['fssai_license', 'FSSAI License'], ['gstin', 'GSTIN']].map(([key, label]) => (
              <label key={key} className="block">
                <span className="font-bold text-sectext">{label}</span>
                <input value={profileForm[key] || ''} onChange={(e) => setProfileForm((p) => ({ ...p, [key]: e.target.value }))} className="revon-input mt-1 py-2" />
              </label>
            ))}
            <label className="block sm:col-span-2">
              <span className="font-bold text-sectext">Description</span>
              <textarea value={profileForm.description || ''} onChange={(e) => setProfileForm((p) => ({ ...p, description: e.target.value }))} rows={3} className="revon-input mt-1" />
            </label>
          </div>
          <button
            onClick={async () => {
              await api.patch(`/restaurant-portal/restaurants/${activeRest.id}`, {
                ...profileForm,
                delivery_time_min: Number(profileForm.delivery_time_min) || 25,
                delivery_time_max: Number(profileForm.delivery_time_max) || 35,
                delivery_fee: Number(profileForm.delivery_fee) || 0,
                packaging_fee: Number(profileForm.packaging_fee) || 0,
              });
              showToast('Profile saved', 'success');
              loadRestaurants();
            }}
            className="mt-4 rounded-full bg-brandyellow px-6 py-2.5 text-xs font-extrabold text-chocolate"
          >
            Save Profile
          </button>
        </div>
      )}

      {/* FINANCE */}
      {section === 'finance' && finance && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Gross Sales" value={fmtInr(finance.gross_sales)} icon={IndianRupee} highlight />
            <KpiCard label="Commission" value={fmtInr(finance.commission_amount)} sub={`${finance.commission_rate}% rate`} icon={Wallet} />
            <KpiCard label="Net Earnings" value={fmtInr(finance.net_earnings)} icon={IndianRupee} />
            <KpiCard label="Delivered" value={finance.delivered_orders} sub={`${finance.pending_orders} active`} icon={ShoppingBag} />
          </div>
          <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
            <h3 className="mb-3 text-sm font-black text-chocolate">Settlement History</h3>
            {finance.settlements.length === 0 ? (
              <p className="text-xs text-sectext">No settlements generated yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {finance.settlements.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-xl bg-canvas p-3">
                    <div>
                      <div className="font-bold text-chocolate">{s.reference_id}</div>
                      <div className="text-sectext">Gross {fmtInr(s.gross_sales, 2)} • Comm {fmtInr(s.commission_amount, 2)}</div>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={s.status} />
                      <div className="mt-0.5 font-black text-chocolate">{fmtInr(s.net_payable, 2)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REVIEWS */}
      {section === 'reviews' && analytics && (
        <div className="space-y-3">
          {analytics.reviews.length === 0 ? (
            <EmptyCard title="No customer reviews yet" description="Reviews submitted after delivery will appear here." />
          ) : (
            analytics.reviews.map((rv) => (
              <div key={rv.id} className="rounded-2xl border border-revborder bg-white p-4 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-chocolate">{rv.user_name}</span>
                  <span className="rounded-full bg-lightyellow px-2.5 py-0.5 text-xs font-black">{rv.rating}★</span>
                </div>
                <p className="mt-1.5 text-xs text-sectext">{rv.comment}</p>
              </div>
            ))
          )}
        </div>
      )}
    </PortalShell>
  );
}

