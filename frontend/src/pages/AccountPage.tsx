import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Accessibility,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Globe,
  HeadphonesIcon,
  Heart,
  HelpCircle,
  Info,
  Leaf,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquareWarning,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  TicketPercent,
  Trash2,
  User as UserIcon,
  UtensilsCrossed,
  Crosshair,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatSavedAddress, reverseGeocode } from '../lib/location';
import { Address, Coupon, PaymentRecord, Restaurant, SupportTicket } from '../types';
import { EmptyState, optimizeImageUrl } from '../components/ui';
import { ConfirmModal, MenuRow, SectionCard, ToggleSwitch } from '../components/AccountSections';
import { roleHomePath } from '../components/portal/PortalUI';

type AuthMode = 'login' | 'register' | 'forgot';
type AccountView =
  | 'hub'
  | 'edit'
  | 'addresses'
  | 'favourites'
  | 'preferences'
  | 'payments'
  | 'rewards'
  | 'gold'
  | 'support'
  | 'faq'
  | 'settings'
  | 'accessibility'
  | 'about';

interface LocalPrefs {
  avatarDataUrl: string;
  gender: string;
  dob: string;
  vegMode: boolean;
  allergies: string[];
  language: string;
  pushNotifications: boolean;
  promoNotifications: boolean;
}

const DEFAULT_PREFS: LocalPrefs = {
  avatarDataUrl: '',
  gender: '',
  dob: '',
  vegMode: false,
  allergies: [],
  language: 'English',
  pushNotifications: true,
  promoNotifications: true,
};

const ALLERGY_OPTIONS = ['Nuts', 'Dairy', 'Gluten', 'Soy', 'Shellfish', 'Eggs'];
const DIETARY_OPTIONS = [
  { value: 'NONE', label: 'No Restriction' },
  { value: 'VEG', label: 'Vegetarian' },
  { value: 'VEGAN', label: 'Vegan' },
  { value: 'EGGETARIAN', label: 'Eggetarian' },
  { value: 'JAIN', label: 'Jain' },
];
const LANGUAGE_OPTIONS = ['English', 'தமிழ் (Tamil)', 'हिन्दी (Hindi)', 'తెలుగు (Telugu)'];

const FAQ_ITEMS = [
  {
    q: 'How do I track my active order live?',
    a: 'Open Orders from the bottom navigation. Active orders update automatically via real-time connection and display your delivery OTP and rider GPS link once dispatched.',
  },
  {
    q: 'When can I cancel an order for a refund?',
    a: 'You may cancel directly from your Orders page before restaurant preparation starts. Paid online cancellations are refunded per our Refund Policy.',
  },
  {
    q: 'Why can my cart only contain one restaurant?',
    a: 'To guarantee warm food and accurate delivery times, each REVON order comes fresh from a single kitchen. Adding items from another restaurant prompts a confirmation before replacing your cart.',
  },
  {
    q: 'How do I download my GST tax invoice?',
    a: 'Visit Orders, tap Invoice on any order, and use Print / Save PDF to keep a copy of the itemized invoice including restaurant FSSAI details.',
  },
];

const HERO_IMG =
  'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1200&q=85';

function loadPrefs(userId: string): LocalPrefs {
  try {
    const raw = localStorage.getItem(`revon_prefs_${userId}`);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<LocalPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function AccountPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, login, register, logout, refreshUser } = useAuth();
  const { deliveryAddressId, setDeliveryAddress } = useCart();
  const { showToast } = useToast();

  const view = (searchParams.get('view') as AccountView) || 'hub';
  const setView = (next: AccountView) => {
    if (next === 'hub') setSearchParams({});
    else setSearchParams({ view: next });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auth form state
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Forgot password state
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  // Logged-in data
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [favs, setFavs] = useState<Restaurant[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [prefs, setPrefs] = useState<LocalPrefs>(DEFAULT_PREFS);
  const [loadingData, setLoadingData] = useState(false);

  // Edit Profile form
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDiet, setEditDiet] = useState('NONE');
  const [savingProfile, setSavingProfile] = useState(false);

  // Address form (supports Create + Edit)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    line1: '',
    landmark: '',
    area: '',
    city: 'Chennai',
    pincode: '600045',
    is_default: false,
    lat: null as number | null,
    lng: null as number | null,
  });

  // Support / Password / Modals
  const [newTicket, setNewTicket] = useState({ subject: '', category: 'ORDER_ISSUE', description: '' });
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [logoutModal, setLogoutModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadAccountData = () => {
    if (!user) return;
    setLoadingData(true);
    Promise.all([
      api.get<Address[]>('/addresses').then(setAddresses).catch(() => {}),
      api
        .get<{ restaurants: Restaurant[] }>('/favourites')
        .then((r) => setFavs(r.restaurants))
        .catch(() => {}),
      api.get<Coupon[]>('/coupons').then(setCoupons).catch(() => {}),
      api.get<PaymentRecord[]>('/payments/history').then(setPayments).catch(() => {}),
      api.get<SupportTicket[]>('/support/tickets').then(setTickets).catch(() => {}),
    ]).finally(() => setLoadingData(false));
  };

  useEffect(() => {
    if (!user) return;
    const loaded = loadPrefs(user.id);
    if (user.dietary_preference === 'VEG' || user.dietary_preference === 'VEGAN' || user.dietary_preference === 'JAIN') {
      loaded.vegMode = true;
    }
    setPrefs(loaded);
    setEditName(user.full_name);
    setEditPhone(user.phone || '');
    setEditDiet(user.dietary_preference || 'NONE');
    loadAccountData();
  }, [user?.id]);

  const updatePrefs = (patch: Partial<LocalPrefs>) => {
    if (!user) return;
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(`revon_prefs_${user.id}`, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleVegToggle = async (next: boolean) => {
    updatePrefs({ vegMode: next });
    const nextDiet = next ? 'VEG' : 'NONE';
    setEditDiet(nextDiet);
    try {
      await api.patch('/auth/me', { dietary_preference: nextDiet });
      await refreshUser();
      showToast(next ? 'Veg Mode enabled' : 'Veg Mode turned off', 'success');
    } catch {
      showToast('Could not sync preference right now', 'error');
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Photo must be smaller than 2 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updatePrefs({ avatarDataUrl: reader.result });
        showToast('Profile photo updated (saved locally)', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editName.trim().length < 2) {
      showToast('Full name must be at least 2 characters', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await api.patch('/auth/me', {
        full_name: editName.trim(),
        phone: editPhone.trim() || null,
        dietary_preference: editDiet === 'NONE' ? null : editDiet,
      });
      updatePrefs({ vegMode: ['VEG', 'VEGAN', 'JAIN'].includes(editDiet) });
      await refreshUser();
      showToast('Profile updated successfully', 'success');
      setView('hub');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openNewAddress = () => {
    setEditingAddressId(null);
    setAddrForm({
      label: 'Home',
      line1: '',
      landmark: '',
      area: '',
      city: 'Chennai',
      pincode: '600045',
      is_default: addresses.length === 0,
      lat: null,
      lng: null,
    });
    setAddrFormOpen(true);
  };

  const openEditAddress = (a: Address) => {
    setEditingAddressId(a.id);
    setAddrForm({
      label: a.label,
      line1: a.line1,
      landmark: a.landmark || '',
      area: a.area,
      city: a.city,
      pincode: a.pincode,
      is_default: a.is_default,
      lat: a.lat ?? null,
      lng: a.lng ?? null,
    });
    setAddrFormOpen(true);
  };

  const saveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addrForm.line1.trim().length < 4 || addrForm.area.trim().length < 2) {
      showToast('Please enter street address and area', 'error');
      return;
    }
    if (!/^\d{6}$/.test(addrForm.pincode.trim())) {
      showToast('Please enter a valid 6-digit pincode', 'error');
      return;
    }
    try {
      const body = {
        ...addrForm,
        line1: addrForm.line1.trim(),
        landmark: addrForm.landmark.trim() || null,
        area: addrForm.area.trim(),
        city: addrForm.city.trim(),
        pincode: addrForm.pincode.trim(),
      };
      if (editingAddressId) {
        await api.patch(`/addresses/${editingAddressId}`, body);
        showToast('Address updated', 'success');
      } else {
        await api.post('/addresses', body);
        showToast('Address saved', 'success');
      }
      const list = await api.get<Address[]>('/addresses');
      setAddresses(list);
      const chosen =
        (body.is_default && list.find((a) => a.is_default)) ||
        (editingAddressId && list.find((a) => a.id === editingAddressId));
      if (chosen) {
        setDeliveryAddress(
          formatSavedAddress(chosen),
          chosen.lat != null && chosen.lng != null ? { lat: chosen.lat, lng: chosen.lng } : null,
          chosen.label,
          chosen.id
        );
      }
      setAddrFormOpen(false);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save address', 'error');
    }
  };

  const setDefaultAddress = async (addressId: string) => {
    try {
      await api.patch(`/addresses/${addressId}`, { is_default: true });
      const list = await api.get<Address[]>('/addresses');
      setAddresses(list);
      const active = list.find((a) => a.id === addressId);
      if (active) {
        setDeliveryAddress(
          formatSavedAddress(active),
          active.lat != null && active.lng != null ? { lat: active.lat, lng: active.lng } : null,
          active.label,
          active.id
        );
      }
      showToast('Default address updated', 'success');
    } catch {
      showToast('Failed to update default address', 'error');
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedCode(text);
    showToast(`${label} copied!`, 'success');
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  // Auth helpers (logged-out)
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
        const loggedIn = await login(email.trim(), password);
        showToast('Welcome back to REVON!', 'success');
        if (loggedIn.role !== 'CUSTOMER') {
          navigate(roleHomePath(loggedIn.role));
        }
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

  // =========================================================================
  // LOGGED-OUT AUTH SCREEN
  // =========================================================================
  if (!user) {
    return (
      <div className="mx-auto grid max-w-5xl items-stretch overflow-hidden rounded-[34px] border border-softborder bg-white shadow-soft lg:grid-cols-12 animate-page-enter">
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
              seamless checkout.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-10 lg:col-span-7">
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
                  {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>
              <p className="text-center text-xs text-mocha">
                {mode === 'login' ? 'New to REVON? ' : 'Already have an account? '}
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

  // Compute real profile completion %
  const completionChecks = [
    Boolean(user.full_name?.trim()),
    Boolean(user.email?.trim()),
    Boolean(user.phone?.trim()),
    addresses.length > 0,
    Boolean(user.dietary_preference),
  ];
  const completionPct = Math.round(
    (completionChecks.filter(Boolean).length / completionChecks.length) * 100
  );
  const referralCode = `REVON-${user.full_name.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'VIP'}${user.id.slice(0, 4).toUpperCase()}`;

  // Reusable sub-view header
  const SubHeader = ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div className="mb-5 flex items-center gap-3">
      <button
        onClick={() => setView('hub')}
        aria-label="Back to Account"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-softborder bg-white text-chocolate shadow-sm transition hover:border-amberbrand active:scale-95"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <div>
        <h1 className="font-serif text-2xl font-bold text-chocolate sm:text-3xl">{title}</h1>
        {subtitle && <p className="text-xs text-mocha sm:text-sm">{subtitle}</p>}
      </div>
    </div>
  );

  // =========================================================================
  // SUB-VIEWS
  // =========================================================================
  if (view === 'edit') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter">
        <SubHeader title="Edit Profile" subtitle="Keep your contact details up to date" />
        <form
          onSubmit={saveProfile}
          className="space-y-6 rounded-[28px] border border-softborder bg-white p-6 shadow-card sm:p-8"
        >
          {/* Photo upload */}
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
            <div className="relative">
              {prefs.avatarDataUrl ? (
                <img
                  src={prefs.avatarDataUrl}
                  alt={user.full_name}
                  className="h-20 w-20 rounded-full border-4 border-champagne/70 object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-champagne/70 bg-amberbrand text-3xl font-bold text-white shadow-sm">
                  {user.full_name.charAt(0).toUpperCase()}
                </div>
              )}
              <label
                htmlFor="avatar-upload"
                className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-chocolate text-cream shadow-sm transition hover:bg-amberbrand"
              >
                <Camera className="h-3.5 w-3.5" />
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div className="text-center sm:text-left">
              <div className="text-sm font-bold text-chocolate">Profile Photo</div>
              <p className="text-xs text-mocha">
                JPG, PNG, or WEBP up to 2 MB. Preview is stored on this device.
              </p>
              {prefs.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => updatePrefs({ avatarDataUrl: '' })}
                  className="mt-1 text-xs font-semibold text-red-700 hover:underline"
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-mocha">Full Name *</label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="revon-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-mocha">Email Address</label>
              <input
                disabled
                value={user.email}
                className="revon-input cursor-not-allowed bg-cream/90 opacity-75"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mocha">Mobile Number</label>
              <input
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="revon-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mocha">Dietary Preference</label>
              <select
                value={editDiet}
                onChange={(e) => setEditDiet(e.target.value)}
                className="revon-input"
              >
                {DIETARY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mocha">
                Gender (optional, local)
              </label>
              <select
                value={prefs.gender}
                onChange={(e) => updatePrefs({ gender: e.target.value })}
                className="revon-input"
              >
                <option value="">Prefer not to say</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mocha">
                Date of Birth (optional, local)
              </label>
              <input
                type="date"
                value={prefs.dob}
                onChange={(e) => updatePrefs({ dob: e.target.value })}
                className="revon-input"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setView('hub')}
              className="revon-btn-outline flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="revon-btn-primary flex-1"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (view === 'addresses') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <div className="flex items-start justify-between gap-3">
          <SubHeader title="Address Book" subtitle="Manage your delivery destinations" />
          <button onClick={openNewAddress} className="revon-btn-primary shrink-0 px-4 py-2 text-xs">
            <Plus className="h-4 w-4" /> Add New
          </button>
        </div>

        {addresses.length === 0 && !addrFormOpen ? (
          <EmptyState
            icon={MapPin}
            title="No saved addresses yet"
            description="Save Home, Work, or Other locations for effortless one-tap checkout."
            actionLabel="Add Address"
            onAction={openNewAddress}
          />
        ) : (
          <div className="space-y-3">
            {addresses.map((a) => (
              <div
                key={a.id}
                className={`rounded-[26px] border bg-white p-5 shadow-card transition ${
                  a.is_default ? 'border-amberbrand' : 'border-softborder'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-champagne/65 text-amberbrand">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-chocolate">{a.label}</span>
                        {a.is_default && (
                          <span className="rounded-full bg-amberbrand/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amberbrand">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-mocha">
                        {a.line1}
                        {a.landmark ? `, ${a.landmark}` : ''}, {a.area}, {a.city} - {a.pincode}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
                        <button
                          onClick={() => openEditAddress(a)}
                          className="inline-flex items-center gap-1 text-chocolate hover:text-amberbrand"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        {!a.is_default && (
                          <button
                            onClick={() => setDefaultAddress(a.id)}
                            className="text-amberbrand hover:underline"
                          >
                            Set as Default
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            await api.del(`/addresses/${a.id}`);
                            const remaining = addresses.filter((x) => x.id !== a.id);
                            setAddresses(remaining);
                            if (deliveryAddressId === a.id) {
                              const next = remaining.find((x) => x.is_default) || remaining[0];
                              if (next) {
                                setDeliveryAddress(
                                  formatSavedAddress(next),
                                  next.lat != null && next.lng != null
                                    ? { lat: next.lat, lng: next.lng }
                                    : null,
                                  next.label,
                                  next.id
                                );
                              } else {
                                setDeliveryAddress('Tambaram, Chennai, Tamil Nadu – 600045', { lat: 12.9249, lng: 80.1275 }, 'Tambaram', null);
                              }
                            }
                            showToast('Address deleted', 'info');
                          }}
                          className="inline-flex items-center gap-1 text-red-700 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {addrFormOpen && (
          <form
            onSubmit={saveAddress}
            className="space-y-4 rounded-[28px] border border-softborder bg-white p-6 shadow-soft"
          >
            <h3 className="font-serif text-xl font-bold text-chocolate">
              {editingAddressId ? 'Edit Address' : 'Add New Address'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {['Home', 'Work', 'Other'].map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setAddrForm((p) => ({ ...p, label: lbl }))}
                  className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                    addrForm.label === lbl
                      ? 'border-amberbrand bg-amberbrand text-white'
                      : 'border-softborder bg-cream text-mocha'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (!navigator.geolocation) {
                    showToast('Location detection is unavailable in this browser', 'error');
                    return;
                  }
                  navigator.geolocation.getCurrentPosition(
                    async (pos) => {
                      const lat = pos.coords.latitude;
                      const lng = pos.coords.longitude;
                      try {
                        const geo = await reverseGeocode(lat, lng);
                        setAddrForm((p) => ({
                          ...p,
                          line1: geo.line1 || p.line1,
                          area: geo.area || p.area,
                          city: geo.city || p.city,
                          pincode: /^\d{6}$/.test(geo.pincode) ? geo.pincode : p.pincode,
                          lat,
                          lng,
                        }));
                        showToast(`Address filled for ${geo.area || geo.city || 'your area'}`, 'success');
                      } catch {
                        setAddrForm((p) => ({ ...p, lat, lng }));
                        showToast('Location detected. Please confirm your street details.', 'info');
                      }
                    },
                    () => showToast('Allow location permission to detect your address', 'error')
                  );
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-full border border-amberbrand/50 bg-champagne/30 px-3 py-1.5 text-xs font-semibold text-amberbrand"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {addrForm.lat ? 'Location Filled' : 'Detect Address'}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={addrForm.line1}
                onChange={(e) => setAddrForm((p) => ({ ...p, line1: e.target.value }))}
                placeholder="Flat / House No., Building, Street *"
                className="revon-input sm:col-span-2"
              />
              <input
                value={addrForm.landmark}
                onChange={(e) => setAddrForm((p) => ({ ...p, landmark: e.target.value }))}
                placeholder="Nearby landmark (optional)"
                className="revon-input"
              />
              <input
                required
                value={addrForm.area}
                onChange={(e) => setAddrForm((p) => ({ ...p, area: e.target.value }))}
                placeholder="Area / Locality *"
                className="revon-input"
              />
              <input
                required
                value={addrForm.city}
                onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                placeholder="City *"
                className="revon-input"
              />
              <input
                required
                value={addrForm.pincode}
                onChange={(e) => setAddrForm((p) => ({ ...p, pincode: e.target.value }))}
                placeholder="6-digit Pincode *"
                maxLength={6}
                className="revon-input"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-mocha">
              <input
                type="checkbox"
                checked={addrForm.is_default}
                onChange={(e) => setAddrForm((p) => ({ ...p, is_default: e.target.checked }))}
                className="h-4 w-4 accent-[#C8792C]"
              />
              Set as default delivery address
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setAddrFormOpen(false)}
                className="revon-btn-outline flex-1 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="revon-btn-primary flex-1 py-2.5 text-xs">
                {editingAddressId ? 'Update Address' : 'Save Address'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  if (view === 'preferences') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Your Preferences" subtitle="Tailor REVON to your taste and alerts" />

        <SectionCard title="Food & Dietary">
          <MenuRow
            icon={Leaf}
            iconColor="bg-emerald-50 text-emerald-700"
            label="Veg Mode"
            value={prefs.vegMode ? 'On' : 'Off'}
            rightSlot={
              <ToggleSwitch
                checked={prefs.vegMode}
                onChange={handleVegToggle}
                label="Toggle Veg Mode"
              />
            }
          />
          <div className="space-y-3 px-5 py-4">
            <div className="text-xs font-bold uppercase tracking-wide text-mocha">
              Dietary Preference (synced to account)
            </div>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  onClick={async () => {
                    setEditDiet(o.value);
                    updatePrefs({ vegMode: ['VEG', 'VEGAN', 'JAIN'].includes(o.value) });
                    await api.patch('/auth/me', { dietary_preference: o.value === 'NONE' ? null : o.value });
                    await refreshUser();
                    showToast(`Saved: ${o.label}`, 'success');
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    editDiet === o.value
                      ? 'border-amberbrand bg-amberbrand text-white'
                      : 'border-softborder bg-cream text-mocha hover:border-amberbrand'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3 px-5 py-4">
            <div className="text-xs font-bold uppercase tracking-wide text-mocha">
              Food Allergies (stored on this device)
            </div>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_OPTIONS.map((al) => {
                const active = prefs.allergies.includes(al);
                return (
                  <button
                    key={al}
                    onClick={() => {
                      const next = active
                        ? prefs.allergies.filter((x) => x !== al)
                        : [...prefs.allergies, al];
                      updatePrefs({ allergies: next });
                    }}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-red-600 bg-red-50 text-red-700'
                        : 'border-softborder bg-cream text-mocha hover:border-amberbrand'
                    }`}
                  >
                    {active ? '✕ ' : '+ '}
                    {al}
                  </button>
                );
              })}
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Language & Notifications">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cream text-mocha">
                <Globe className="h-[18px] w-[18px]" />
              </span>
              <span className="text-sm font-medium text-chocolate">Preferred Language</span>
            </div>
            <select
              value={prefs.language}
              onChange={(e) => {
                updatePrefs({ language: e.target.value });
                showToast(`Language preference saved: ${e.target.value}`, 'info');
              }}
              className="rounded-xl border border-softborder bg-cream px-3 py-1.5 text-xs font-semibold text-chocolate outline-none"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <MenuRow
            icon={Bell}
            label="Order Push Notifications"
            rightSlot={
              <ToggleSwitch
                checked={prefs.pushNotifications}
                onChange={(next) => {
                  updatePrefs({ pushNotifications: next });
                  showToast(next ? 'Order alerts enabled' : 'Order alerts muted', 'info');
                }}
                label="Toggle Order Push Notifications"
              />
            }
          />
          <MenuRow
            icon={TicketPercent}
            label="Promotional Offers & Rewards"
            rightSlot={
              <ToggleSwitch
                checked={prefs.promoNotifications}
                onChange={(next) => {
                  updatePrefs({ promoNotifications: next });
                  showToast(next ? 'Offer alerts enabled' : 'Offer alerts muted', 'info');
                }}
                label="Toggle Promotional Notifications"
              />
            }
          />
        </SectionCard>
      </div>
    );
  }

  if (view === 'favourites') {
    return (
      <div className="mx-auto max-w-3xl animate-page-enter space-y-5">
        <SubHeader title="Saved Restaurants" subtitle="Your bookmarked favourite kitchens" />
        {favs.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="No favourites saved yet"
            description="Tap the heart icon on any restaurant card to keep it right here."
            actionLabel="Explore Restaurants"
            actionTo="/discover"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {favs.map((r) => (
              <Link
                key={r.id}
                to={`/restaurant/${r.slug}`}
                className="flex items-center gap-3.5 rounded-[24px] border border-softborder bg-white p-3.5 shadow-card transition hover:-translate-y-0.5 hover:border-amberbrand"
              >
                <img
                  src={optimizeImageUrl(r.cover_image, 320)}
                  alt={r.name}
                  className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-chocolate">
                    <Heart className="h-3.5 w-3.5 shrink-0 fill-amberbrand text-amberbrand" />
                    <span className="truncate">{r.name}</span>
                  </div>
                  <div className="truncate text-xs text-mocha">{r.cuisines}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-mocha/40" />
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'payments') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Payment Methods & History" subtitle="Secure UPI, Cards, and Cash on Delivery" />
        <SectionCard title="Accepted Checkout Methods">
          <MenuRow icon={CreditCard} label="UPI / Credit & Debit Cards (Razorpay)" value="Secure" />
          <MenuRow icon={Package} label="Cash on Delivery" value="Eligible orders" />
        </SectionCard>
        <div className="overflow-hidden rounded-[26px] border border-softborder bg-white shadow-card">
          <div className="flex items-center gap-2.5 border-b border-softborder/70 px-5 py-3.5">
            <span className="h-5 w-[3.5px] rounded-full bg-amberbrand" />
            <h2 className="text-[15px] font-bold text-chocolate">Transaction History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream uppercase tracking-wider text-mocha">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-softborder/65">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-mocha">
                      No transactions yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3.5 font-bold text-chocolate">{p.order_number}</td>
                      <td className="px-5 py-3.5 text-mocha">{p.provider}</td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums">₹{p.amount.toFixed(2)}</td>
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
      </div>
    );
  }

  if (view === 'rewards') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Offers & Rewards" subtitle="Active coupons and invite savings" />
        <div className="rounded-[28px] border border-softborder bg-gradient-to-br from-chocolate to-[#503425] p-6 text-cream shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-champagne">
            <Gift className="h-4 w-4" /> Invite Friends &amp; Earn Together
          </div>
          <p className="mt-2 text-sm text-cream/90">
            Share your personal REVON referral code. Referral wallet payouts will activate once the
            rewards backend goes live.
          </p>
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-champagne/30 bg-white/10 px-4 py-3">
            <span className="font-mono text-sm font-bold tracking-widest text-champagne">
              {referralCode}
            </span>
            <button
              onClick={() => copyText(referralCode, 'Referral code')}
              className="inline-flex items-center gap-1 rounded-full bg-amberbrand px-3.5 py-1.5 text-xs font-bold text-white"
            >
              {copiedCode === referralCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCode === referralCode ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <SectionCard title={`Available Coupons (${coupons.length})`}>
          {coupons.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-mocha">No active coupons right now.</div>
          ) : (
            coupons.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="text-sm font-bold text-chocolate">{c.title}</div>
                  <div className="text-xs text-mocha">{c.description}</div>
                </div>
                <button
                  onClick={() => copyText(c.code, `Coupon ${c.code}`)}
                  className="shrink-0 rounded-full border border-dashed border-amberbrand bg-cream px-3.5 py-1.5 font-mono text-xs font-bold text-amberbrand hover:bg-champagne/40"
                >
                  {c.code}
                </button>
              </div>
            ))
          )}
        </SectionCard>
      </div>
    );
  }

  if (view === 'gold') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="REVON Gold" subtitle="Elevated dining & delivery membership" />
        <div className="rounded-[32px] border border-champagne/40 bg-gradient-to-br from-chocolate via-[#3E281E] to-[#261812] p-7 text-cream shadow-soft">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-champagne/50 bg-champagne/15 text-champagne">
              <Crown className="h-7 w-7" />
            </div>
            <div>
              <div className="font-serif text-2xl font-bold text-champagne">REVON Gold</div>
              <div className="text-xs text-cream/80">Launching soon — Preview benefits</div>
            </div>
          </div>
          <ul className="mt-6 space-y-3 text-sm text-cream/90">
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-champagne" /> Unlimited free delivery on eligible orders
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-champagne" /> Extra member-only discounts at top kitchens
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-champagne" /> Priority customer support resolution
            </li>
          </ul>
          <button
            onClick={() =>
              showToast('You are on the early-access preview list for REVON Gold!', 'success')
            }
            className="mt-7 w-full rounded-full bg-champagne py-3 text-sm font-bold text-chocolate transition hover:bg-white active:scale-[0.98]"
          >
            Notify Me at Launch
          </button>
        </div>
      </div>
    );
  }

  if (view === 'faq') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-4">
        <SubHeader title="Frequently Asked Questions" subtitle="Quick answers about orders & payments" />
        <div className="divide-y divide-softborder overflow-hidden rounded-[26px] border border-softborder bg-white shadow-card">
          {FAQ_ITEMS.map((item, idx) => {
            const open = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold text-chocolate hover:bg-cream/60"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-amberbrand transition-transform duration-200 ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <div className="px-5 pb-4 text-xs leading-relaxed text-mocha">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === 'support') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Help & Support" subtitle="We’re here to resolve any order or payment issue" />
        <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
          <h3 className="font-serif text-lg font-bold text-chocolate">Submit a Support Ticket</h3>
          <select
            value={newTicket.category}
            onChange={(e) => setNewTicket((t) => ({ ...t, category: e.target.value }))}
            className="revon-input"
          >
            <option value="ORDER_ISSUE">Order Issue</option>
            <option value="PAYMENT_ISSUE">Payment or Refund Issue</option>
            <option value="DELIVERY_ISSUE">Delivery Delay / Rider Issue</option>
            <option value="OTHER">General Feedback</option>
          </select>
          <input
            value={newTicket.subject}
            onChange={(e) => setNewTicket((t) => ({ ...t, subject: e.target.value }))}
            placeholder="Brief subject line"
            className="revon-input"
          />
          <textarea
            value={newTicket.description}
            onChange={(e) => setNewTicket((t) => ({ ...t, description: e.target.value }))}
            rows={3}
            placeholder="Describe your issue and mention the order number if applicable..."
            className="revon-input"
          />
          <button
            onClick={async () => {
              if (newTicket.subject.trim().length < 3) {
                showToast('Please enter a subject', 'error');
                return;
              }
              await api.post('/support/tickets', newTicket);
              setNewTicket({ subject: '', category: 'ORDER_ISSUE', description: '' });
              const list = await api.get<SupportTicket[]>('/support/tickets');
              setTickets(list);
              showToast('Support ticket submitted', 'success');
            }}
            className="revon-btn-primary py-2.5 text-xs"
          >
            Submit Ticket
          </button>
        </div>

        <SectionCard title={`Your Tickets (${tickets.length})`}>
          {tickets.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-mocha">No support tickets yet.</div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="space-y-1 px-5 py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amberbrand">{t.ticket_number}</span>
                  <span className="rounded-full bg-champagne/70 px-2.5 py-0.5 text-[10px] font-bold text-chocolate">
                    {t.status}
                  </span>
                </div>
                <div className="text-sm font-bold text-chocolate">{t.subject}</div>
                <p className="text-xs text-mocha">{t.description}</p>
              </div>
            ))
          )}
        </SectionCard>
      </div>
    );
  }

  if (view === 'settings') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Settings & Security" subtitle="Manage password, data privacy, and account" />
        <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-6 shadow-card">
          <h2 className="font-serif text-lg font-bold text-chocolate">Change Password</h2>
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
            placeholder="New password (min 8 characters)"
            className="revon-input"
          />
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

        <SectionCard title="Privacy & Data (DPDP Act 2023)">
          <MenuRow
            icon={Download}
            label="Export My Personal Data (JSON)"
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
          />
          <MenuRow
            icon={Trash2}
            label="Delete My Account"
            danger
            onClick={() => setDeleteModal(true)}
          />
        </SectionCard>

        <ConfirmModal
          open={deleteModal}
          title="Delete your REVON account?"
          description="Your personal profile, saved addresses, and active sessions will be permanently deactivated and anonymized. This cannot be undone."
          confirmLabel="Delete Account"
          danger
          busy={actionBusy}
          onCancel={() => setDeleteModal(false)}
          onConfirm={async () => {
            setActionBusy(true);
            try {
              await api.del('/auth/privacy/delete-account');
              await logout();
              setDeleteModal(false);
              showToast('Account deactivated', 'info');
            } finally {
              setActionBusy(false);
            }
          }}
        />
      </div>
    );
  }

  if (view === 'accessibility') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="Accessibility" subtitle="Designed for comfortable reading and motion" />
        <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-6 text-sm leading-relaxed text-mocha shadow-card">
          <p>
            REVON automatically respects your device’s <strong className="text-chocolate">Reduce Motion</strong> system setting, disabling decorative animations for a calm browsing experience.
          </p>
          <p>
            All buttons, toggles, and navigation rows meet comfortable mobile touch targets with high-contrast Mocha and Dark Chocolate typography over Luxury Cream backgrounds.
          </p>
        </div>
      </div>
    );
  }

  if (view === 'about') {
    return (
      <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
        <SubHeader title="About REVON" subtitle="Food. Delivery. Connected." />
        <div className="space-y-3 rounded-[28px] border border-softborder bg-white p-6 text-sm leading-relaxed text-mocha shadow-card">
          <p>
            <strong className="text-chocolate">REVON</strong> connects diners with curated local kitchens through a fast, warm, and transparent ordering experience.
          </p>
          <p className="text-xs text-mocha/80">Version 2.0 • Built for web, mobile, and upcoming Android &amp; iOS apps.</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN LOGGED-IN PROFILE & ACCOUNT HUB (Reference-inspired luxury layout)
  // =========================================================================
  return (
    <div className="mx-auto max-w-2xl animate-page-enter space-y-5">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-softborder bg-white text-chocolate shadow-sm transition hover:border-amberbrand active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="font-serif text-lg font-bold text-chocolate">Account</span>
        <span className="w-10" aria-hidden="true" />
      </div>

      {/* Profile Header Card + Integrated REVON Gold Banner */}
      <section className="overflow-hidden rounded-[28px] border border-softborder bg-white shadow-soft">
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-4">
            {prefs.avatarDataUrl ? (
              <img
                src={prefs.avatarDataUrl}
                alt={user.full_name}
                className="h-[68px] w-[68px] shrink-0 rounded-full border-2 border-champagne object-cover shadow-sm"
              />
            ) : (
              <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border-2 border-champagne/80 bg-champagne/55 text-2xl font-bold text-chocolate shadow-sm">
                {user.full_name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-serif text-2xl font-bold leading-tight text-chocolate">
                {user.full_name}
              </h1>
              {user.phone && <p className="mt-0.5 text-xs font-medium text-mocha">{user.phone}</p>}
              <p className="truncate text-xs text-mocha/85">{user.email}</p>
              <button
                onClick={() => setView('edit')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-amberbrand hover:underline"
              >
                Edit profile <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Profile Completion Indicator */}
          <div className="mt-5 rounded-2xl bg-cream/85 px-4 py-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-mocha">Profile completion</span>
              <span className="tabular-nums text-amberbrand">{completionPct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-softborder">
              <div
                style={{ width: `${completionPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-champagne via-amberbrand to-chocolate transition-all duration-500"
              />
            </div>
          </div>
        </div>

        {/* Integrated REVON Gold Membership Banner */}
        <button
          onClick={() => setView('gold')}
          className="flex w-full items-center justify-between bg-gradient-to-r from-chocolate via-[#3F2A1F] to-[#2B1B14] px-5 py-4 text-left text-cream transition hover:brightness-110 active:brightness-95"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-champagne/45 bg-champagne/15 text-champagne">
              <Crown className="h-[18px] w-[18px]" />
            </span>
            <div>
              <div className="text-sm font-bold tracking-wide text-champagne">Join REVON Gold</div>
              <div className="text-[11px] text-cream/75">Free delivery &amp; extra member savings</div>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-champagne" />
        </button>
      </section>

      {/* Two Side-by-Side Quick Action Cards (matching reference layout) */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          onClick={() => setView('rewards')}
          className="flex items-center gap-3 rounded-[22px] border border-softborder bg-white p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-amberbrand/60 active:scale-[0.98]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-champagne/60 text-amberbrand">
            <Gift className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-chocolate">REVON Rewards</div>
            <div className="truncate text-[11px] font-semibold text-amberbrand">
              {loadingData ? 'Loading...' : `${coupons.length} offers ready`}
            </div>
          </div>
        </button>
        <button
          onClick={() => setView('addresses')}
          className="flex items-center gap-3 rounded-[22px] border border-softborder bg-white p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-amberbrand/60 active:scale-[0.98]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream text-mocha">
            <MapPin className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-chocolate">Address Book</div>
            <div className="truncate text-[11px] font-medium text-mocha">
              {loadingData ? 'Loading...' : `${addresses.length} saved`}
            </div>
          </div>
        </button>
      </div>

      {/* Section 1: My Orders */}
      <SectionCard title="My Orders">
        <MenuRow icon={Package} label="Your Orders" onClick={() => navigate('/orders')} />
        <MenuRow icon={Clock} label="Track Active Order" onClick={() => navigate('/orders')} />
        <MenuRow icon={FileText} label="Order History" onClick={() => navigate('/orders')} />
        <MenuRow icon={RotateCcw} label="Reorder" onClick={() => navigate('/orders')} />
      </SectionCard>

      {/* Section 2: My Account */}
      <SectionCard title="My Account">
        <MenuRow icon={Edit3} label="Edit Profile" onClick={() => setView('edit')} />
        <MenuRow
          icon={MapPin}
          label="Address Book"
          value={addresses.length > 0 ? `${addresses.length}` : undefined}
          onClick={() => setView('addresses')}
        />
        <MenuRow
          icon={Bookmark}
          label="Saved Restaurants"
          value={favs.length > 0 ? `${favs.length}` : undefined}
          onClick={() => setView('favourites')}
        />
        <MenuRow icon={Heart} label="Favourite Dishes" onClick={() => navigate('/discover')} />
        <MenuRow icon={CreditCard} label="Payment Methods" onClick={() => setView('payments')} />
      </SectionCard>

      {/* Section 3: Your Preferences */}
      <SectionCard title="Your Preferences">
        <MenuRow
          icon={Leaf}
          iconColor="bg-emerald-50 text-emerald-700"
          label="Veg Mode"
          value={prefs.vegMode ? 'On' : 'Off'}
          rightSlot={
            <ToggleSwitch
              checked={prefs.vegMode}
              onChange={handleVegToggle}
              label="Toggle Veg Mode"
            />
          }
        />
        <MenuRow
          icon={UtensilsCrossed}
          label="Food Preferences"
          onClick={() => setView('preferences')}
        />
        <MenuRow
          icon={Sparkles}
          label="Dietary Preferences"
          value={DIETARY_OPTIONS.find((d) => d.value === editDiet)?.label}
          onClick={() => setView('preferences')}
        />
        <MenuRow
          icon={AlertTriangle}
          label="Allergies"
          value={prefs.allergies.length > 0 ? `${prefs.allergies.length}` : 'None'}
          onClick={() => setView('preferences')}
        />
        <MenuRow
          icon={Globe}
          label="Language"
          value={prefs.language.split(' ')[0]}
          onClick={() => setView('preferences')}
        />
        <MenuRow icon={Bell} label="Notifications" onClick={() => setView('preferences')} />
      </SectionCard>

      {/* Section 4: Offers & Rewards */}
      <SectionCard title="Offers & Rewards">
        <MenuRow
          icon={TicketPercent}
          label="Available Coupons"
          badge={coupons.length > 0 ? `${coupons.length} live` : undefined}
          onClick={() => navigate('/offers')}
        />
        <MenuRow icon={Sparkles} label="My Offers" onClick={() => navigate('/offers')} />
        <MenuRow icon={Gift} label="REVON Rewards" onClick={() => setView('rewards')} />
        <MenuRow
          icon={Copy}
          label="Referral & Invite Friends"
          onClick={() => setView('rewards')}
        />
      </SectionCard>

      {/* Section 5: Help & Support */}
      <SectionCard title="Help & Support">
        <MenuRow
          icon={HeadphonesIcon}
          label="Online Ordering Help"
          onClick={() => setView('support')}
        />
        <MenuRow
          icon={HelpCircle}
          label="Frequently Asked Questions"
          onClick={() => setView('faq')}
        />
        <MenuRow icon={Mail} label="Contact Support" onClick={() => setView('support')} />
        <MenuRow
          icon={MessageSquareWarning}
          label="Report an Issue"
          onClick={() => setView('support')}
        />
        <MenuRow
          icon={FileText}
          label="Refund & Cancellation Help"
          onClick={() => navigate('/legal')}
        />
      </SectionCard>

      {/* Section 6: More */}
      <SectionCard title="More">
        <MenuRow icon={Info} label="About REVON" onClick={() => setView('about')} />
        <MenuRow
          icon={FileText}
          label="Terms & Conditions"
          onClick={() => navigate('/legal')}
        />
        <MenuRow
          icon={ShieldCheck}
          label="Privacy Policy"
          onClick={() => navigate('/legal')}
        />
        <MenuRow icon={FileText} label="Refund Policy" onClick={() => navigate('/legal')} />
        <MenuRow
          icon={Accessibility}
          label="Accessibility"
          onClick={() => setView('accessibility')}
        />
        <MenuRow icon={Settings} label="Settings" onClick={() => setView('settings')} />
        <MenuRow icon={LogOut} label="Log Out" onClick={() => setLogoutModal(true)} />
        <MenuRow
          icon={Trash2}
          label="Delete Account"
          danger
          onClick={() => setDeleteModal(true)}
        />
      </SectionCard>

      {/* Modals */}
      <ConfirmModal
        open={logoutModal}
        title="Log out of REVON?"
        description="You’ll need to sign in again to access saved addresses, order tracking, and personalised offers."
        confirmLabel="Log Out"
        busy={actionBusy}
        onCancel={() => setLogoutModal(false)}
        onConfirm={async () => {
          setActionBusy(true);
          try {
            await logout();
            setLogoutModal(false);
            showToast('Signed out cleanly', 'info');
          } finally {
            setActionBusy(false);
          }
        }}
      />

      <ConfirmModal
        open={deleteModal}
        title="Delete your REVON account?"
        description="Your personal profile, saved addresses, and active sessions will be permanently deactivated and anonymized. This cannot be undone."
        confirmLabel="Delete Account"
        danger
        busy={actionBusy}
        onCancel={() => setDeleteModal(false)}
        onConfirm={async () => {
          setActionBusy(true);
          try {
            await api.del('/auth/privacy/delete-account');
            await logout();
            setDeleteModal(false);
            showToast('Account deactivated', 'info');
          } finally {
            setActionBusy(false);
          }
        }}
      />
    </div>
  );
}
