import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@revon.app', role: 'CUSTOMER' },
  { label: 'Restaurant Owner', email: 'restaurant@revon.app', role: 'RESTAURANT_OWNER' },
  { label: 'Delivery Partner', email: 'delivery@revon.app', role: 'DELIVERY_PARTNER' },
  { label: 'Support Executive', email: 'support@revon.app', role: 'SUPPORT' },
  { label: 'Super Admin', email: 'admin@revon.app', role: 'SUPER_ADMIN' },
];

export function AccountPage() {
  const { user, login, register, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('customer@revon.app');
  const [password, setPassword] = useState('revon123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ full_name: fullName, email, password });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div className="rounded-3xl border border-softborder bg-white p-6 shadow-soft">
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

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link
              to="/orders"
              className="flex items-center justify-center gap-2 rounded-2xl border border-softborder bg-cream py-3 text-sm font-semibold text-chocolate hover:border-amberbrand"
            >
              <UserIcon className="h-4 w-4 text-amberbrand" /> My Orders
            </Link>
            <Link
              to="/dashboard"
              className="flex items-center justify-center gap-2 rounded-2xl bg-chocolate py-3 text-sm font-semibold text-cream hover:bg-amberbrand"
            >
              <LayoutDashboard className="h-4 w-4" /> Open Portal
            </Link>
          </div>

          <button
            onClick={logout}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-softborder py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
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
            : 'Join REVON for seamless dining and delivery.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
            />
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-xl border border-softborder bg-cream px-4 py-3 text-sm outline-none focus:border-amberbrand"
          />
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

        {/* Quick Demo Accounts */}
        <div className="mt-6 border-t border-softborder pt-5">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-mocha">
            Quick Demo Sign-In (Password: revon123)
          </p>
          <div className="flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('revon123');
                  login(acc.email, 'revon123');
                }}
                className="rounded-full border border-softborder bg-cream px-3 py-1 text-xs font-medium text-chocolate hover:border-amberbrand"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

