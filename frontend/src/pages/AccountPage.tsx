import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CreditCard,
  Eye,
  EyeOff,
  HeadphonesIcon,
  Heart,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { Address, PaymentRecord, Restaurant, SupportTicket } from '../types';
import { EmptyState, optimizeImageUrl } from '../components/ui';

type AuthMode = 'login' | 'register' | 'forgot';
type ProfileTab = 'profile' | 'addresses' | 'favourites' | 'payments' | 'support' | 'privacy';

const HERO_IMG =
  'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1200&q=85';

export function AccountPage() {
  const { user, login, register, logout, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Forgot password state (wired to real /auth/otp/send & /auth/otp/verify)
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  // Logged-in profile state
  const [tab, setTab] = useState<ProfileTab>('profile');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [favs, setFavs] = useState<Restaurant[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    line1: '',
    area: '',
    city: 'Chennai',
    pincode: '600045',
  });
  const [newTicket, setNewTicket] = useState({ subject: '', description: '' });
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });

  useEffect(() => {
    if (!user) return;
    setEditName(user.full_name);
    setEditPhone(user.phone || '');
    api.get<Address[]>('/addresses').then(setAddresses).catch(() => {});
    api
      .get<{ restaurants: Restaurant[] }>('/favourites')
      .then((r) => setFavs(r.restaurants))
      .catch(() => {});
    api.get<PaymentRecord[]>('/payments/history').then(setPayments).catch(() => {});
    api.get<SupportTicket[]>('/support/tickets').then(setTickets).catch(() => {});
  }, [user]);

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validateEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (!consent) {
        setError('Please accept the Privacy Policy to create an account.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
        showToast('Welcome back to REVON!', 'success');
      } else {
        await register({
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          role: 'CUSTOMER',
          privacy_consent: consent,
        });
        showToast('Your REVON account is ready!', 'success');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetNotice('');
    if (!validateEmail(email)) {
      setError('Enter the email address linked to your account.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ dev_note?: string }>('/auth/otp/send', {
        target: email.trim(),
        purpose: 'RESET_PASSWORD',
      });
      setResetStep('verify');
      setResetNotice(
        res.dev_note || 'If an account matches this email, a 6-digit verification code has been sent.'
      );
      showToast('Verification code requested', 'info');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.trim().length < 4) {
      setError('Please enter the verification code.');
      return;
    }
    if (newResetPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth/otp/verify', {
        target: email.trim(),
        purpose: 'RESET_PASSWORD',
        code: otpCode.trim(),
        new_password: newResetPassword,
      });
      showToast('Password reset successful! Please sign in.', 'success');
      setMode('login');
      setResetStep('request');
      setOtpCode('');
      setNewResetPassword('');
      setResetNotice('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid or expired code.');
    } finally {
      setBusy(false);
    }
  };

  // Logged-in Customer Account Hub (no partner portal buttons)
  if (user) {
    return (
      <div className="animate-fade-up space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[30px] border border-softborder bg-gradient-to-br from-white via-cardlight to-champagne/30 p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-amberbrand text-2xl font-bold text-white shadow-sm">
              {user.full_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="font-serif text-2xl font-bold text-chocolate sm:text-3xl">
                {user.full_name}
              </h1>
              <p className="text-sm text-mocha">{user.email}</p>
              <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-champagne/75 px-3 py-0.5 text-[11px] font-semibold text-chocolate">
                <ShieldCheck className="h-3.5 w-3.5 text-amberbrand" />
                Verified Customer Account
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/orders" className="revon-btn-outline py-2 text-xs">
              My Orders
            </Link>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>

        {/* Account Tabs */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {(
            [
              ['profile', 'Profile'],
              ['addresses', 'Saved Addresses'],
              ['favourites', 'Favourites'],
              ['payments', 'Payments'],
              ['support', 'Support'],
              ['privacy', 'Privacy (DPDP)'],
            ] as [ProfileTab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                tab === k
                  ? 'border-amberbrand bg-amberbrand text-white shadow-sm'
                  : 'border-softborder bg-white text-mocha hover:border-amberbrand/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'profile' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
              <h2 className="font-serif text-xl font-bold text-chocolate">Personal Details</h2>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-mocha">Full Name</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Full name"
                    className="revon-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-mocha">Phone Number</label>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+91 phone number"
                    className="revon-input"
                  />
                </div>
              </div>
              <button
                onClick={async () => {
                  try {
                    await api.patch('/auth/me', { full_name: editName, phone: editPhone });
                    await refreshUser();
                    showToast('Profile saved', 'success');
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Could not update profile', 'error');
                  }
                }}
                className="revon-btn-primary py-2.5 text-xs"
              >
                Save Changes
              </button>
            </div>

            <div className="space-y-4 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
              <h2 className="font-serif text-xl font-bold text-chocolate">Change Password</h2>
              <div className="space-y-3">
                <input
                  type="password"
                  value={pwForm.current_password}
                  onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
                  placeholder="Current password"
                  className="revon-input"
                />
                <input
                  type="password"
                  value={pwForm.new_password}
                  onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
                  placeholder="New password (min 8 chars)"
                  className="revon-input"
                />
              </div>
              <button
                onClick={async () => {
                  if (pwForm.new_password.length < 8) {
                    showToast('New password must be at least 8 characters', 'error');
                    return;
                  }
                  try {
                    await api.post('/auth/change-password', pwForm);
                    setPwForm({ current_password: '', new_password: '' });
                    showToast('Password updated', 'success');
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Password update failed', 'error');
                  }
                }}
                className="revon-btn-dark py-2.5 text-xs"
              >
                Update Password
              </button>
            </div>
          </div>
        )}

        {tab === 'addresses' && (
          <div className="space-y-5">
            {addresses.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="No saved addresses yet"
                description="Save your home or work address for faster checkout."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-3 rounded-[24px] border border-softborder bg-white p-5 shadow-card"
                  >
                    <div className="flex gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-champagne/60 text-amberbrand">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-chocolate">{a.label}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-mocha">
                          {a.line1}, {a.area}, {a.city} - {a.pincode}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await api.del(`/addresses/${a.id}`);
                        setAddresses((prev) => prev.filter((x) => x.id !== a.id));
                        showToast('Address removed', 'info');
                      }}
                      aria-label="Delete address"
                      className="rounded-full p-2 text-red-700 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
              <h3 className="font-serif text-lg font-bold text-chocolate">Add New Address</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={newAddr.label}
                  onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Label (Home / Work)"
                  className="revon-input"
                />
                <input
                  value={newAddr.pincode}
                  onChange={(e) => setNewAddr((p) => ({ ...p, pincode: e.target.value }))}
                  placeholder="6-digit Pincode"
                  className="revon-input"
                />
                <input
                  value={newAddr.line1}
                  onChange={(e) => setNewAddr((p) => ({ ...p, line1: e.target.value }))}
                  placeholder="Flat, building, street name"
                  className="revon-input sm:col-span-2"
                />
                <input
                  value={newAddr.area}
                  onChange={(e) => setNewAddr((p) => ({ ...p, area: e.target.value }))}
                  placeholder="Area / Locality"
                  className="revon-input"
                />
                <input
                  value={newAddr.city}
                  onChange={(e) => setNewAddr((p) => ({ ...p, city: e.target.value }))}
                  placeholder="City"
                  className="revon-input"
                />
              </div>
              <button
                onClick={async () => {
                  if (!newAddr.line1.trim() || !newAddr.area.trim()) {
                    showToast('Please enter street address and area', 'error');
                    return;
                  }
                  try {
                    const created = await api.post<Address>('/addresses', newAddr);
                    setAddresses((p) => [...p, created]);
                    setNewAddr({ label: 'Home', line1: '', area: '', city: 'Chennai', pincode: '600045' });
                    showToast('Address saved', 'success');
                  } catch (e: unknown) {
                    showToast(e instanceof Error ? e.message : 'Could not save address', 'error');
                  }
                }}
                className="revon-btn-primary py-2.5 text-xs"
              >
                Save Address
              </button>
            </div>
          </div>
        )}

        {tab === 'favourites' && (
          <div>
            {favs.length === 0 ? (
              <EmptyState
                icon={Heart}
                title="No favourites saved yet"
                description="Tap the heart icon on any restaurant to save it here for quick access."
                actionLabel="Explore Restaurants"
                actionTo="/discover"
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {favs.map((r) => (
                  <Link
                    key={r.id}
                    to={`/restaurant/${r.slug}`}
                    className="flex items-center gap-3.5 rounded-[24px] border border-softborder bg-white p-3.5 shadow-card transition hover:border-amberbrand"
                  >
                    <img
                      src={optimizeImageUrl(r.cover_image, 260)}
                      alt={r.name}
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-chocolate">
                        <Heart className="h-3.5 w-3.5 shrink-0 fill-amberbrand text-amberbrand" />
                        <span className="truncate">{r.name}</span>
                      </div>
                      <div className="truncate text-xs text-mocha">{r.cuisines}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="overflow-hidden rounded-[28px] border border-softborder bg-white shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream uppercase tracking-wider text-mocha">
                  <tr>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-5 py-3.5">Method</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-softborder">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-mocha">
                        <CreditCard className="mx-auto mb-2 h-6 w-6 text-amberbrand/60" />
                        No payment transactions yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-cream/50">
                        <td className="px-5 py-3.5 font-bold text-chocolate">{p.order_number}</td>
                        <td className="px-5 py-3.5 text-mocha">{p.provider}</td>
                        <td className="px-5 py-3.5 font-semibold text-chocolate">
                          ₹{p.amount.toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-champagne/70 px-2.5 py-0.5 font-bold text-chocolate">
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'support' && (
          <div className="space-y-5">
            <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
              <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-chocolate">
                <HeadphonesIcon className="h-5 w-5 text-amberbrand" /> Need Help With an Order?
              </h3>
              <input
                value={newTicket.subject}
                onChange={(e) => setNewTicket((t) => ({ ...t, subject: e.target.value }))}
                placeholder="Subject (e.g., Missing item or refund status)"
                className="revon-input"
              />
              <textarea
                value={newTicket.description}
                onChange={(e) => setNewTicket((t) => ({ ...t, description: e.target.value }))}
                rows={3}
                placeholder="Tell us what happened and include your order number..."
                className="revon-input"
              />
              <button
                onClick={async () => {
                  if (newTicket.subject.trim().length < 3) {
                    showToast('Please enter a subject', 'error');
                    return;
                  }
                  await api.post('/support/tickets', newTicket);
                  setNewTicket({ subject: '', description: '' });
                  const list = await api.get<SupportTicket[]>('/support/tickets');
                  setTickets(list);
                  showToast('Support ticket submitted', 'success');
                }}
                className="revon-btn-primary py-2.5 text-xs"
              >
                Submit Ticket
              </button>
            </div>
            <div className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-[24px] border border-softborder bg-white p-5 shadow-card"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amberbrand">{t.ticket_number}</span>
                    <span className="rounded-full bg-champagne/65 px-2.5 py-0.5 font-bold text-chocolate">
                      {t.status}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-chocolate">{t.subject}</div>
                  <p className="mt-0.5 text-xs text-mocha">{t.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-4 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-bold text-chocolate">
              Privacy &amp; Data (DPDP Act 2023)
            </h2>
            <p className="max-w-xl text-sm text-mocha">
              Export your stored personal profile and order summary, or permanently anonymize and
              deactivate your account anytime.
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
                className="revon-btn-outline text-xs"
              >
                Download My Data (JSON)
              </button>
              <button
                onClick={async () => {
                  if (!window.confirm('Deactivate and anonymize your account? This cannot be undone.'))
                    return;
                  await api.del('/auth/privacy/delete-account');
                  await logout();
                  showToast('Account deactivated', 'info');
                }}
                className="rounded-full bg-red-700 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-red-800"
              >
                Delete My Account
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Logged-out Customer Authentication (NO demo buttons, NO password hints, NO staff roles)
  return (
    <div className="mx-auto grid max-w-5xl items-stretch overflow-hidden rounded-[34px] border border-softborder bg-white shadow-soft lg:grid-cols-12 animate-fade-up">
      {/* Editorial Visual Panel (Desktop) */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-chocolate p-9 text-cream lg:col-span-5 lg:flex">
        <img
          src={HERO_IMG}
          alt="REVON culinary experience"
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-chocolate via-chocolate/75 to-chocolate/40" />
        <div className="relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full border border-champagne/40 bg-white/10 px-3.5 py-1 text-xs font-semibold text-champagne backdrop-blur-sm">
          <Sparkles className="h-3.5 w-3.5" /> Food. Delivery. Connected.
        </div>
        <div className="relative z-10 space-y-3">
          <h2 className="font-serif text-3xl font-bold leading-tight text-cream">
            Curated kitchens, delivered warm to your table.
          </h2>
          <p className="text-sm text-champagne/90">
            Track every order live, save favourite spots, unlock exclusive coupons, and enjoy
            seamless checkout across Chennai.
          </p>
        </div>
      </div>

      {/* Auth Form Card */}
      <div className="p-6 sm:p-10 lg:col-span-7">
        {/* Segmented Login / Register Switch */}
        {mode !== 'forgot' && (
          <div className="mb-6 flex rounded-full border border-softborder bg-cream p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-white text-chocolate shadow-sm' : 'text-mocha hover:text-chocolate'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-white text-chocolate shadow-sm' : 'text-mocha hover:text-chocolate'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {mode === 'forgot' ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setResetStep('request');
                setError('');
                setResetNotice('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-mocha hover:text-amberbrand"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </button>
            <div>
              <h1 className="font-serif text-3xl font-bold text-chocolate">Reset password</h1>
              <p className="mt-1 text-sm text-mocha">
                {resetStep === 'request'
                  ? 'Enter your email address to receive a 6-digit verification code.'
                  : 'Enter the verification code and choose a new password.'}
              </p>
            </div>

            {resetNotice && (
              <div className="rounded-2xl border border-amberbrand/30 bg-champagne/35 px-4 py-3 text-xs text-chocolate">
                {resetNotice}
              </div>
            )}

            {resetStep === 'request' ? (
              <form onSubmit={handleSendResetOtp} className="space-y-4">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="revon-input pl-11"
                  />
                </div>
                {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
                <button disabled={busy} type="submit" className="revon-btn-primary w-full py-3.5">
                  {busy ? 'Sending Code...' : 'Send Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                <input
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit verification code"
                  className="revon-input font-mono tracking-widest"
                />
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={newResetPassword}
                    onChange={(e) => setNewResetPassword(e.target.value)}
                    placeholder="New password (min 8 characters)"
                    className="revon-input pl-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-3 text-mocha/70 hover:text-chocolate"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
                <button disabled={busy} type="submit" className="revon-btn-primary w-full py-3.5">
                  {busy ? 'Resetting...' : 'Reset Password'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h1 className="font-serif text-3xl font-bold text-chocolate">
                {mode === 'login' ? 'Welcome back' : 'Join REVON'}
              </h1>
              <p className="mt-1 text-sm text-mocha">
                {mode === 'login'
                  ? 'Sign in to order fresh meals, track deliveries, and manage your account.'
                  : 'Create your account to enjoy faster checkout and exclusive offers.'}
              </p>
            </div>

            <form onSubmit={handleAuthSubmit} noValidate className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-mocha">Full Name</label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        autoComplete="name"
                        className="revon-input pl-11"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-mocha">
                      Mobile Number (optional)
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        autoComplete="tel"
                        className="revon-input pl-11"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-mocha">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="revon-input pl-11"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-mocha">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError('');
                      }}
                      className="text-xs font-semibold text-amberbrand hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-mocha/60" />
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="revon-input pl-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-3 text-mocha/70 transition hover:text-chocolate"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-mocha">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#C8792C]"
                  />
                  <span>
                    I agree to REVON’s{' '}
                    <Link to="/legal" className="font-semibold text-amberbrand underline">
                      Terms &amp; Privacy Policy
                    </Link>{' '}
                    and consent to data processing under the DPDP Act 2023.
                  </span>
                </label>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
                >
                  {error}
                </div>
              )}

              <button disabled={busy} type="submit" className="revon-btn-primary w-full py-3.5 text-sm">
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>

            <p className="text-center text-xs text-mocha">
              {mode === 'login' ? "New to REVON? " : 'Already have an account? '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
                className="font-bold text-amberbrand hover:underline"
              >
                {mode === 'login' ? 'Create an account' : 'Sign In'}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
