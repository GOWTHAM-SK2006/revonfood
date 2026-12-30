import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bike,
  CheckCircle2,
  ClipboardList,
  Download,
  HeadphonesIcon,
  IndianRupee,
  LayoutDashboard,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Store,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { api, getToken, openReconnectingSocket } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalNavItem, PortalShell } from '../../components/portal/PortalShell';
import {
  EmptyCard,
  fmtInr,
  KpiCard,
  MiniBarChart,
  PortalModal,
  RoleBadge,
  StatusBadge,
} from '../../components/portal/PortalUI';

interface AdminAnalytics {
  kpis: Record<string, number>;
  series: { date: string; label: string; revenue: number; orders: number; new_customers: number }[];
  top_restaurants: { id: string; name: string; orders: number; revenue: number; rating: number }[];
  recent_orders: { id: string; order_number: string; restaurant_name: string; status: string; payment_status: string; total_amount: number; created_at: string }[];
  recent_registrations: { id: string; full_name: string; email: string; role: string; created_at: string }[];
}

interface AdminRestaurant {
  id: string;
  name: string;
  cuisines: string;
  area: string;
  city: string;
  rating: number;
  approval_status: string;
  is_open: boolean;
  commission_rate: number;
  fssai_license?: string | null;
  gstin?: string | null;
}

interface AdminRestaurantDetail extends AdminRestaurant {
  address: string;
  pan_number?: string | null;
  bank_account_holder?: string | null;
  bank_account_masked?: string | null;
  bank_ifsc?: string | null;
  documents: { id: string; doc_type: string; doc_number?: string; file_url: string; status: string; reviewer_notes?: string }[];
  recent_orders: { id: string; order_number: string; status: string; total_amount: number; created_at: string }[];
  settlements: { id: string; reference_id: string; net_payable: number; status: string }[];
}

interface AdminRider {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  vehicle_type: string;
  vehicle_number?: string | null;
  kyc_status: string;
  is_online: boolean;
  total_earnings: number;
}

interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role: string;
  is_active: boolean;
  orders_count: number;
  tickets_count: number;
  created_at: string;
}

interface AdminOrder {
  id: string;
  order_number: string;
  customer_name: string;
  restaurant_name: string;
  rider_name?: string | null;
  status: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  delivery_address: string;
  created_at: string;
}

interface AdminTicket {
  id: string;
  ticket_number: string;
  order_id?: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  description: string;
  internal_notes: string;
  created_at: string;
  messages: { id: string; sender_role: string; body: string; is_internal: boolean; created_at: string }[];
}

export function AdminPortal() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { showToast } = useToast();

  const section = (() => {
    const seg = pathname.split('/').filter(Boolean)[1] || 'overview';
    return seg;
  })();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [restaurants, setRestaurants] = useState<AdminRestaurant[]>([]);
  const [riders, setRiders] = useState<AdminRider[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [payments, setPayments] = useState<{ payments: Record<string, unknown>[]; refunds: Record<string, unknown>[] }>({ payments: [], refunds: [] });
  const [settlements, setSettlements] = useState<Record<string, unknown>[]>([]);
  const [payouts, setPayouts] = useState<Record<string, unknown>[]>([]);
  const [ledger, setLedger] = useState<Record<string, unknown>[]>([]);
  const [settings, setSettings] = useState<{ key: string; value: string; description: string }[]>([]);
  const [coupons, setCoupons] = useState<Record<string, unknown>[]>([]);
  const [banners, setBanners] = useState<Record<string, unknown>[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; slug: string; sort_order: number }[]>([]);
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);

  // Filters & modals
  const [restFilter, setRestFilter] = useState('');
  const [restStatus, setRestStatus] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRole, setUserRole] = useState('CUSTOMER');
  const [ticketStatus, setTicketStatus] = useState('');

  const [selectedRest, setSelectedRest] = useState<AdminRestaurantDetail | null>(null);
  const [commissionDraft, setCommissionDraft] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<AdminTicket | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyInternal, setReplyInternal] = useState(false);

  const [refundOrder, setRefundOrder] = useState<AdminOrder | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundAmt, setRefundAmt] = useState('');

  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', discount_type: 'PERCENT', discount_value: '20', min_order_amount: '199', max_discount: '120' });
  const [newBanner, setNewBanner] = useState({ eyebrow: 'REVON Exclusive', title: '', subtitle: '', cta_text: 'Order Now', cta_link: '/discover', image_url: '', position: 'HERO' });
  const [newCat, setNewCat] = useState({ name: '', slug: '', sort_order: 10 });
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});

  const loadSectionData = async () => {
    setLoading(true);
    try {
      const a = await api.get<AdminAnalytics>('/admin/analytics');
      setAnalytics(a);
      if (section === 'restaurants' && isSuperAdmin) {
        setRestaurants(await api.get<AdminRestaurant[]>('/admin/restaurants'));
      } else if (section === 'riders' && isSuperAdmin) {
        setRiders(await api.get<AdminRider[]>('/admin/riders'));
      } else if (section === 'customers') {
        const sp = new URLSearchParams();
        if (userRole) sp.set('role', userRole);
        if (userSearch.trim()) sp.set('q', userSearch.trim());
        setUsers(await api.get<AdminUser[]>(`/admin/users?${sp.toString()}`));
      } else if (section === 'orders') {
        const sp = new URLSearchParams();
        if (orderStatus) sp.set('status', orderStatus);
        if (orderSearch.trim()) sp.set('q', orderSearch.trim());
        setOrders(await api.get<AdminOrder[]>(`/admin/orders?${sp.toString()}`));
      } else if (section === 'finance' && isSuperAdmin) {
        const [p, st, po, lg] = await Promise.all([
          api.get<typeof payments>('/admin/payments'),
          api.get<Record<string, unknown>[]>('/admin/settlements'),
          api.get<Record<string, unknown>[]>('/admin/payouts'),
          api.get<Record<string, unknown>[]>('/admin/ledger'),
        ]);
        setPayments(p);
        setSettlements(st);
        setPayouts(po);
        setLedger(lg);
      } else if (section === 'config' && isSuperAdmin) {
        const [st, cp, bn, ct] = await Promise.all([
          api.get<typeof settings>('/admin/settings'),
          api.get<Record<string, unknown>[]>('/admin/coupons'),
          api.get<Record<string, unknown>[]>('/admin/banners'),
          api.get<typeof categories>('/admin/categories'),
        ]);
        setSettings(st);
        const drafts: Record<string, string> = {};
        st.forEach((s) => (drafts[s.key] = s.value));
        setSettingDrafts(drafts);
        setCoupons(cp);
        setBanners(bn);
        setCategories(ct);
      } else if (section === 'support') {
        setTickets(await api.get<AdminTicket[]>('/support/tickets'));
      } else if (section === 'audit' && isSuperAdmin) {
        setAuditLogs(await api.get<Record<string, unknown>[]>('/admin/audit-logs'));
      }
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Failed to load admin data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSectionData();
  }, [section, userRole, orderStatus]);

  useEffect(() => {
    const close = openReconnectingSocket(
      '/ws/admin',
      (data) => {
        setWsConnected(true);
        const msg = data as { event?: string };
        if (msg.event === 'NEW_ORDER' || msg.event === 'STATUS_UPDATED') {
          showToast(`Live update: ${msg.event.replace(/_/g, ' ')}`, 'info');
          loadSectionData();
        }
      },
      () => {
        setWsConnected(true);
        loadSectionData();
      }
    );
    setWsConnected(true);
    return () => {
      setWsConnected(false);
      close();
    };
  }, []);

  const navItems: PortalNavItem[] = [
    { label: 'Overview', to: '/admin', icon: LayoutDashboard, group: 'Main' },
    ...(isSuperAdmin
      ? [
          { label: 'Restaurants', to: '/admin/restaurants', icon: Store, group: 'Operations', badge: analytics?.kpis.pending_restaurants || 0 },
          { label: 'Delivery Partners', to: '/admin/riders', icon: Bike, group: 'Operations', badge: analytics?.kpis.pending_riders || 0 },
        ]
      : []),
    { label: 'Customers', to: '/admin/customers', icon: Users, group: 'Operations' },
    { label: 'Orders', to: '/admin/orders', icon: ShoppingBag, group: 'Operations', badge: analytics?.kpis.active_orders || 0 },
    ...(isSuperAdmin
      ? [
          { label: 'Finance & Ledger', to: '/admin/finance', icon: Wallet, group: 'Finance & System' },
          { label: 'Platform Config', to: '/admin/config', icon: Settings, group: 'Finance & System' },
        ]
      : []),
    { label: 'Support Tickets', to: '/admin/support', icon: HeadphonesIcon, group: 'Finance & System', badge: analytics?.kpis.open_tickets || 0 },
    ...(isSuperAdmin ? [{ label: 'Audit Logs', to: '/admin/audit', icon: Activity, group: 'Finance & System' }] : []),
  ];

  const sectionMeta: Record<string, { title: string; subtitle: string }> = {
    overview: { title: isSuperAdmin ? 'Super Admin' : 'Support Desk', subtitle: 'Platform overview, live revenue, approvals & growth' },
    restaurants: { title: 'Restaurant Management', subtitle: 'Applications, FSSAI/GST verification, commission rates & status' },
    riders: { title: 'Delivery Partners', subtitle: 'KYC verification, live availability & rider earnings' },
    customers: { title: 'Customers & Users', subtitle: 'Search profiles, orders, complaints & account controls' },
    orders: { title: 'Order Operations', subtitle: 'Monitor all platform orders, lifecycle & refunds' },
    finance: { title: 'Finance & Ledger', subtitle: 'Double-entry ledger, settlements, payouts & CSV exports' },
    config: { title: 'Platform Config', subtitle: 'Fees, tax settings, radius, coupons, categories & banners' },
    support: { title: 'Support Tickets', subtitle: 'Customer & partner conversations, priorities & resolution' },
    audit: { title: 'Audit Logs', subtitle: 'Immutable security & administrative action trail' },
  };
  const currentMeta = sectionMeta[section] || sectionMeta.overview;

  const downloadLedgerCsv = async () => {
    try {
      const token = getToken();
      const res = await fetch('/api/v1/admin/ledger/export', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'revon-financial-ledger.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Ledger CSV downloaded', 'success');
    } catch {
      showToast('Could not export CSV', 'error');
    }
  };

  const openRestaurantDetail = async (id: string) => {
    const det = await api.get<AdminRestaurantDetail>(`/admin/restaurants/${id}/details`);
    setSelectedRest(det);
    setCommissionDraft(String(det.commission_rate));
    setActionReason('');
  };

  const updateRestaurantApproval = async (id: string, status: string, commission?: number) => {
    await api.patch(`/admin/restaurants/${id}`, {
      approval_status: status,
      commission_rate: commission,
      reason: actionReason || undefined,
    });
    showToast(`Restaurant marked ${status}`, 'success');
    setSelectedRest(null);
    setActionReason('');
    loadSectionData();
  };

  const updateRiderKyc = async (id: string, kyc_status: string) => {
    await api.patch(`/admin/riders/${id}`, { kyc_status, reason: actionReason || undefined });
    showToast(`Rider KYC marked ${kyc_status}`, 'success');
    setActionReason('');
    loadSectionData();
  };

  const k = analytics?.kpis;

  return (
    <PortalShell
      portalTitle={currentMeta.title}
      portalSubtitle={currentMeta.subtitle}
      navItems={navItems}
      wsConnected={wsConnected}
      headerRight={
        <button
          onClick={loadSectionData}
          className="inline-flex items-center gap-1.5 rounded-full border border-revborder bg-white px-3.5 py-1.5 text-xs font-bold text-chocolate shadow-sm transition hover:border-brandyellow"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      {/* ==================== OVERVIEW ==================== */}
      {section === 'overview' && k && (
        <div className="space-y-5">
          {/* Executive Greeting & Quick Actions Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-revborder bg-white px-5 py-4 shadow-[0_4px_18px_-10px_rgba(56,37,29,0.1)]">
            <div>
              <h2 className="text-lg font-black tracking-[-0.02em] text-chocolate">
                Welcome back, {user?.full_name?.split(' ')[0] || 'Admin'}
              </h2>
              <p className="text-xs font-medium text-sectext">
                Here is what is happening across REVON right now — all metrics are live from PostgreSQL.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1.5 rounded-full bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate shadow-sm transition hover:brightness-95"
              >
                Live Orders <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              {isSuperAdmin && (
                <button
                  onClick={downloadLedgerCsv}
                  className="inline-flex items-center gap-1.5 rounded-full border border-revborder bg-canvas px-4 py-2 text-xs font-bold text-chocolate transition hover:border-brandyellow"
                >
                  <Download className="h-3.5 w-3.5" /> Export Ledger
                </button>
              )}
            </div>
          </div>

          {(k.pending_restaurants > 0 || k.pending_riders > 0 || k.pending_refunds > 0) && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#FDD103] bg-[#FFF2B8]/75 px-4 py-3 text-xs font-bold text-chocolate">
              <ShieldAlert className="h-4 w-4 text-[#B45309]" />
              <span>Pending action:</span>
              {k.pending_restaurants > 0 && (
                <Link to="/admin/restaurants" className="underline">
                  {k.pending_restaurants} restaurant {k.pending_restaurants === 1 ? 'approval' : 'approvals'}
                </Link>
              )}
              {k.pending_riders > 0 && (
                <Link to="/admin/riders" className="underline">
                  • {k.pending_riders} rider KYC {k.pending_riders === 1 ? 'approval' : 'approvals'}
                </Link>
              )}
              {k.pending_refunds > 0 && (
                <Link to="/admin/orders" className="underline">
                  • {k.pending_refunds} pending {k.pending_refunds === 1 ? 'refund' : 'refunds'}
                </Link>
              )}
            </div>
          )}

          {/* Tier 1: Primary Executive KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total Revenue"
              value={fmtInr(k.total_revenue)}
              sub={`Today: ${fmtInr(k.today_revenue)} • GST: ${fmtInr(k.gst_collected)}`}
              icon={IndianRupee}
              variant="hero"
              to={isSuperAdmin ? '/admin/finance' : undefined}
            />
            <KpiCard
              label="Platform Commission"
              value={fmtInr(k.platform_commission)}
              sub={`Platform fees: ${fmtInr(k.platform_fees)} • Delivery: ${fmtInr(k.delivery_charges)}`}
              icon={Wallet}
              variant="gold"
              to={isSuperAdmin ? '/admin/finance' : undefined}
            />
            <KpiCard
              label="Total Orders"
              value={k.total_orders}
              sub={`${k.today_orders} today • ${k.active_orders} active • ${k.completed_orders} delivered`}
              icon={ShoppingBag}
              to="/admin/orders"
            />
            <KpiCard
              label="Customers"
              value={k.total_customers}
              sub={`${k.total_users} total accounts across all roles`}
              icon={Users}
              to="/admin/customers"
            />
          </div>

          {/* Tier 2: Compact Operations Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <KpiCard
              compact
              label="Restaurants"
              value={k.total_restaurants}
              sub={`${k.active_restaurants} open • ${k.pending_restaurants} pending`}
              icon={Store}
              to={isSuperAdmin ? '/admin/restaurants' : undefined}
            />
            <KpiCard
              compact
              label="Delivery Fleet"
              value={k.total_delivery_partners}
              sub={`${k.online_delivery_partners} online • ${k.pending_riders} KYC`}
              icon={Bike}
              to={isSuperAdmin ? '/admin/riders' : undefined}
            />
            <KpiCard
              compact
              label="Cancelled"
              value={k.cancelled_orders}
              sub={k.total_orders ? `${Math.round((k.cancelled_orders / k.total_orders) * 100)}% cancel rate` : '0% cancel rate'}
              icon={ClipboardList}
              to="/admin/orders"
            />
            <KpiCard
              compact
              label="Pending Refunds"
              value={k.pending_refunds}
              sub={k.pending_refunds > 0 ? 'Needs review' : 'All settled'}
              icon={ShieldAlert}
              variant={k.pending_refunds > 0 ? 'alert' : 'default'}
              to={isSuperAdmin ? '/admin/finance' : undefined}
            />
            <KpiCard
              compact
              label="Open Tickets"
              value={k.open_tickets}
              sub={k.open_tickets > 0 ? 'Awaiting reply' : 'Inbox clear'}
              icon={HeadphonesIcon}
              variant={k.open_tickets > 0 ? 'alert' : 'default'}
              to="/admin/support"
            />
            <KpiCard
              compact
              label="GST Collected"
              value={fmtInr(k.gst_collected)}
              sub={`Delivery fees: ${fmtInr(k.delivery_charges)}`}
              icon={IndianRupee}
              to={isSuperAdmin ? '/admin/finance' : undefined}
            />
          </div>

          {/* 14-Day Analytics Charts */}
          <div className="grid gap-4 lg:grid-cols-3">
            <MiniBarChart title="Revenue Trend" subtitle="Last 14 days gross value" data={analytics!.series} valueKey="revenue" prefix="₹" />
            <MiniBarChart title="Order Volume" subtitle="Last 14 days confirmed orders" data={analytics!.series} valueKey="orders" />
            <MiniBarChart title="Customer Growth" subtitle="New signups over 14 days" data={analytics!.series} valueKey="new_customers" />
          </div>

          {/* Operational Snapshots */}
          <div className="grid items-stretch gap-4 lg:grid-cols-3">
            <div className="flex flex-col rounded-2xl border border-revborder bg-white p-5 shadow-[0_4px_18px_-10px_rgba(56,37,29,0.12)]">
              <div className="mb-3.5 flex items-center justify-between border-b border-revborder/80 pb-3">
                <h3 className="text-[15px] font-black text-chocolate">Top Restaurants</h3>
                {isSuperAdmin && (
                  <Link to="/admin/restaurants" className="text-[11px] font-extrabold text-[#B88600] hover:text-chocolate">
                    View all →
                  </Link>
                )}
              </div>
              <div className="flex-1 space-y-2.5">
                {analytics!.top_restaurants.length === 0 ? (
                  <p className="py-6 text-center text-xs text-sectext">No restaurant sales recorded yet.</p>
                ) : (
                  analytics!.top_restaurants.map((r, idx) => (
                    <div key={r.id} className="flex items-center gap-3 rounded-xl border border-revborder/60 bg-canvas/80 px-3 py-2.5 text-xs">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lightyellow text-[11px] font-black text-chocolate">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-chocolate">{r.name}</div>
                        <div className="text-[11px] text-sectext">
                          {r.orders === 1 ? '1 order' : `${r.orders} orders`} • {r.rating.toFixed(1)}★
                        </div>
                      </div>
                      <span className="font-black tabular-nums text-chocolate">{fmtInr(r.revenue)}</span>
                    </div>
                  ))
                )}
              </div>
              {analytics!.top_restaurants.length < 3 && (
                <p className="mt-4 rounded-xl bg-canvas px-3 py-2.5 text-center text-[11px] font-medium text-sectext">
                  More kitchens will rank here as customer orders complete.
                </p>
              )}
            </div>

            <div className="flex flex-col rounded-2xl border border-revborder bg-white p-5 shadow-[0_4px_18px_-10px_rgba(56,37,29,0.12)]">
              <div className="mb-3.5 flex items-center justify-between border-b border-revborder/80 pb-3">
                <h3 className="text-[15px] font-black text-chocolate">Recent Orders</h3>
                <Link to="/admin/orders" className="text-[11px] font-extrabold text-[#B88600] hover:text-chocolate">
                  View all →
                </Link>
              </div>
              <div className="flex-1 space-y-2.5">
                {analytics!.recent_orders.length === 0 ? (
                  <p className="py-6 text-center text-xs text-sectext">No orders placed yet.</p>
                ) : (
                  analytics!.recent_orders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-2.5 rounded-xl border border-revborder/60 bg-canvas/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-black text-chocolate">{o.order_number}</div>
                        <div className="truncate text-[11px] text-sectext">{o.restaurant_name}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <StatusBadge status={o.status} />
                        <div className="mt-1 font-black tabular-nums text-chocolate">{fmtInr(o.total_amount)}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {analytics!.recent_orders.length < 3 && (
                <p className="mt-4 rounded-xl bg-canvas px-3 py-2.5 text-center text-[11px] font-medium text-sectext">
                  Incoming customer orders stream live here via WebSockets.
                </p>
              )}
            </div>

            <div className="flex flex-col rounded-2xl border border-revborder bg-white p-5 shadow-[0_4px_18px_-10px_rgba(56,37,29,0.12)]">
              <div className="mb-3.5 flex items-center justify-between border-b border-revborder/80 pb-3">
                <h3 className="text-[15px] font-black text-chocolate">Recent Registrations</h3>
                <Link to="/admin/customers" className="text-[11px] font-extrabold text-[#B88600] hover:text-chocolate">
                  View all →
                </Link>
              </div>
              <div className="flex-1 space-y-2.5">
                {analytics!.recent_registrations.map((u) => (
                  <div key={u.id} className="flex items-center gap-2.5 rounded-xl border border-revborder/60 bg-canvas/80 px-3 py-2 text-xs">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lightyellow text-xs font-black text-chocolate">
                      {u.full_name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold text-chocolate">{u.full_name}</div>
                      <div className="truncate text-[10.5px] text-sectext">{u.email}</div>
                    </div>
                    <RoleBadge role={u.role} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== RESTAURANTS ==================== */}
      {section === 'restaurants' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-revborder bg-white px-3.5 py-2">
              <Search className="h-4 w-4 text-sectext" />
              <input value={restFilter} onChange={(e) => setRestFilter(e.target.value)} placeholder="Search restaurant, cuisine, or area..." className="w-full bg-transparent text-xs outline-none" />
            </div>
            <select value={restStatus} onChange={(e) => setRestStatus(e.target.value)} className="rounded-xl border border-revborder bg-white px-3 py-2 text-xs font-bold">
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-revborder bg-white shadow-card">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas text-[10.5px] uppercase tracking-wider text-sectext">
                <tr>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">FSSAI</th>
                  <th className="px-4 py-3">Comm.</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-revborder">
                {restaurants
                  .filter((r) => (restStatus === 'ALL' || r.approval_status === restStatus) && `${r.name} ${r.area} ${r.cuisines}`.toLowerCase().includes(restFilter.toLowerCase()))
                  .map((r) => (
                    <tr key={r.id} className="hover:bg-canvas/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-chocolate">{r.name}</div>
                        <div className="text-[11px] text-sectext">{r.cuisines} • {r.rating.toFixed(1)}★</div>
                      </td>
                      <td className="px-4 py-3 text-sectext">{r.area}, {r.city}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">{r.fssai_license || 'Pending'}</td>
                      <td className="px-4 py-3 font-bold">{r.commission_rate}%</td>
                      <td className="px-4 py-3"><StatusBadge status={r.approval_status} /></td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openRestaurantDetail(r.id)} className="rounded-full bg-brandyellow px-3 py-1 text-[11px] font-extrabold text-chocolate hover:brightness-95">
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <PortalModal open={Boolean(selectedRest)} title={selectedRest?.name || ''} onClose={() => setSelectedRest(null)} maxWidth="max-w-2xl">
            {selectedRest && (
              <div className="space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-canvas p-3">
                    <div className="font-bold text-sectext">Location &amp; Compliance</div>
                    <p className="mt-1 font-semibold text-chocolate">{selectedRest.address}</p>
                    <p className="mt-1">FSSAI: {selectedRest.fssai_license || 'Missing'} • GSTIN: {selectedRest.gstin || 'N/A'}</p>
                    <p>PAN: {selectedRest.pan_number || 'N/A'}</p>
                  </div>
                  <div className="rounded-xl bg-canvas p-3">
                    <div className="font-bold text-sectext">Settlement Bank (Masked)</div>
                    <p className="mt-1 font-semibold text-chocolate">{selectedRest.bank_account_holder || 'Not provided'}</p>
                    <p>A/C: {selectedRest.bank_account_masked || 'N/A'} • IFSC: {selectedRest.bank_ifsc || 'N/A'}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <label className="block">
                    <span className="font-bold text-sectext">Commission %</span>
                    <input type="number" step="0.5" value={commissionDraft} onChange={(e) => setCommissionDraft(e.target.value)} className="mt-1 w-28 rounded-xl border border-revborder px-3 py-1.5" />
                  </label>
                  <input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder="Rejection / suspension reason (optional)" className="flex-1 rounded-xl border border-revborder px-3 py-1.5" />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button onClick={() => updateRestaurantApproval(selectedRest.id, 'APPROVED', Number(commissionDraft))} className="rounded-full bg-[#16834A] px-4 py-2 font-bold text-white">Approve / Save Rate</button>
                  <button onClick={() => updateRestaurantApproval(selectedRest.id, 'REJECTED')} className="rounded-full bg-[#DC2626] px-4 py-2 font-bold text-white">Reject</button>
                  <button onClick={() => updateRestaurantApproval(selectedRest.id, 'SUSPENDED')} className="rounded-full border border-red-300 px-4 py-2 font-bold text-red-700">Suspend</button>
                </div>

                {selectedRest.documents.length > 0 && (
                  <div>
                    <h4 className="mb-2 font-black text-chocolate">KYC Documents</h4>
                    <div className="space-y-2">
                      {selectedRest.documents.map((d) => (
                        <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-revborder p-2.5">
                          <div>
                            <div className="font-bold">{d.doc_type} {d.doc_number ? `• ${d.doc_number}` : ''}</div>
                            <StatusBadge status={d.status} />
                          </div>
                          <div className="flex gap-1.5">
                            <button onClick={async () => { await api.patch(`/admin/restaurants/${selectedRest.id}/documents/${d.id}`, { status: 'VERIFIED' }); openRestaurantDetail(selectedRest.id); }} className="rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-[#16834A]">Verify</button>
                            <button onClick={async () => { await api.patch(`/admin/restaurants/${selectedRest.id}/documents/${d.id}`, { status: 'REJECTED' }); openRestaurantDetail(selectedRest.id); }} className="rounded-full bg-red-50 px-2.5 py-1 font-bold text-[#DC2626]">Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </PortalModal>
        </div>
      )}

      {/* ==================== DELIVERY PARTNERS ==================== */}
      {section === 'riders' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-revborder bg-white p-3">
            <input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder="Optional note/reason applied when rejecting or suspending a partner..." className="w-full text-xs outline-none" />
          </div>
          {riders.length === 0 ? (
            <EmptyCard title="No delivery partners registered" description="Partner applications will appear here for KYC verification." />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-revborder bg-white shadow-card">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas text-[10.5px] uppercase tracking-wider text-sectext">
                  <tr>
                    <th className="px-4 py-3">Partner</th>
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3">KYC</th>
                    <th className="px-4 py-3">Earnings</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-revborder">
                  {riders.map((rd) => (
                    <tr key={rd.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-chocolate">{rd.full_name}</div>
                        <div className="text-[11px] text-sectext">{rd.email}</div>
                      </td>
                      <td className="px-4 py-3">{rd.vehicle_type} {rd.vehicle_number ? `• ${rd.vehicle_number}` : ''}</td>
                      <td className="px-4 py-3"><StatusBadge status={rd.is_online ? 'ONLINE' : 'OFFLINE'} /></td>
                      <td className="px-4 py-3"><StatusBadge status={rd.kyc_status} /></td>
                      <td className="px-4 py-3 font-bold">{fmtInr(rd.total_earnings)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {rd.kyc_status !== 'APPROVED' && (
                            <button onClick={() => updateRiderKyc(rd.id, 'APPROVED')} className="rounded-full bg-[#16834A] px-3 py-1 text-[11px] font-bold text-white">Approve</button>
                          )}
                          {rd.kyc_status === 'PENDING' && (
                            <button onClick={() => updateRiderKyc(rd.id, 'REJECTED')} className="rounded-full bg-[#DC2626] px-3 py-1 text-[11px] font-bold text-white">Reject</button>
                          )}
                          {rd.kyc_status === 'APPROVED' && (
                            <button onClick={() => updateRiderKyc(rd.id, 'SUSPENDED')} className="rounded-full border border-red-200 px-3 py-1 text-[11px] font-bold text-red-700">Suspend</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== CUSTOMERS / USERS ==================== */}
      {section === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-revborder bg-white px-3.5 py-2">
              <Search className="h-4 w-4 text-sectext" />
              <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadSectionData()} placeholder="Search name, email, or phone..." className="w-full text-xs outline-none" />
            </div>
            <select value={userRole} onChange={(e) => setUserRole(e.target.value)} className="rounded-xl border border-revborder bg-white px-3 py-2 text-xs font-bold">
              <option value="CUSTOMER">Customers</option>
              <option value="RESTAURANT_OWNER">Restaurant Owners</option>
              <option value="DELIVERY_PARTNER">Delivery Partners</option>
              <option value="SUPPORT">Support</option>
              <option value="">All Roles</option>
            </select>
            <button onClick={loadSectionData} className="rounded-xl bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate">Search</button>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-revborder bg-white shadow-card">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas text-[10.5px] uppercase tracking-wider text-sectext">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Tickets</th>
                  <th className="px-4 py-3">Status</th>
                  {isSuperAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-revborder">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-chocolate">{u.full_name}</div>
                      <div className="text-[11px] text-sectext">{u.email} {u.phone ? `• ${u.phone}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{u.role.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3">{u.orders_count}</td>
                    <td className="px-4 py-3">{u.tickets_count}</td>
                    <td className="px-4 py-3"><StatusBadge status={u.is_active ? 'ACTIVE' : 'SUSPENDED'} /></td>
                    {isSuperAdmin && (
                      <td className="px-4 py-3 text-right">
                        {u.id !== user?.id && (
                          <button
                            onClick={async () => {
                              await api.patch(`/admin/users/${u.id}`, { is_active: !u.is_active });
                              showToast(u.is_active ? 'User suspended' : 'User reactivated', 'info');
                              loadSectionData();
                            }}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold ${u.is_active ? 'border border-red-200 text-red-700' : 'bg-[#16834A] text-white'}`}
                          >
                            {u.is_active ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== ORDERS ==================== */}
      {section === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-revborder bg-white px-3.5 py-2">
              <Search className="h-4 w-4 text-sectext" />
              <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadSectionData()} placeholder="Search order ID (RVN-...) or area..." className="w-full text-xs outline-none" />
            </div>
            <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)} className="rounded-xl border border-revborder bg-white px-3 py-2 text-xs font-bold">
              <option value="">All Statuses</option>
              {['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERY_PARTNER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED'].map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
            <button onClick={loadSectionData} className="rounded-xl bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate">Filter</button>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-revborder bg-white shadow-card">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas text-[10.5px] uppercase tracking-wider text-sectext">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer / Kitchen</th>
                  <th className="px-4 py-3">Rider</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-revborder">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-extrabold text-chocolate">{o.order_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-chocolate">{o.customer_name}</div>
                      <div className="text-[11px] text-sectext">{o.restaurant_name}</div>
                    </td>
                    <td className="px-4 py-3 text-sectext">{o.rider_name || 'Unassigned'}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{o.payment_method}</div>
                      <StatusBadge status={o.payment_status} />
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-3 font-black">{fmtInr(o.total_amount, 2)}</td>
                    <td className="px-4 py-3 text-right">
                      {o.payment_status === 'PAID' && o.payment_method !== 'COD' && (
                        <button
                          onClick={() => { setRefundOrder(o); setRefundAmt(String(o.total_amount)); setRefundReason(''); }}
                          className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-bold text-red-700"
                        >
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PortalModal open={Boolean(refundOrder)} title={`Refund ${refundOrder?.order_number || ''}`} onClose={() => setRefundOrder(null)}>
            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="font-bold text-sectext">Amount (₹)</span>
                <input type="number" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} className="revon-input mt-1 py-2" />
              </label>
              <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} rows={3} placeholder="Reason for refund..." className="revon-input" />
              <button
                onClick={async () => {
                  if (!refundOrder || refundReason.trim().length < 3) return;
                  try {
                    await api.post(`/payments/${refundOrder.id}/refund`, { amount: Number(refundAmt), reason: refundReason });
                    showToast('Refund initiated & recorded in ledger', 'success');
                    setRefundOrder(null);
                    loadSectionData();
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Refund failed', 'error');
                  }
                }}
                className="w-full rounded-full bg-[#DC2626] py-2.5 font-extrabold text-white"
              >
                Confirm Refund
              </button>
            </div>
          </PortalModal>
        </div>
      )}

      {/* ==================== FINANCE & LEDGER ==================== */}
      {section === 'finance' && isSuperAdmin && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <button onClick={async () => { const r = await api.post<{ settlements_created: number }>('/admin/settlements/generate', {}); showToast(`Created ${r.settlements_created} restaurant settlements`, 'success'); loadSectionData(); }} className="rounded-full bg-brandyellow px-4 py-2 text-xs font-extrabold text-chocolate">Generate Settlements</button>
            <button onClick={async () => { const r = await api.post<{ payouts_created: number }>('/admin/payouts/generate', {}); showToast(`Created ${r.payouts_created} rider payouts`, 'success'); loadSectionData(); }} className="rounded-full bg-chocolate px-4 py-2 text-xs font-extrabold text-white">Generate Rider Payouts</button>
            <button onClick={downloadLedgerCsv} className="inline-flex items-center gap-1.5 rounded-full border border-revborder bg-white px-4 py-2 text-xs font-bold text-chocolate hover:border-brandyellow">
              <Download className="h-3.5 w-3.5" /> Export Ledger CSV
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-revborder bg-white p-4 shadow-card">
              <h3 className="mb-3 text-sm font-black text-chocolate">Restaurant Settlements ({settlements.length})</h3>
              <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {settlements.map((s) => (
                  <div key={String(s.id)} className="flex items-center justify-between gap-2 rounded-xl bg-canvas p-3">
                    <div>
                      <div className="font-bold text-chocolate">{String(s.restaurant_name)}</div>
                      <div className="text-[10.5px] text-sectext">{String(s.reference_id)} • Net {fmtInr(Number(s.net_payable), 2)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={String(s.status)} />
                      {s.status !== 'PAID' && (
                        <button onClick={async () => { await api.patch(`/admin/settlements/${s.id}`, { status: 'PAID' }); loadSectionData(); }} className="rounded-full bg-[#16834A] px-2.5 py-1 text-[10px] font-bold text-white">Mark Paid</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-revborder bg-white p-4 shadow-card">
              <h3 className="mb-3 text-sm font-black text-chocolate">Delivery Partner Payouts ({payouts.length})</h3>
              <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {payouts.map((p) => (
                  <div key={String(p.id)} className="flex items-center justify-between gap-2 rounded-xl bg-canvas p-3">
                    <div>
                      <div className="font-bold text-chocolate">{String(p.partner_name)}</div>
                      <div className="text-[10.5px] text-sectext">{String(p.reference_id)} • {fmtInr(Number(p.amount), 2)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={String(p.status)} />
                      {p.status !== 'PAID' && (
                        <button onClick={async () => { await api.patch(`/admin/payouts/${p.id}`, { status: 'PAID' }); loadSectionData(); }} className="rounded-full bg-[#16834A] px-2.5 py-1 text-[10px] font-bold text-white">Mark Paid</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-revborder bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-black text-chocolate">Payments ({payments.payments.length}) &amp; Refunds ({payments.refunds.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas text-[10px] uppercase text-sectext">
                  <tr><th className="px-3 py-2">Order</th><th className="px-3 py-2">Provider</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-revborder">
                  {payments.payments.slice(0, 25).map((p) => (
                    <tr key={String(p.id)}>
                      <td className="px-3 py-2 font-bold">{String(p.order_number)}</td>
                      <td className="px-3 py-2">{String(p.provider)}</td>
                      <td className="px-3 py-2 font-bold">{fmtInr(Number(p.amount), 2)}</td>
                      <td className="px-3 py-2"><StatusBadge status={String(p.status)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-revborder bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-black text-chocolate">Double-Entry Financial Ledger ({ledger.length})</h3>
            <div className="max-h-72 overflow-y-auto text-xs">
              <table className="w-full text-left">
                <thead className="bg-canvas text-[10px] uppercase text-sectext">
                  <tr><th className="px-3 py-2">Type</th><th className="px-3 py-2">Debit</th><th className="px-3 py-2">Credit</th><th className="px-3 py-2">Description</th></tr>
                </thead>
                <tbody className="divide-y divide-revborder">
                  {ledger.map((l) => (
                    <tr key={String(l.id)}>
                      <td className="px-3 py-2 font-bold">{String(l.entry_type)}</td>
                      <td className="px-3 py-2 font-mono">{fmtInr(Number(l.debit), 2)}</td>
                      <td className="px-3 py-2 font-mono">{fmtInr(Number(l.credit), 2)}</td>
                      <td className="px-3 py-2 text-sectext">{String(l.description)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PLATFORM CONFIG ==================== */}
      {section === 'config' && isSuperAdmin && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
            <h3 className="text-sm font-black text-chocolate">Platform Fees, COD, Radius &amp; Tax Settings</h3>
            <p className="mb-3 text-[11px] text-sectext">Verify tax &amp; commission changes with your Chartered Accountant before enabling in production.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['platform_fee', 'Platform Fee (₹)'],
                ['cod_enabled', 'COD Enabled (true/false)'],
                ['cod_max_amount', 'COD Max Order (₹)'],
                ['delivery_radius_km', 'Delivery Radius (km)'],
                ['min_order_amount', 'Default Min Order (₹)'],
                ['serviceable_pincodes', 'Serviceable PINs (comma)'],
                ...settings.filter((s) => !['platform_fee', 'cod_enabled', 'cod_max_amount', 'delivery_radius_km', 'min_order_amount', 'serviceable_pincodes'].includes(s.key)).map((s) => [s.key, s.key]),
              ].map(([key, label]) => (
                <div key={key} className="flex items-end gap-2">
                  <label className="flex-1 text-xs">
                    <span className="font-bold text-sectext">{label}</span>
                    <input value={settingDrafts[key] ?? ''} onChange={(e) => setSettingDrafts((d) => ({ ...d, [key]: e.target.value }))} className="revon-input mt-1 py-2 text-xs" />
                  </label>
                  <button onClick={async () => { await api.put(`/admin/settings/${key}`, { value: settingDrafts[key] ?? '' }); showToast(`${label} saved`, 'success'); }} className="rounded-xl bg-brandyellow px-3 py-2 text-xs font-extrabold text-chocolate">Save</button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
              <h3 className="mb-3 text-sm font-black text-chocolate">Coupons ({coupons.length})</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input placeholder="Code (SAVE20)" value={newCoupon.code} onChange={(e) => setNewCoupon((c) => ({ ...c, code: e.target.value.toUpperCase() }))} className="revon-input py-2" />
                <input placeholder="Title" value={newCoupon.title} onChange={(e) => setNewCoupon((c) => ({ ...c, title: e.target.value }))} className="revon-input py-2" />
                <select value={newCoupon.discount_type} onChange={(e) => setNewCoupon((c) => ({ ...c, discount_type: e.target.value }))} className="revon-input py-2">
                  <option value="PERCENT">PERCENT</option><option value="FLAT">FLAT</option>
                </select>
                <input type="number" placeholder="Value" value={newCoupon.discount_value} onChange={(e) => setNewCoupon((c) => ({ ...c, discount_value: e.target.value }))} className="revon-input py-2" />
                <input type="number" placeholder="Min Order" value={newCoupon.min_order_amount} onChange={(e) => setNewCoupon((c) => ({ ...c, min_order_amount: e.target.value }))} className="revon-input py-2" />
                <button onClick={async () => { await api.post('/admin/coupons', { ...newCoupon, discount_value: Number(newCoupon.discount_value), min_order_amount: Number(newCoupon.min_order_amount), max_discount: Number(newCoupon.max_discount) || null }); setNewCoupon({ code: '', title: '', discount_type: 'PERCENT', discount_value: '20', min_order_amount: '199', max_discount: '120' }); showToast('Coupon created', 'success'); loadSectionData(); }} className="rounded-xl bg-brandyellow font-extrabold text-chocolate">Add Coupon</button>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {coupons.map((c) => (
                  <div key={String(c.id)} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2">
                    <div>
                      <span className="font-mono font-black">{String(c.code)}</span> • {String(c.discount_type)} {String(c.discount_value)} ({String(c.usage_count)}/{String(c.usage_limit)})
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={async () => { await api.patch(`/admin/coupons/${c.id}`, { is_active: !c.is_active }); loadSectionData(); }} className="rounded-full bg-lightyellow px-2.5 py-0.5 text-[10px] font-bold">{c.is_active ? 'Disable' : 'Enable'}</button>
                      <button onClick={async () => { await api.del(`/admin/coupons/${c.id}`); loadSectionData(); }} className="text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
              <h3 className="mb-3 text-sm font-black text-chocolate">Food Categories ({categories.length})</h3>
              <div className="flex gap-2 text-xs">
                <input placeholder="Name" value={newCat.name} onChange={(e) => setNewCat((c) => ({ ...c, name: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-') }))} className="revon-input flex-1 py-2" />
                <button onClick={async () => { await api.post('/admin/categories', newCat); setNewCat({ name: '', slug: '', sort_order: 10 }); loadSectionData(); }} className="rounded-xl bg-brandyellow px-4 font-extrabold text-chocolate">Add</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <span key={cat.id} className="inline-flex items-center gap-1.5 rounded-full border border-revborder bg-canvas px-3 py-1 text-xs font-bold">
                    {cat.name}
                    <button onClick={async () => { await api.del(`/admin/categories/${cat.id}`); loadSectionData(); }} className="text-red-600">×</button>
                  </span>
                ))}
              </div>

              <h3 className="mb-2 mt-5 text-sm font-black text-chocolate">Homepage Banners ({banners.length})</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input placeholder="Title" value={newBanner.title} onChange={(e) => setNewBanner((b) => ({ ...b, title: e.target.value }))} className="revon-input py-2" />
                <input placeholder="Image URL" value={newBanner.image_url} onChange={(e) => setNewBanner((b) => ({ ...b, image_url: e.target.value }))} className="revon-input py-2" />
                <input placeholder="Subtitle" value={newBanner.subtitle} onChange={(e) => setNewBanner((b) => ({ ...b, subtitle: e.target.value }))} className="revon-input col-span-2 py-2" />
                <button onClick={async () => { await api.post('/admin/banners', newBanner); setNewBanner({ eyebrow: 'REVON Exclusive', title: '', subtitle: '', cta_text: 'Order Now', cta_link: '/discover', image_url: '', position: 'HERO' }); loadSectionData(); }} className="col-span-2 rounded-xl bg-chocolate py-2 font-bold text-white">Add Banner</button>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {banners.map((b) => (
                  <div key={String(b.id)} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-1.5">
                    <span className="truncate font-bold">{String(b.title)}</span>
                    <div className="flex gap-2">
                      <button onClick={async () => { await api.patch(`/admin/banners/${b.id}`, { is_active: !b.is_active }); loadSectionData(); }} className="text-[10px] font-bold text-[#B88600]">{b.is_active ? 'Hide' : 'Show'}</button>
                      <button onClick={async () => { await api.del(`/admin/banners/${b.id}`); loadSectionData(); }} className="text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUPPORT TICKETS ==================== */}
      {section === 'support' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {['', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((st) => (
              <button key={st || 'ALL'} onClick={() => setTicketStatus(st)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${ticketStatus === st ? 'bg-brandyellow text-chocolate' : 'border border-revborder bg-white text-sectext'}`}>
                {st || 'ALL'}
              </button>
            ))}
          </div>
          <div className="space-y-2.5">
            {tickets.filter((t) => !ticketStatus || t.status === ticketStatus).map((t) => (
              <div key={t.id} onClick={() => setSelectedTicket(t)} className="cursor-pointer rounded-2xl border border-revborder bg-white p-4 shadow-card transition hover:border-brandyellow">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black text-[#B88600]">{t.ticket_number}</span>
                    <StatusBadge status={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                  <span className="text-[11px] text-sectext">{t.messages.length} replies</span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-chocolate">{t.subject}</div>
                <p className="text-xs text-sectext">{t.description}</p>
              </div>
            ))}
          </div>

          <PortalModal open={Boolean(selectedTicket)} title={selectedTicket?.ticket_number || ''} onClose={() => setSelectedTicket(null)}>
            {selectedTicket && (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="text-sm font-black text-chocolate">{selectedTicket.subject}</div>
                  <p className="mt-1 text-sectext">{selectedTicket.description}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((st) => (
                    <button key={st} onClick={async () => { await api.patch(`/support/tickets/${selectedTicket.id}`, { status: st }); showToast(`Ticket ${st}`, 'success'); const fresh = await api.get<AdminTicket[]>('/support/tickets'); setTickets(fresh); setSelectedTicket(fresh.find((x) => x.id === selectedTicket.id) || null); }} className={`rounded-full px-3 py-1 text-[10.5px] font-bold ${selectedTicket.status === st ? 'bg-chocolate text-white' : 'bg-lightyellow text-chocolate'}`}>
                      {st}
                    </button>
                  ))}
                </div>
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl bg-canvas p-3">
                  {selectedTicket.messages.length === 0 ? <p className="text-sectext">No messages yet.</p> : selectedTicket.messages.map((m) => (
                    <div key={m.id} className={`rounded-xl p-2.5 ${m.is_internal ? 'border border-amber-300 bg-amber-50' : 'bg-white'}`}>
                      <div className="font-bold text-chocolate">{m.sender_role} {m.is_internal ? '(Internal)' : ''}</div>
                      <p className="mt-0.5">{m.body}</p>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <textarea value={replyBody} onChange={(e) => setReplyBody(e.target.value)} rows={2} placeholder="Write reply or internal note..." className="revon-input" />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 font-bold">
                      <input type="checkbox" checked={replyInternal} onChange={(e) => setReplyInternal(e.target.checked)} /> Internal note
                    </label>
                    <button onClick={async () => { if (!replyBody.trim()) return; await api.post(`/support/tickets/${selectedTicket.id}/messages`, { body: replyBody, is_internal: replyInternal }); setReplyBody(''); const fresh = await api.get<AdminTicket[]>('/support/tickets'); setTickets(fresh); setSelectedTicket(fresh.find((x) => x.id === selectedTicket.id) || null); }} className="rounded-full bg-brandyellow px-4 py-1.5 font-extrabold text-chocolate">Send</button>
                  </div>
                </div>
              </div>
            )}
          </PortalModal>
        </div>
      )}

      {/* ==================== AUDIT LOGS ==================== */}
      {section === 'audit' && isSuperAdmin && (
        <div className="overflow-x-auto rounded-2xl border border-revborder bg-white shadow-card">
          <table className="w-full text-left text-xs">
            <thead className="bg-canvas text-[10.5px] uppercase text-sectext">
              <tr><th className="px-4 py-3">Action</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">Time</th></tr>
            </thead>
            <tbody className="divide-y divide-revborder">
              {auditLogs.map((a) => (
                <tr key={String(a.id)}>
                  <td className="px-4 py-3 font-bold text-chocolate"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-[#16834A]" />{String(a.action)}</td>
                  <td className="px-4 py-3">{String(a.actor_role)}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">{String(a.entity_type)} {a.entity_id ? `• ${String(a.entity_id).slice(0, 8)}` : ''}</td>
                  <td className="px-4 py-3 text-sectext">{a.created_at ? new Date(String(a.created_at)).toLocaleString() : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}

