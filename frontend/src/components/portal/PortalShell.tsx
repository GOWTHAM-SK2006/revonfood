import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, LogOut, Menu, Radio, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export interface PortalNavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  group?: string;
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

  const todayStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Group nav items preserving original order
  const groups: { name: string; items: { item: PortalNavItem; idx: number }[] }[] = [];
  navItems.forEach((item, idx) => {
    const g = item.group || '';
    const existing = groups.find((x) => x.name === g);
    if (existing) existing.items.push({ item, idx });
    else groups.push({ name: g, items: [{ item, idx }] });
  });

  return (
    <div className="flex min-h-screen bg-[#FBF7EE] text-chocolate">
      {/* Desktop Fixed Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-revborder/90 bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-[#E8C000]/40 bg-brandyellow px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chocolate text-lg font-black italic text-brandyellow shadow-sm">
            R
          </span>
          <div className="min-w-0 leading-tight">
            <div className="font-sans text-[19px] font-black italic tracking-[0.02em] text-chocolate">
              REVON
            </div>
            <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.1em] text-chocolate/80">
              {portalTitle}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((grp) => (
            <div key={grp.name || 'main'} className="space-y-1">
              {grp.name && (
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-sectext/70">
                  {grp.name}
                </div>
              )}
              {grp.items.map(({ item, idx }) => {
                const Icon = item.icon;
                const active = isActive(item.to, idx);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-bold transition-all duration-150 ${
                      active
                        ? 'bg-brandyellow text-chocolate shadow-[0_6px_16px_-8px_rgba(200,150,0,0.6)]'
                        : 'text-sectext hover:bg-lightyellow/55 hover:text-chocolate'
                    }`}
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
                          active ? 'bg-chocolate text-brandyellow' : 'bg-[#38251D] text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-revborder/90 p-3.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-revborder/70 bg-canvas p-2.5">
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
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-revborder bg-white py-2 text-xs font-bold text-red-700 transition hover:border-red-200 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-revborder/90 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-brandyellow text-chocolate lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className="truncate text-[17px] font-black tracking-[-0.02em] text-chocolate sm:text-xl">
                {portalTitle}
              </h1>
              <p className="truncate text-[11.5px] font-medium text-sectext">{portalSubtitle}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-revborder bg-canvas px-3 py-1.5 text-[11px] font-semibold text-sectext md:inline-flex">
              <CalendarDays className="h-3.5 w-3.5 text-[#C99600]" />
              {todayStr}
            </span>
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold sm:inline-flex ${
                wsConnected
                  ? 'border-emerald-200 bg-emerald-50 text-[#16834A]'
                  : 'border-revborder bg-canvas text-sectext'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wsConnected ? 'animate-pulse bg-[#16834A]' : 'bg-sectext/50'
                }`}
              />
              <Radio className="hidden h-3 w-3" />
              {wsConnected ? 'Live' : 'Sync'}
            </span>
            {headerRight}
          </div>
        </header>

        <main
          className={`flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 ${
            mobileBottomNav ? 'pb-24 lg:pb-8' : 'pb-10'
          }`}
        >
          {/* Generous desktop max-width so 1080p/1440p/4K monitors feel rich & executive */}
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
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
