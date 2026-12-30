import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bike,
  CheckCircle2,
  ClipboardList,
  HeadphonesIcon,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  Navigation,
  Power,
  ShieldCheck,
  Star,
  Wallet,
} from 'lucide-react';
import { api, openReconnectingSocket } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { SupportTicket } from '../../types';
import { PortalNavItem, PortalShell } from '../../components/portal/PortalShell';
import {
  EmptyCard,
  fmtInr,
  KpiCard,
  StatusBadge,
} from '../../components/portal/PortalUI';

interface DeliveryOffer {
  id: string;
  order_id: string;
  order_number: string;
  restaurant_name: string;
  restaurant_address?: string;
  delivery_address: string;
  distance_km?: number | null;
  payout_amount: number;
  expires_at: string;
}

interface DeliveryDashboardData {
  partner: {
    id: string;
    vehicle_type: string;
    vehicle_number?: string | null;
    driving_license_masked?: string | null;
    id_proof_type?: string | null;
    id_proof_masked?: string | null;
    bank_upi_id?: string | null;
    kyc_status: string;
    is_online: boolean;
    cod_cash_in_hand: number;
    total_earnings: number;
    rating: number;
  };
  kpis: Record<string, number>;
  active_order: {
    id: string;
    order_number: string;
    restaurant_name: string;
    restaurant_address?: string;
    restaurant_area?: string;
    restaurant_lat?: number | null;
    restaurant_lng?: number | null;
    delivery_address: string;
    delivery_lat?: number | null;
    delivery_lng?: number | null;
    status: string;
    total_amount: number;
    payment_method: string;
    tip_amount: number;
  } | null;
  history: {
    id: string;
    order_id: string;
    status: string;
    distance_km?: number | null;
    payout_amount: number;
    offered_at: string;
    completed: boolean;
  }[];
  payouts: {
    id: string;
    amount: number;
    status: string;
    reference_id?: string | null;
    created_at: string;
  }[];
}

export function DeliveryPortal() {
  const { pathname } = useLocation();
  const { showToast } = useToast();

  const section = pathname.split('/').filter(Boolean)[1] || 'home';

  const [wsConnected, setWsConnected] = useState(false);
  const [dash, setDash] = useState<DeliveryDashboardData | null>(null);
  const [offers, setOffers] = useState<DeliveryOffer[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [otp, setOtp] = useState('');
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'DELIVERY_ISSUE', description: '' });
  const [kycForm, setKycForm] = useState({
    vehicle_type: 'BIKE',
    vehicle_number: '',
    driving_license_masked: '',
    id_proof_type: 'AADHAAR',
    id_proof_masked: '',
    bank_upi_id: '',
  });

  const loadAll = async () => {
    try {
      const [d, o, t] = await Promise.all([
        api.get<DeliveryDashboardData>('/delivery/dashboard'),
        api.get<DeliveryOffer[]>('/delivery/offers'),
        api.get<SupportTicket[]>('/support/tickets'),
      ]);
      setDash(d);
      setOffers(o);
      setTickets(t);
      setKycForm({
        vehicle_type: d.partner.vehicle_type || 'BIKE',
        vehicle_number: d.partner.vehicle_number || '',
        driving_license_masked: d.partner.driving_license_masked || '',
        id_proof_type: d.partner.id_proof_type || 'AADHAAR',
        id_proof_masked: d.partner.id_proof_masked || '',
        bank_upi_id: d.partner.bank_upi_id || '',
      });
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Could not load partner dashboard', 'error');
    }
  };

  useEffect(() => {
    loadAll();
    const close = openReconnectingSocket(
      '/ws/delivery',
      (data) => {
        setWsConnected(true);
        const msg = data as { event?: string };
        if (msg.event === 'DELIVERY_OFFER') {
          showToast('New delivery request available!', 'success');
        }
        loadAll();
      },
      () => {
        setWsConnected(true);
        loadAll();
      }
    );
    setWsConnected(true);
    return () => {
      setWsConnected(false);
      close();
    };
  }, []);

  // Periodic GPS push ONLY while online & actively delivering (stops cleanly when offline)
  useEffect(() => {
    const activeId = dash?.active_order?.id;
    if (!dash?.partner.is_online || !activeId || !navigator.geolocation) return;

    const push = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          api
            .post('/delivery/location', {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              heading: pos.coords.heading ?? undefined,
              order_id: activeId,
            })
            .catch(() => {});
        },
        () => {}
      );
    };
    push();
    const id = window.setInterval(push, 8000);
    return () => window.clearInterval(id);
  }, [dash?.partner.is_online, dash?.active_order?.id]);

  const toggleOnline = async () => {
    if (!dash) return;
    try {
      await api.patch('/delivery/online', { is_online: !dash.partner.is_online });
      showToast(dash.partner.is_online ? 'You are now offline' : 'You are now ONLINE', 'success');
      loadAll();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Cannot change status', 'error');
    }
  };

  const advanceActive = async (status: string, code?: string) => {
    if (!dash?.active_order) return;
    try {
      await api.patch(`/orders/${dash.active_order.id}/status`, {
        status,
        delivery_otp: code || null,
      });
      setOtp('');
      showToast(status === 'DELIVERED' ? 'Delivery completed! Earnings updated.' : `Order ${status.replace(/_/g, ' ')}`, 'success');
      loadAll();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Update failed', 'error');
    }
  };

  const navItems: PortalNavItem[] = [
    { label: 'Home', to: '/delivery', icon: LayoutDashboard },
    { label: 'Requests', to: '/delivery/requests', icon: Bike, badge: offers.length },
    { label: 'Active', to: '/delivery/active', icon: Navigation, badge: dash?.active_order ? 1 : 0 },
    { label: 'Earnings', to: '/delivery/earnings', icon: Wallet },
    { label: 'History', to: '/delivery/history', icon: ClipboardList },
    { label: 'KYC', to: '/delivery/kyc', icon: ShieldCheck },
    { label: 'Support', to: '/delivery/support', icon: HeadphonesIcon },
  ];

  const active = dash?.active_order;

  return (
    <PortalShell
      portalTitle="Delivery Partner"
      portalSubtitle={dash?.partner.is_online ? 'Online & ready for orders' : 'Currently offline'}
      navItems={navItems}
      wsConnected={wsConnected}
      mobileBottomNav
      headerRight={
        <button
          onClick={toggleOnline}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition active:scale-95 ${
            dash?.partner.is_online ? 'bg-[#16834A]' : 'bg-chocolate'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {dash?.partner.is_online ? 'ONLINE' : 'GO ONLINE'}
        </button>
      }
    >
      {/* HOME */}
      {section === 'home' && dash && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-revborder bg-brandyellow p-4 shadow-sm">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-chocolate/80">KYC Status</div>
              <div className="mt-1"><StatusBadge status={dash.partner.kyc_status} /></div>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold text-chocolate/80">Today’s Earnings</div>
              <div className="text-2xl font-black text-chocolate">{fmtInr(dash.kpis.today_earnings)}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard label="Today Trips" value={dash.kpis.today_deliveries} sub={`Total: ${dash.kpis.total_deliveries}`} icon={Bike} />
            <KpiCard label="Weekly" value={fmtInr(dash.kpis.weekly_earnings)} icon={IndianRupee} />
            <KpiCard label="Monthly" value={fmtInr(dash.kpis.monthly_earnings)} icon={Wallet} />
            <KpiCard label="Rating" value={`${dash.kpis.avg_rating.toFixed(1)}★`} sub={`Tips: ${fmtInr(dash.kpis.tips_earned)}`} icon={Star} />
          </div>

          {active && (
            <div className="rounded-2xl border-2 border-[#FDD103] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-chocolate">Active: {active.order_number}</span>
                <StatusBadge status={active.status} />
              </div>
              <p className="mt-1 text-xs text-sectext">{active.restaurant_name} → {active.delivery_address}</p>
            </div>
          )}
        </div>
      )}

      {/* INCOMING REQUESTS */}
      {section === 'requests' && (
        <div className="space-y-3">
          {offers.length === 0 ? (
            <EmptyCard title="No pending delivery offers" description={dash?.partner.is_online ? 'Stay online — nearby orders will appear here live.' : 'Go Online to start receiving delivery requests.'} />
          ) : (
            offers.map((of) => (
              <div key={of.id} className="rounded-2xl border-2 border-[#FDD103] bg-white p-4 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-chocolate">{of.order_number}</span>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-black text-[#16834A]">Earn {fmtInr(of.payout_amount)}</span>
                </div>
                <div className="mt-2 space-y-1 text-xs text-sectext">
                  <div><strong className="text-chocolate">Pickup:</strong> {of.restaurant_name} {of.restaurant_address ? `• ${of.restaurant_address}` : ''}</div>
                  <div><strong className="text-chocolate">Drop:</strong> {of.delivery_address}</div>
                  {of.distance_km != null && <div><strong>Distance:</strong> {of.distance_km.toFixed(1)} km</div>}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <button
                    onClick={async () => {
                      await api.post(`/delivery/offers/${of.id}/reject`, {});
                      showToast('Offer declined', 'info');
                      loadAll();
                    }}
                    className="rounded-full border border-red-200 bg-red-50 py-3 text-xs font-extrabold text-red-700"
                  >
                    Reject
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await api.post(`/delivery/offers/${of.id}/accept`, {});
                        showToast('Delivery accepted! Head to restaurant.', 'success');
                        loadAll();
                      } catch (e: unknown) {
                        showToast(e instanceof Error ? e.message : 'Offer expired or claimed', 'error');
                        loadAll();
                      }
                    }}
                    className="rounded-full bg-[#16834A] py-3 text-xs font-extrabold text-white shadow-sm"
                  >
                    Accept Delivery
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ACTIVE DELIVERY WORKFLOW */}
      {section === 'active' && (
        <div className="space-y-4">
          {!active ? (
            <EmptyCard title="No active delivery" description="Accept a request from the Requests tab to start navigating." />
          ) : (
            <div className="space-y-4 rounded-2xl border border-revborder bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-base font-black text-chocolate">{active.order_number}</div>
                  <div className="text-xs text-sectext">{active.payment_method} • {fmtInr(active.total_amount)}</div>
                </div>
                <StatusBadge status={active.status} />
              </div>

              <div className="space-y-2 rounded-xl bg-canvas p-3.5 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#C99600]" />
                  <div>
                    <div className="font-black text-chocolate">Pickup: {active.restaurant_name}</div>
                    <div className="text-sectext">{active.restaurant_address || active.restaurant_area}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-2">
                  <Navigation className="mt-0.5 h-4 w-4 text-[#16834A]" />
                  <div>
                    <div className="font-black text-chocolate">Deliver to Customer</div>
                    <div className="text-sectext">{active.delivery_address}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(active.restaurant_address || active.restaurant_name)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-revborder bg-lightyellow/60 py-2.5 text-xs font-bold text-chocolate"
                >
                  <MapPin className="h-3.5 w-3.5" /> Nav to Restaurant
                </a>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(active.delivery_address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-xs font-bold text-[#16834A]"
                >
                  <Navigation className="h-3.5 w-3.5" /> Nav to Customer
                </a>
              </div>

              {active.status === 'DELIVERY_PARTNER_ASSIGNED' && (
                <button onClick={() => advanceActive('PICKED_UP')} className="w-full rounded-full bg-brandyellow py-3.5 text-sm font-black text-chocolate">
                  Confirm Pickup from Restaurant
                </button>
              )}
              {active.status === 'PICKED_UP' && (
                <button onClick={() => advanceActive('OUT_FOR_DELIVERY')} className="w-full rounded-full bg-chocolate py-3.5 text-sm font-black text-white">
                  Start Delivery (Out for Delivery)
                </button>
              )}
              {active.status === 'OUT_FOR_DELIVERY' && (
                <div className="space-y-3 rounded-xl border border-[#FDD103] bg-[#FFF9DC] p-4">
                  <label className="block text-xs font-black text-chocolate">Enter Customer 4-Digit Delivery OTP</label>
                  <input
                    value={otp}
                    maxLength={4}
                    inputMode="numeric"
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="revon-input text-center font-mono text-xl tracking-[0.5em]"
                  />
                  <button onClick={() => advanceActive('DELIVERED', otp)} className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#16834A] py-3.5 text-sm font-black text-white">
                    <CheckCircle2 className="h-4 w-4" /> Complete Delivery
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* EARNINGS */}
      {section === 'earnings' && dash && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Total Earnings" value={fmtInr(dash.kpis.total_earnings)} icon={IndianRupee} highlight />
            <KpiCard label="Tips Earned" value={fmtInr(dash.kpis.tips_earned)} icon={Star} />
            <KpiCard label="COD Cash in Hand" value={fmtInr(dash.partner.cod_cash_in_hand)} icon={Wallet} />
            <KpiCard label="Pending Payout" value={fmtInr(dash.kpis.pending_payout)} sub={`Paid: ${fmtInr(dash.kpis.paid_payout)}`} icon={Bike} />
          </div>
          <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
            <h3 className="mb-3 text-sm font-black text-chocolate">Payout History</h3>
            {dash.payouts.length === 0 ? (
              <p className="text-xs text-sectext">No payouts processed yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {dash.payouts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl bg-canvas p-3">
                    <div>
                      <div className="font-bold text-chocolate">{p.reference_id || p.id.slice(0, 8)}</div>
                      <div className="text-sectext">{p.created_at ? new Date(p.created_at).toLocaleDateString() : ''}</div>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={p.status} />
                      <div className="mt-0.5 font-black text-chocolate">{fmtInr(p.amount, 2)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HISTORY */}
      {section === 'history' && dash && (
        <div className="space-y-2.5">
          {dash.history.length === 0 ? (
            <EmptyCard title="No delivery history yet" description="Completed and declined assignments appear here." />
          ) : (
            dash.history.map((h) => (
              <div key={h.id} className="flex items-center justify-between rounded-2xl border border-revborder bg-white p-4 text-xs shadow-card">
                <div>
                  <div className="font-bold text-chocolate">Order {h.order_id.slice(0, 8)}</div>
                  <div className="text-sectext">{h.offered_at ? new Date(h.offered_at).toLocaleString() : ''} {h.distance_km != null ? `• ${h.distance_km} km` : ''}</div>
                </div>
                <div className="text-right">
                  <StatusBadge status={h.completed ? 'COMPLETED' : h.status} />
                  <div className="mt-0.5 font-black text-chocolate">{fmtInr(h.payout_amount)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* KYC & VEHICLE */}
      {section === 'kyc' && (
        <div className="rounded-2xl border border-revborder bg-white p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-black text-chocolate">Vehicle &amp; KYC Verification</h3>
            {dash && <StatusBadge status={dash.partner.kyc_status} />}
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <label className="block">
              <span className="font-bold text-sectext">Vehicle Type</span>
              <select value={kycForm.vehicle_type} onChange={(e) => setKycForm((f) => ({ ...f, vehicle_type: e.target.value }))} className="revon-input mt-1 py-2">
                <option value="BIKE">Bike</option><option value="SCOOTER">Scooter</option><option value="EV">EV</option><option value="CYCLE">Cycle</option>
              </select>
            </label>
            <label className="block">
              <span className="font-bold text-sectext">Vehicle Number</span>
              <input value={kycForm.vehicle_number} onChange={(e) => setKycForm((f) => ({ ...f, vehicle_number: e.target.value }))} placeholder="TN 09 AB 1234" className="revon-input mt-1 py-2" />
            </label>
            <label className="block">
              <span className="font-bold text-sectext">Driving Licence (masked)</span>
              <input value={kycForm.driving_license_masked} onChange={(e) => setKycForm((f) => ({ ...f, driving_license_masked: e.target.value }))} placeholder="TNXX XXXX 4321" className="revon-input mt-1 py-2" />
            </label>
            <label className="block">
              <span className="font-bold text-sectext">ID Proof Number (masked)</span>
              <input value={kycForm.id_proof_masked} onChange={(e) => setKycForm((f) => ({ ...f, id_proof_masked: e.target.value }))} placeholder="XXXX-XXXX-9012" className="revon-input mt-1 py-2" />
            </label>
            <label className="block sm:col-span-2">
              <span className="font-bold text-sectext">UPI ID / Bank Payout Ref</span>
              <input value={kycForm.bank_upi_id} onChange={(e) => setKycForm((f) => ({ ...f, bank_upi_id: e.target.value }))} placeholder="name@upi" className="revon-input mt-1 py-2" />
            </label>
          </div>
          <button
            onClick={async () => {
              await api.patch('/delivery/kyc', kycForm);
              showToast('KYC details submitted for Admin review', 'success');
              loadAll();
            }}
            className="mt-4 w-full rounded-full bg-brandyellow py-3 text-xs font-extrabold text-chocolate"
          >
            Submit / Update KYC
          </button>
        </div>
      )}

      {/* SUPPORT */}
      {section === 'support' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-revborder bg-white p-5 shadow-card text-xs">
            <h3 className="text-sm font-black text-chocolate">Report Issue to Support</h3>
            <select value={ticketForm.category} onChange={(e) => setTicketForm((t) => ({ ...t, category: e.target.value }))} className="revon-input py-2">
              <option value="DELIVERY_ISSUE">Delivery Issue</option><option value="PAYMENT_ISSUE">Payout / Payment Issue</option><option value="OTHER">Account Issue</option>
            </select>
            <input value={ticketForm.subject} onChange={(e) => setTicketForm((t) => ({ ...t, subject: e.target.value }))} placeholder="Brief subject" className="revon-input py-2" />
            <textarea value={ticketForm.description} onChange={(e) => setTicketForm((t) => ({ ...t, description: e.target.value }))} rows={3} placeholder="Describe the issue..." className="revon-input" />
            <button onClick={async () => { if (!ticketForm.subject.trim()) return; await api.post('/support/tickets', ticketForm); setTicketForm({ subject: '', category: 'DELIVERY_ISSUE', description: '' }); showToast('Support ticket created', 'success'); loadAll(); }} className="rounded-full bg-brandyellow px-6 py-2.5 font-extrabold text-chocolate">Submit Ticket</button>
          </div>
          {tickets.map((t) => (
            <div key={t.id} className="rounded-2xl border border-revborder bg-white p-4 text-xs shadow-card">
              <div className="flex justify-between"><span className="font-mono font-black text-[#B88600]">{t.ticket_number}</span><StatusBadge status={t.status} /></div>
              <div className="mt-1 font-bold text-chocolate">{t.subject}</div>
              <p className="text-sectext">{t.description}</p>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}

