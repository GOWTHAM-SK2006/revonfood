import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  HeadphonesIcon,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Address, PaymentRecord, Restaurant, SupportTicket } from '../types';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@revon.app' },
  { label: 'Restaurant Owner', email: 'restaurant@revon.app' },
  { label: 'Delivery Partner', email: 'delivery@revon.app' },
  { label: 'Support Executive', email: 'support@revon.app' },
  { label: 'Super Admin', email: 'admin@revon.app' },
];

type Tab = 'profile' | 'addresses' | 'favourites' | 'payments' | 'support' | 'privacy';

export function AccountPage() {
  const { user, authConfig, login, register, logout, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('CUSTOMER');
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<Tab>('profile');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [favs, setFavs] = useState<Restaurant[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [newAddr, setNewAddr] = useState({ label: 'Home', line1: '', area: '', city: 'Chennai', pincode: '600045' });
  const [newTicket, setNewTicket] = useState({ subject: '', description: '' });
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });

  useEffect(() => {
    if (!user) return;
    setEditName(user.full_name);
    setEditPhone(user.phone || '');
    api.get<Address[]>('/addresses').then(setAddresses).catch(() => {});
    api.get<{ restaurants: Restaurant[] }>('/favourites').then((r) => setFavs(r.restaurants)).catch(() => {});
    api.get<PaymentRecord[]>('/payments/history').then(setPayments).catch(() => {});
    api.get<SupportTicket[]>('/support/tickets').then(setTickets).catch(() => {});
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        showToast('Signed in successfully', 'success');
      } else {
        await register({
          full_name: fullName,
          email,
          phone,
          password,
          role,
          privacy_consent: consent,
        });
        showToast('Account created!', 'success');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-softborder bg-white p-6 shadow-soft">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amberbrand text-2xl font-bold text-white">
              {user.full_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="font-serif text-2xl font-bold text-chocolate">{user.full_name}</h1>
              <p className="text-sm text-mocha">{user.email}</p>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-champagne/70 px-3 py-0.5 text-xs font-semibold text-chocolate">
                <ShieldCheck className="h-3.5 w-3.5 text-amberbrand" />
                {user.role.replace(/_/g, ' ')}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-full bg-chocolate px-4 py-2 text-xs font-semibold text-cream hover:bg-amberbrand"
            >
              <LayoutDashboard className="h-4 w-4" /> Portal
            </Link>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-full border border-softborder px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>

        {/* Account Tabs */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {(
            [
              ['profile', 'Profile'],
              ['addresses', 'Addresses'],
              ['favourites', 'Favourites'],
              ['payments', 'Payments'],
              ['support', 'Support'],
              ['privacy', 'Privacy (DPDP)'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition ${
                tab === k
                  ? 'border-amberbrand bg-amberbrand text-white'
                  : 'border-softborder bg-white text-mocha'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'profile' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-3">
              <h2 className="font-serif text-xl font-bold text-chocolate">Edit Profile</h2>
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none"
              />
              <input
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="+91 phone number"
                className="w-full rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none"
              />
              <button
                onClick={async () => {
                  await api.patch('/auth/me', { full_name: editName, phone: editPhone });
                  await refreshUser();
                  showToast('Profile saved', 'success');
                }}
                className="rounded-full bg-amberbrand px-5 py-2.5 text-xs font-bold text-white"
              >
                Save Changes
              </button>
            </div>
            <div className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-3">
              <h2 className="font-serif text-xl font-bold text-chocolate">Change Password</h2>
              <input
                type="password"
                value={pwForm.current_password}
                onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
                placeholder="Current password"
                className="w-full rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none"
              />
              <input
                type="password"
                value={pwForm.new_password}
                onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
                placeholder="New password (min 8 chars)"
                className="w-full rounded-xl border border-softborder bg-cream px-3.5 py-2.5 text-sm outline-none"
              />
              <button
                onClick={async () => {
                  try {
                    await api.post('/auth/change-password', pwForm);
                    setPwForm({ current_password: '', new_password: '' });
                    showToast('Password updated', 'success');
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Failed', 'error');
                  }
                }}
                className="rounded-full bg-chocolate px-5 py-2.5 text-xs font-bold text-cream"
              >
                Update Password
              </button>
            </div>
          </div>
        )}

        {tab === 'addresses' && (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between rounded-2xl border border-softborder bg-white p-4 shadow-card"
                >
                  <div className="flex gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-amberbrand" />
                    <div>
                      <div className="text-sm font-bold text-chocolate">{a.label}</div>
                      <div className="text-xs text-mocha">
                        {a.line1}, {a.area}, {a.city} - {a.pincode}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await api.del(`/addresses/${a.id}`);
                      setAddresses((prev) => prev.filter((x) => x.id !== a.id));
                    }}
                    className="text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="rounded-3xl border border-softborder bg-cardlight p-5 space-y-3">
              <h3 className="font-serif text-lg font-bold text-chocolate">Add New Address</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={newAddr.label}
                  onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Label (Home / Work)"
                  className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm"
                />
                <input
                  value={newAddr.pincode}
                  onChange={(e) => setNewAddr((p) => ({ ...p, pincode: e.target.value }))}
                  placeholder="Pincode"
                  className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm"
                />
                <input
                  value={newAddr.line1}
                  onChange={(e) => setNewAddr((p) => ({ ...p, line1: e.target.value }))}
                  placeholder="Flat, building, street"
                  className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  value={newAddr.area}
                  onChange={(e) => setNewAddr((p) => ({ ...p, area: e.target.value }))}
                  placeholder="Area"
                  className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm"
                />
                <input
                  value={newAddr.city}
                  onChange={(e) => setNewAddr((p) => ({ ...p, city: e.target.value }))}
                  placeholder="City"
                  className="rounded-xl border border-softborder bg-white px-3 py-2 text-sm"
                />
              </div>
              <button
                onClick={async () => {
                  const created = await api.post<Address>('/addresses', newAddr);
                  setAddresses((p) => [...p, created]);
                  setNewAddr({ label: 'Home', line1: '', area: '', city: 'Chennai', pincode: '600045' });
                  showToast('Address added', 'success');
                }}
                className="rounded-full bg-amberbrand px-5 py-2 text-xs font-bold text-white"
              >
                Save Address
              </button>
            </div>
          </div>
        )}

        {tab === 'favourites' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {favs.length === 0 ? (
              <p className="text-sm text-mocha">No favourite restaurants saved yet.</p>
            ) : (
              favs.map((r) => (
                <Link
                  key={r.id}
                  to={`/restaurant/${r.slug}`}
                  className="flex items-center gap-3 rounded-2xl border border-softborder bg-white p-3 shadow-card"
                >
                  <img src={r.cover_image} alt={r.name} className="h-16 w-16 rounded-xl object-cover" />
                  <div>
                    <div className="flex items-center gap-1 text-sm font-bold text-chocolate">
                      <Heart className="h-3.5 w-3.5 fill-amberbrand text-amberbrand" /> {r.name}
                    </div>
                    <div className="text-xs text-mocha">{r.cuisines}</div>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="overflow-hidden rounded-3xl border border-softborder bg-white shadow-card">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream uppercase tracking-wider text-mocha">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-softborder">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-mocha">
                      <CreditCard className="mx-auto mb-1 h-5 w-5 opacity-50" /> No payment records yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-bold text-chocolate">{p.order_number}</td>
                      <td className="px-4 py-3">{p.provider}</td>
                      <td className="px-4 py-3 font-semibold">₹{p.amount.toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-champagne/60 px-2.5 py-0.5 font-bold">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'support' && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-softborder bg-cardlight p-5 space-y-3">
              <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-chocolate">
                <HeadphonesIcon className="h-5 w-5 text-amberbrand" /> Raise a Support Ticket
              </h3>
              <input
                value={newTicket.subject}
                onChange={(e) => setNewTicket((t) => ({ ...t, subject: e.target.value }))}
                placeholder="Subject (e.g., Missing item or refund status)"
                className="w-full rounded-xl border border-softborder bg-white px-3.5 py-2.5 text-sm"
              />
              <textarea
                value={newTicket.description}
                onChange={(e) => setNewTicket((t) => ({ ...t, description: e.target.value }))}
                rows={2}
                placeholder="Describe your issue..."
                className="w-full rounded-xl border border-softborder bg-white p-3 text-sm"
              />
              <button
                onClick={async () => {
                  await api.post('/support/tickets', newTicket);
                  setNewTicket({ subject: '', description: '' });
                  const list = await api.get<SupportTicket[]>('/support/tickets');
                  setTickets(list);
                  showToast('Support ticket submitted', 'success');
                }}
                className="rounded-full bg-amberbrand px-5 py-2 text-xs font-bold text-white"
              >
                Submit Ticket
              </button>
            </div>
            <div className="space-y-2">
              {tickets.map((t) => (
                <div key={t.id} className="rounded-2xl border border-softborder bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amberbrand">{t.ticket_number}</span>
                    <span className="rounded-full bg-champagne/60 px-2.5 py-0.5 font-bold">{t.status}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-chocolate">{t.subject}</div>
                  <p className="text-xs text-mocha">{t.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-4">
            <h2 className="font-serif text-xl font-bold text-chocolate">Privacy &amp; Data (DPDP Act 2023)</h2>
            <p className="text-xs text-mocha">
              You can export your stored personal data or request anonymization and account deletion anytime.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={async () => {
                  const data = await api.get('/auth/privacy/export');
                  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'revon-my-data.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="rounded-full border border-softborder bg-cream px-5 py-2 text-xs font-bold text-chocolate"
              >
                Download My Data (JSON)
              </button>
              <button
                onClick={async () => {
                  if (!window.confirm('Deactivate and anonymize your account? This cannot be undone.')) return;
                  await api.del('/auth/privacy/delete-account');
                  await logout();
                  showToast('Account deactivated', 'info');
                }}
                className="rounded-full bg-red-700 px-5 py-2 text-xs font-bold text-white"
              >
                Delete My Account
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="rounded-3xl border border-softborder bg-white p-6 shadow-soft sm:p-8">
        <h1 className="font-serif text-3xl font-bold text-chocolate">
          {mode === 'login' ? 'Welcome back' : 'Create account'}
        </h1>
        <p className="mt-1 text-sm text-mocha">
          {mode === 'login'
            ? 'Sign in to REVON to order, track, or manage your portal.'
            : 'Join REVON as a customer, restaurant, or delivery partner.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          {mode === 'register' && (
            <>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 mobile number"
                className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="RESTAURANT_OWNER">Restaurant Partner (requires approval)</option>
                <option value="DELIVERY_PARTNER">Delivery Partner (requires KYC)</option>
              </select>
            </>
          )}
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
          />
          <input
            required
            type="password"
            minLength={mode === 'register' ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'register' ? 'Password (min 8 chars)' : 'Password'}
            className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
          />
          {mode === 'register' && (
            <label className="flex items-start gap-2 text-xs text-mocha">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I consent to REVON processing my personal data for orders and delivery per the{' '}
                <Link to="/legal" className="font-semibold text-amberbrand underline">
                  Privacy Policy (DPDP Act 2023)
                </Link>
                .
              </span>
            </label>
          )}
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <button
            disabled={busy}
            type="submit"
            className="w-full rounded-full bg-amberbrand py-3 text-sm font-bold text-white hover:bg-chocolate"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <button
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="mt-4 w-full text-center text-xs font-semibold text-mocha hover:text-amberbrand"
        >
          {mode === 'login'
            ? "Don't have an account? Register"
            : 'Already have an account? Sign In'}
        </button>

        {/* Demo buttons strictly hidden in production */}
        {authConfig.demo_login_enabled && (
          <div className="mt-6 border-t border-softborder pt-5">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-mocha">
              Development Demo Sign-In (Password: revon123)
            </p>
            <div className="flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    login(acc.email, 'revon123').catch((e) => setError(e.message));
                  }}
                  className="rounded-full border border-softborder bg-cream px-3 py-1 text-xs font-medium text-chocolate hover:border-amberbrand"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
