import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Crown,
  Download,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  getEffectivePlan,
  getPlanDisplayLabel,
  hasProAccess,
  isOwnerAccount,
  type UserProfile,
} from '../lib/authService';
import { cn } from '../lib/format';
import type { LiveSyncPayload } from '../types/aiPulse';
import { AutoSyncControl } from './AutoSyncControl';

export type ActiveTab =
  | 'overview'
  | 'rankings'
  | 'updates'
  | 'world-now'
  | 'free-tools'
  | 'prompt-studio'
  | 'ai-iq'
  | 'ideas-vault'
  | 'safety'
  | 'privacy'
  | 'capabilities'
  | 'analytics'
  | 'schema';

const TAB_TITLES: Record<ActiveTab, string> = {
  overview: 'Home',
  rankings: 'Rankings & Benchmarks',
  updates: 'Updates & Changelog',
  'world-now': 'Where the World Is Now',
  'free-tools': 'Free & Paid AI',
  'prompt-studio': 'AI Prompt Studio',
  'ai-iq': 'AI IQ Quiz',
  'ideas-vault': 'Ideas Vault',
  safety: 'Safety & Threat Radar',
  privacy: 'Security & Privacy',
  capabilities: 'Which AI for What',
  analytics: 'Analytics',
  schema: 'Schema & Pipeline',
};

interface HeaderProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenInstall: () => void;
  currentUser: UserProfile | null;
  isIndiaRegion: boolean;
  onOpenSignIn: () => void;
  onOpenAccount: () => void;
  onOpenAppSettings?: () => void;
  onReplayIntro?: () => void;
  onSignOut?: () => void;
  onOpenUpgrade: () => void;
  modelCount: number;
  updateCount: number;
  syncState: LiveSyncPayload | null;
  syncing: boolean;
  onSyncNow: () => void;
  onUpdateSyncConfig: (enabled: boolean, intervalMinutes: number) => void;
}

export function Header({
  activeTab,
  onOpenMobileMenu,
  globalQuery,
  onGlobalQueryChange,
  theme,
  onToggleTheme,
  onOpenInstall,
  currentUser,
  isIndiaRegion,
  onOpenSignIn,
  onOpenAccount,
  onOpenAppSettings,
  onReplayIntro,
  onSignOut,
  onOpenUpgrade,
  modelCount,
  updateCount,
  syncState,
  syncing,
  onSyncNow,
  onUpdateSyncConfig,
}: HeaderProps) {
  const userHasPro = hasProAccess(currentUser);
  const owner = isOwnerAccount(currentUser);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [profileMenuOpen]);

  return (
    <header className="sticky top-0 z-[100] border-b border-subtle bg-[color:var(--bg-canvas)]/88 backdrop-blur-xl">
      <div className="mx-auto max-w-[1520px] px-3 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between gap-2">
          {/* Left: Mobile Hamburger + Compact Logo Mark */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-[color:var(--bg-surface)] text-secondary transition hover:text-primary md:hidden"
            >
              <Menu className="h-[18px] w-[18px]" />
            </button>

            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-lime-400 text-slate-950 md:hidden">
              <Activity className="h-4 w-4" strokeWidth={2.6} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="hidden truncate font-display text-sm font-extrabold tracking-tight text-primary sm:block sm:text-base">
                  {TAB_TITLES[activeTab]}
                </h2>
                <span className="truncate font-hero text-sm font-extrabold uppercase tracking-wider text-primary sm:hidden">
                  AI Pulse
                </span>
                <span className="hidden rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300 sm:inline-flex">
                  Dec 2026
                </span>
              </div>
              <p className="hidden text-[11px] text-muted sm:block">
                {modelCount} models · {updateCount} updates tracked
              </p>
            </div>
          </div>

          {/* Center Search (compact, hidden on overview desktop where Hero search shines) */}
          {activeTab !== 'overview' && (
            <div className="relative hidden max-w-md flex-1 md:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => onGlobalQueryChange(e.target.value)}
                placeholder="Search models, providers, updates..."
                aria-label="Global dashboard search"
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-surface)] py-1.5 pl-9 pr-9 text-sm text-primary placeholder:text-muted transition focus:border-violet-500/60 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => onGlobalQueryChange('')}
                  aria-label="Clear search"
                  title="Clear search"
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <AutoSyncControl
              syncState={syncState}
              syncing={syncing}
              onSyncNow={onSyncNow}
              onUpdateConfig={onUpdateSyncConfig}
            />

            <button
              type="button"
              onClick={onOpenInstall}
              title="Install on laptop/phone or download offline copy"
              className="glass-3d-pill hidden h-9 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-secondary hover:text-primary sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Get App</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="glass-3d-pill hidden h-9 w-9 items-center justify-center rounded-xl p-1.5 text-secondary hover:text-primary sm:inline-flex"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {!userHasPro && isIndiaRegion && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                title="Upgrade (₹49 / month)"
                className="neon-pill-btn inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white sm:gap-1.5 sm:px-3.5 sm:text-xs"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Upgrade</span>
              </button>
            )}

            {currentUser ? (() => {
              const effPlan = getEffectivePlan(currentUser);
              const planLabel = getPlanDisplayLabel(effPlan);
              const shortName = owner
                ? 'MR.KARAN'
                : (currentUser.fullName || currentUser.email.split('@')[0]).split(' ')[0];
              const initials = owner
                ? 'MK'
                : (currentUser.fullName || currentUser.email).slice(0, 2).toUpperCase();
              return (
                <div ref={profileMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    title={`Profile Menu (${planLabel})`}
                    aria-label={`Profile Menu (${planLabel})`}
                    aria-expanded={profileMenuOpen}
                    className="glass-3d-pill inline-flex h-9 shrink-0 items-center gap-2 rounded-full p-1 text-xs font-semibold text-primary sm:pl-1 sm:pr-2.5"
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/30 to-lime-400/25 font-display text-[10px] font-extrabold text-primary sm:h-6 sm:w-6">
                      {initials}
                    </span>
                    <span className="hidden max-w-[90px] truncate xl:inline">{shortName}</span>
                    <span
                      className={cn(
                        'hidden rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider sm:inline-flex',
                        effPlan === 'owner'
                          ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : effPlan === 'ultra'
                          ? 'border-[#7C5CFC]/50 bg-[#7C5CFC]/20 text-[#7C5CFC] dark:text-[#C4B5FD]'
                          : effPlan === 'pro'
                          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary'
                      )}
                    >
                      {planLabel}
                    </span>
                  </button>

                  {profileMenuOpen && (
                    <div className="animate-fade-up absolute right-0 top-11 z-[125] w-60 overflow-hidden rounded-2xl border border-slate-900/12 bg-[rgba(255,255,255,0.95)] p-1.5 text-xs shadow-[0_24px_60px_rgba(15,23,42,0.2)] backdrop-blur-[28px] backdrop-saturate-[160%] dark:border-white/[0.14] dark:bg-[rgba(10,14,24,0.94)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.14)]">
                      <div className="border-b border-subtle px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-display text-sm font-bold text-primary">
                            {shortName}
                          </p>
                          <span className="rounded-full border border-indigo-400/35 bg-indigo-500/12 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-indigo-600 dark:text-indigo-300">
                            {planLabel}
                          </span>
                        </div>
                        <p className="truncate font-mono text-[10px] text-muted">
                          {currentUser.email}
                        </p>
                      </div>

                      <div className="space-y-0.5 p-1">
                        {onOpenAppSettings && (
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onOpenAppSettings();
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-primary transition hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                          >
                            <Settings className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />
                            <span>Settings</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onOpenAccount();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-secondary transition hover:bg-slate-900/[0.06] hover:text-primary dark:hover:bg-white/[0.08]"
                        >
                          <User className="h-4 w-4 text-sky-500 dark:text-sky-300" />
                          <span>{owner ? 'Account & Owner Panel' : 'Account Center'}</span>
                        </button>
                        {onReplayIntro && (
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onReplayIntro();
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-secondary transition hover:bg-slate-900/[0.06] hover:text-primary dark:hover:bg-white/[0.08]"
                          >
                            <Sparkles className="h-4 w-4 text-emerald-500 dark:text-emerald-300" />
                            <span>Replay Welcome Screen</span>
                          </button>
                        )}
                      </div>

                      {onSignOut && (
                        <div className="border-t border-subtle p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onSignOut();
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300"
                          >
                            <LogOut className="h-4 w-4" />
                            <span>Sign Out</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })() : (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Search */}
        {activeTab !== 'overview' && (
          <div className="relative pb-2.5 md:hidden">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => onGlobalQueryChange(e.target.value)}
              placeholder="Search models, providers, updates..."
              aria-label="Global dashboard search"
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-surface)] py-2 pl-9 pr-9 text-sm text-primary placeholder:text-muted focus:border-violet-500/60 focus:outline-none"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => onGlobalQueryChange('')}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-2 top-[calc(50%-5px)] inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
