import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Radio, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export interface PortalNavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function PortalShell({
  portalTitle,
  portalSubtitle,
  navItems,
  wsConnected = false,
  headerRight,
  mobileBottomNav = false,
  children,
}: {
  portalTitle: string;
  portalSubtitle: string;
  navItems: PortalNavItem[];
  wsConnected?: boolean;
  headerRight?: React.ReactNode;
  mobileBottomNav?: boolean;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isActive = (to: string, idx: number) =>
    idx === 0 ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);

  const handleLogout = async () => {
    await logout();
    navigate('/account');
  };

  return (
    <div className="flex min-h-screen bg-canvas text-chocolate">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-revborder bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-revborder bg-brandyellow px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-chocolate text-base font-black italic text-brandyellow">
            R
          </span>
          <div className="leading-tight">
            <div className="text-base font-black italic tracking-wide text-chocolate">REVON</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-chocolate/80">
              {portalTitle}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = isActive(item.to, idx);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                  active
                    ? 'bg-brandyellow text-chocolate shadow-sm'
                    : 'text-sectext hover:bg-lightyellow/60 hover:text-chocolate'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="rounded-full bg-chocolate px-2 py-0.5 text-[10px] font-extrabold text-brandyellow">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-revborder p-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-canvas p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chocolate text-xs font-black text-brandyellow">
              {user?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-xs font-extrabold text-chocolate">
                {user?.full_name}
              </div>
              <div className="truncate text-[10px] font-semibold uppercase text-sectext">
                {user?.role.replace(/_/g, ' ')}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-revborder bg-white py-2 text-xs font-bold text-red-700 transition hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-revborder bg-white/95 px-4 py-3 backdrop-blur-md lg:px-7">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-brandyellow text-chocolate lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className="truncate text-base font-black text-chocolate sm:text-lg">
                {portalTitle}
              </h1>
              <p className="truncate text-[11px] font-medium text-sectext">{portalSubtitle}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold sm:inline-flex ${
                wsConnected
                  ? 'border-emerald-200 bg-emerald-50 text-[#16834A]'
                  : 'border-revborder bg-canvas text-sectext'
              }`}
            >
              <Radio className={`h-3 w-3 ${wsConnected ? 'animate-pulse' : ''}`} />
              {wsConnected ? 'Live' : 'Sync'}
            </span>
            {headerRight}
          </div>
        </header>

        <main
          className={`flex-1 p-4 sm:p-6 lg:p-7 ${
            mobileBottomNav ? 'pb-24 lg:pb-8' : 'pb-10'
          }`}
        >
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Nav (Delivery Partner mobile-first experience) */}
      {mobileBottomNav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-revborder bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-around">
            {navItems.slice(0, 5).map((item, idx) => {
              const Icon = item.icon;
              const active = isActive(item.to, idx);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold ${
                    active ? 'bg-brandyellow text-chocolate' : 'text-sectext'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-[#DC2626]" />
                  ) : null}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-chocolate/50 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-soft"
          >
            <div className="flex items-center justify-between bg-brandyellow px-4 py-4">
              <div className="font-black italic text-chocolate">REVON • {portalTitle}</div>
              <button onClick={() => setDrawerOpen(false)} className="rounded-full p-1 text-chocolate">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const active = isActive(item.to, idx);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold ${
                      active ? 'bg-brandyellow text-chocolate' : 'text-sectext hover:bg-lightyellow/60'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="flex-1">{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="rounded-full bg-chocolate px-2 py-0.5 text-[10px] font-bold text-brandyellow">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-revborder p-4">
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

