'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  CheckSquare,
  Home,
  Layers,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Repeat,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { NAV } from '@/lib/constants';
import { lineName, roleName, upcomingFor } from '@/lib/domain';
import { fmtDT } from '@/lib/utils';
import { useStore } from '@/lib/store';
import { Login } from './Login';
import { DialogHost, ToastHost } from './ui';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  repeat: Repeat,
  checkSquare: CheckSquare,
  shield: ShieldCheck,
  layers: Layers,
  barChart: BarChart3,
  settings: Settings,
};

function UpcomingChangeovers() {
  const store = useStore();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  return (
    <div role="status">
      {upcomingFor(store, now).map((co) => (
        <Link key={co.id} href={`/co/${co.id}`} className="mb-3 block min-h-[44px] rounded-md bg-warn-soft px-3 py-3 text-sm text-ink [overflow-wrap:anywhere] hover:underline focus-visible:underline active:underline">
          <strong>Sắp chuyển đổi · {fmtDT(co.plannedStart)}</strong> · {lineName(store, co.lineId)} · {co.id}
        </Link>
      ))}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, error, user, logout, connected, mode, refresh } = useStore();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const saved = localStorage.getItem('smed.theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
      setDark(saved === 'dark');
    } else {
      setDark(window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    const val = next ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', val);
    localStorage.setItem('smed.theme', val);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-ink-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <RefreshCw className="h-4 w-4 animate-spin text-accent" />
          Đang tải dữ liệu SMED…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg p-6 text-center">
        <div className="text-lg font-bold text-bad">Không kết nối được Supabase</div>
        <div className="max-w-md text-sm text-ink-2">{error}</div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Login />
        <ToastHost />
      </>
    );
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-nav text-nav-ink">
      <div className="flex items-center justify-between px-4 py-4">
        <div>
          <div className="font-display text-2xl font-bold leading-none text-white">SMED</div>
          <div className="text-[11px] text-nav-ink/70">Changeover System</div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-md p-1 text-nav-ink md:hidden"
          aria-label="Đóng menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2.5">
        {NAV.map((item) => {
          const Icon = ICONS[item.icon] || Home;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'bg-nav-active text-white'
                  : 'text-nav-ink hover:bg-nav-active/50 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex items-center justify-between px-1 text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-ok' : 'bg-bad'}`} />
            {mode === 'cloud' ? (connected ? 'Supabase live' : 'Mất kết nối') : 'Local mode'}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded p-1 text-nav-ink hover:bg-white/10 hover:text-white"
            aria-label="Đổi giao diện sáng/tối"
          >
            {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">{user.name}</div>
            <div className="truncate text-[11px] text-nav-ink/70">{roleName(user.role)}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded p-1.5 text-nav-ink hover:bg-white/10 hover:text-white"
            title="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 md:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setDrawerOpen(false)} />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-40 flex h-13 items-center justify-between bg-nav px-3 text-white md:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="rounded-md p-1.5 hover:bg-white/10"
            aria-label="Mở menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-xl font-bold">SMED Changeover</span>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-md p-1.5 hover:bg-white/10"
            aria-label="Đổi giao diện"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main key={user.id} className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6">
          <UpcomingChangeovers />
          {children}
        </main>
      </div>

      <ToastHost />
      <DialogHost />
    </div>
  );
}
