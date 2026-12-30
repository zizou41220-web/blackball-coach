'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Video,
  Crosshair,
  Dumbbell,
  Settings,
  Eye,
  Hand,
} from 'lucide-react';
import { DEFAULT_PROFILE, getProfile } from '@/lib/storage';
import type { PlayerProfile } from '@/types';

const NAV_ITEMS = [
  { href: '/', label: 'Accueil', icon: LayoutDashboard },
  { href: '/analyze', label: 'Analyser', icon: Video },
  { href: '/aim-trainer', label: 'Visée 2D', icon: Crosshair },
  { href: '/drills', label: 'Exercices', icon: Dumbbell },
];

export function NavigationShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [profile, setProfile] = useState<PlayerProfile>(DEFAULT_PROFILE);

  useEffect(() => {
    const sync = () => setProfile(getProfile());
    sync();
    window.addEventListener('blackball-profile-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('blackball-profile-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [pathname]);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top,_rgba(15,54,39,0.45)_0%,_rgba(9,12,11,1)_55%)]">
      {/* Top header */}
      <header className="sticky top-0 z-40 border-b border-anthracite-700/80 bg-anthracite-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cuegold-500/60 bg-felt-800 shadow-glow">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-anthracite-950 text-[11px] font-extrabold text-white ring-1 ring-white/20">
                8
              </span>
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-white group-hover:text-cuegold-400 transition">
                Blackball Coach
              </p>
              <p className="text-[11px] text-slate-400">Billard anglais · 100 % local</p>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1 rounded-xl border border-anthracite-700/80 bg-anthracite-900/80 p-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-felt-800 text-cuegold-400 shadow-sm'
                      : 'text-slate-300 hover:bg-anthracite-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Profile badge / settings link */}
          <Link
            href="/settings"
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
              isActive('/settings')
                ? 'border-cuegold-500/70 bg-felt-900/80 text-cuegold-400'
                : 'border-anthracite-700 bg-anthracite-900/80 text-slate-300 hover:border-felt-600 hover:text-white'
            }`}
            title="Profil joueur et paramètres"
          >
            <span className="hidden sm:inline-flex items-center gap-1 text-slate-300">
              <Eye className="h-3.5 w-3.5 text-cuegold-400" />
              {profile.dominantEye === 'left' ? 'G' : 'D'}
            </span>
            <span className="hidden sm:inline text-anthracite-700">|</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-slate-300">
              <Hand className="h-3.5 w-3.5 text-emerald-400" />
              {profile.shootingHand === 'left' ? 'G' : 'D'}
            </span>
            <Settings className="h-4 w-4 sm:ml-1" />
          </Link>
        </div>
      </header>

      {/* Main page content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10 md:pt-7">
        {children}
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Navigation mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-anthracite-700/90 bg-anthracite-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
                  active ? 'text-cuegold-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-cuegold-400' : ''}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            href="/settings"
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
              isActive('/settings') ? 'text-cuegold-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings className="h-5 w-5" />
            <span>Profil</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
