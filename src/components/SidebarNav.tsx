import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BarChart3,
  Brain,
  Compass,
  Crown,
  Database,
  Download,
  FileText,
  Home,
  KeyRound,
  LayoutGrid,
  Lightbulb,
  Lock,
  LogIn,
  Moon,
  Newspaper,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  Upload,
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
import type { ActiveTab } from './Header';

interface SidebarNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  currentUser: UserProfile | null;
  isIndiaRegion: boolean;
  canAccessProTabs: boolean;
  canAccessAdmin: boolean;
  importedCount: number;
  onOpenSignIn: () => void;
  onOpenAccount: () => void;
  onOpenUpgrade: () => void;
  onOpenAdmin: () => void;
  onOpenTerms: () => void;
  onOpenApiSettings: () => void;
  onReplayEntry: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onOpenInstall?: () => void;
  onSyncNow?: () => void;
}

const MAIN_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'rankings', label: 'Rankings', icon: Trophy },
  { id: 'updates', label: 'Updates', icon: Newspaper },
  { id: 'world-now', label: 'World Now', icon: Radar },
  { id: 'free-tools', label: 'Free & Paid AI', icon: LayoutGrid },
  { id: 'prompt-studio', label: 'Prompt Studio', icon: Sparkles },
  { id: 'ai-iq', label: 'AI IQ Quiz', icon: Brain },
  { id: 'ideas-vault', label: 'Ideas Vault', icon: Lightbulb },
  { id: 'safety', label: 'Safety Radar', icon: ShieldAlert },
  { id: 'capabilities', label: 'Which AI', icon: Compass },
];

export function SidebarNav({
  activeTab,
  onTabChange,
  mobileOpen,
  onCloseMobile,
  currentUser,
  isIndiaRegion,
  canAccessProTabs,
  canAccessAdmin,
  importedCount,
  onOpenSignIn,
  onOpenAccount,
  onOpenUpgrade,
  onOpenAdmin,
  onOpenTerms,
  onOpenApiSettings,
  onReplayEntry,
  theme = 'dark',
  onToggleTheme,
  onOpenInstall,
  onSyncNow,
}: SidebarNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const userHasPro = hasProAccess(currentUser);
  const isOwner = isOwnerAccount(currentUser);
  const portalMenuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 12, left: 88 });

  useEffect(() => {
    if (!menuOpen) return;
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      setMenuPos({
        top: Math.max(12, Math.min(rect.top, window.innerHeight - 320)),
        left: rect.right + 12,
      });
    }
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        (!portalMenuRef.current || !portalMenuRef.current.contains(target))
      ) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // Auto-hide mobile bottom navigation bar on scroll down; show on scroll up / top
  const [hideBottomNav, setHideBottomNav] = useState(false);
  const lastScrollYRef = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY || 0;
      const lastY = lastScrollYRef.current;
      if (currentY <= 60) {
        setHideBottomNav(false);
      } else if (currentY > lastY + 8) {
        setHideBottomNav(true);
      } else if (currentY < lastY - 8) {
        setHideBottomNav(false);
      }
      lastScrollYRef.current = currentY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelectTab = (tab: ActiveTab) => {
    onTabChange(tab);
    onCloseMobile();
  };

  const effPlan = getEffectivePlan(currentUser);
  const planLabel = getPlanDisplayLabel(effPlan);
  const initials = currentUser
    ? isOwner
      ? 'MK'
      : (currentUser.fullName || currentUser.email).slice(0, 2).toUpperCase()
    : '';

  const renderBrandMenu = () => {
    const node = (
      <div
        ref={portalMenuRef}
        style={{ top: menuPos.top, left: menuPos.left }}
        className="animate-fade-up fixed z-[9999] w-60 overflow-hidden rounded-2xl border border-slate-900/12 bg-[rgba(255,255,255,0.95)] shadow-[0_24px_60px_rgba(15,23,42,0.22)] backdrop-blur-[28px] backdrop-saturate-[160%] dark:border-white/[0.14] dark:bg-[rgba(10,14,24,0.94)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.14)]"
      >
      <div className="border-b border-subtle bg-[color:var(--bg-elevated)]/65 px-4 py-3">
        <p className="font-display text-sm font-extrabold text-primary">AI Pulse</p>
        <p className="text-[11px] text-muted">
          {currentUser ? (isOwner ? 'MR.KARAN · Owner' : `${planLabel} Account`) : 'Frontier AI Observatory'}
        </p>
      </div>

      <div className="space-y-0.5 p-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onCloseMobile();
            if (currentUser) onOpenAccount();
            else onOpenSignIn();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-primary transition hover:bg-[color:var(--bg-hover)]"
        >
          <User className="h-4 w-4 text-violet-400" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">Account Center</p>
            <p className="text-[10.5px] text-muted">
              {currentUser ? `${planLabel} plan · profile` : 'Sign in or create account'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            handleSelectTab('privacy');
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-secondary transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Privacy Policy</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onCloseMobile();
            onOpenTerms();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-secondary transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
        >
          <FileText className="h-4 w-4 text-sky-400" />
          <span>Terms of Service</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onCloseMobile();
            onOpenApiSettings();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-secondary transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
        >
          <KeyRound className="h-4 w-4 text-amber-400" />
          <span>Settings / API Keys</span>
        </button>

        <div className="my-1 border-t border-subtle" />

        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onCloseMobile();
            onReplayEntry();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-secondary transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
        >
          <Sparkles className="h-4 w-4 text-lime-400" />
          <span>Replay Welcome Screen</span>
        </button>
      </div>
    </div>
    );
    return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
  };

  return (
    <>
      {/* Desktop Slim Vertical Rail */}
      <aside
        aria-label="Primary sidebar navigation"
        className="glass-nav sticky top-0 z-[150] hidden h-screen w-[80px] shrink-0 flex-col items-center justify-between border-r border-subtle py-3 md:flex"
      >
        {/* Top Logo + Popover Menu */}
        <div ref={menuRef} className="relative flex flex-col items-center">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Open AI Pulse Brand & Account Menu"
            aria-expanded={menuOpen}
            title="AI Pulse Menu (Account, Privacy, Terms, API Keys)"
            className={cn(
              'group relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-500 to-lime-400 text-slate-950 shadow-lg shadow-violet-500/25 transition hover:scale-105',
              menuOpen && 'ring-2 ring-lime-300/70'
            )}
          >
            <Activity className="h-5 w-5" strokeWidth={2.5} />
            <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
              <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-lime-400 opacity-80" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-[color:var(--bg-surface)] bg-lime-400" />
            </span>
          </button>

          {menuOpen && renderBrandMenu()}
        </div>

        {/* Center Main Navigation */}
        <nav className="my-2 flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1.5 no-scrollbar">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isProLocked =
              !canAccessProTabs && (item.id === 'free-tools' || item.id === 'safety');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center',
                  active
                    ? 'glass-3d-nav-item-active text-violet-700 dark:text-violet-200'
                    : 'glass-3d-nav-item text-secondary hover:text-primary'
                )}
              >
                <Icon className={cn('h-4 w-4 transition', active && 'scale-105')} />
                <span className="w-full truncate text-[9.5px] font-semibold leading-none tracking-tight">
                  {item.label}
                </span>
                {isProLocked && (
                  <Lock
                    className="absolute right-1.5 top-1.5 h-2.5 w-2.5 text-violet-400"
                    aria-label="Upgrade required"
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => handleSelectTab('analytics')}
            title="Analytics"
            className={cn(
              'flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition',
              activeTab === 'analytics'
                ? 'bg-violet-500/18 text-violet-600 ring-1 ring-inset ring-violet-500/40 dark:text-violet-300'
                : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
            )}
          >
            <BarChart3 className="h-4 w-4" />
            <span className="text-[9.5px] font-semibold leading-none">Analytics</span>
          </button>

          {/* Owner-ONLY Schema & Pipeline tab */}
          {isOwner && (
            <button
              type="button"
              onClick={() => handleSelectTab('schema')}
              title="Schema & Pipeline (Owner Only)"
              className={cn(
                'flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition',
                activeTab === 'schema'
                  ? 'bg-amber-500/18 text-amber-600 ring-1 ring-inset ring-amber-500/40 dark:text-amber-300'
                  : 'text-amber-600/80 hover:bg-amber-500/10 dark:text-amber-300/80'
              )}
            >
              <Database className="h-4 w-4" />
              <span className="text-[9.5px] font-semibold leading-none">Schema</span>
            </button>
          )}
        </nav>

        {/* Bottom Actions */}
        <div className="flex w-full flex-col items-center gap-2 border-t border-subtle px-2 pt-2.5">
          {!userHasPro && isIndiaRegion && (
            <button
              type="button"
              onClick={onOpenUpgrade}
              title="Upgrade (₹49 / month)"
              className="neon-pill-btn flex w-full flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[9.5px] font-extrabold text-white"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>Upgrade</span>
            </button>
          )}

          {canAccessAdmin && isOwner && (
            <button
              type="button"
              onClick={onOpenAdmin}
              title="Admin / Import (Owner Only)"
              className="relative flex w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-sky-500/35 bg-sky-500/10 py-1.5 text-[9.5px] font-semibold text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import</span>
              {importedCount > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-sky-500 px-1 text-[8.5px] font-bold text-white">
                  {importedCount}
                </span>
              )}
            </button>
          )}

          {currentUser ? (
            <button
              type="button"
              onClick={onOpenAccount}
              title={isOwner ? 'MR.KARAN · Account Center' : `Account Center (${planLabel})`}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/35 bg-gradient-to-br from-violet-500/25 to-indigo-500/20 font-display text-xs font-extrabold text-primary transition hover:border-lime-300/60"
            >
              {initials}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              title="Sign In"
              className="flex w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-1.5 text-[9.5px] font-semibold text-secondary transition hover:border-violet-500/45 hover:text-primary"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[10000] md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="glass-sheen animate-fade-up relative z-10 flex h-full w-72 max-w-[88vw] flex-col overflow-hidden border-r border-white/80 bg-[rgba(255,255,255,0.84)] shadow-[12px_0_48px_rgba(15,23,42,0.16),inset_-1px_0_0_rgba(255,255,255,0.7)] backdrop-blur-[28px] backdrop-saturate-[160%] dark:border-white/[0.14] dark:bg-[rgba(14,18,30,0.82)] dark:shadow-[16px_0_52px_rgba(0,0,0,0.65),inset_-1px_0_0_rgba(129,140,248,0.18)]">
            <div className="flex items-center justify-between border-b border-subtle px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-lime-400 text-slate-950">
                  <Activity className="h-5 w-5" strokeWidth={2.5} />
                </div>
                <div>
                  <p className="font-display text-base font-extrabold text-primary">AI Pulse</p>
                  <p className="text-[10.5px] text-muted">Frontier AI Observatory</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-xl border border-subtle p-1.5 text-secondary hover:text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {MAIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const isProLocked =
                  !canAccessProTabs && (item.id === 'free-tools' || item.id === 'safety');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                      active
                        ? 'glass-3d-nav-item-active text-violet-700 dark:text-violet-200'
                        : 'glass-3d-nav-item text-secondary hover:text-primary'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 whitespace-nowrap text-left">{item.label}</span>
                    {isProLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-violet-400" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleSelectTab('analytics')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                  activeTab === 'analytics'
                    ? 'glass-3d-nav-item-active text-violet-700 dark:text-violet-200'
                    : 'glass-3d-nav-item text-secondary hover:text-primary'
                )}
              >
                <BarChart3 className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Analytics</span>
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('schema')}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                    activeTab === 'schema'
                      ? 'bg-amber-500/18 text-amber-600 ring-1 ring-inset ring-amber-500/35 dark:text-amber-300'
                      : 'text-amber-600/80 hover:bg-amber-500/10 dark:text-amber-300/80'
                  )}
                >
                  <Database className="h-4 w-4" />
                  <span>Schema &amp; Pipeline</span>
                </button>
              )}

              <div className="my-2 border-t border-subtle" />

              <button
                type="button"
                onClick={() => handleSelectTab('privacy')}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Privacy Policy</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenTerms();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <FileText className="h-4 w-4 text-sky-400" />
                <span>Terms of Service</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenApiSettings();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <KeyRound className="h-4 w-4 text-amber-400" />
                <span>Settings / API Keys</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onReplayEntry();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <Sparkles className="h-4 w-4 text-lime-400" />
                <span>Replay Welcome Screen</span>
              </button>

              {/* Mobile quick controls moved out of top bar for clean zero-overlap header */}
              <div className="my-2 border-t border-subtle" />
              <div className="grid grid-cols-3 gap-2 px-0.5">
                {onSyncNow && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onSyncNow();
                    }}
                    className="glass-3d-pill flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold text-secondary hover:text-primary"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                    <span className="whitespace-nowrap">Sync</span>
                  </button>
                )}
                {onOpenInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onOpenInstall();
                    }}
                    className="glass-3d-pill flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold text-secondary hover:text-primary"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                    <span className="whitespace-nowrap">Get App</span>
                  </button>
                )}
                {onToggleTheme && (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="glass-3d-pill flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold text-secondary hover:text-primary"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Moon className="h-3.5 w-3.5 text-violet-500" />
                    )}
                    <span className="whitespace-nowrap">{theme === 'dark' ? 'Light' : 'Dark'}</span>
                  </button>
                )}
              </div>
            </nav>

            <div className="space-y-2 border-t border-subtle p-3">
              {!userHasPro && isIndiaRegion && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenUpgrade();
                  }}
                  className="neon-pill-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold text-white"
                >
                  <Crown className="h-4 w-4" />
                  Upgrade Now
                </button>
              )}
              {canAccessAdmin && isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenAdmin();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 py-2 text-xs font-semibold text-sky-600 dark:text-sky-300"
                >
                  <Upload className="h-4 w-4" />
                  Admin / Import
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Compact Mobile Bottom Navigation Bar (auto-hides on scroll down, Android / iOS safe-area aware) */}
      <nav
        aria-label="Mobile bottom navigation"
        className={cn(
          'glass-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-subtle pb-[env(safe-area-inset-bottom)] transition-all duration-300 ease-out md:hidden',
          hideBottomNav
            ? 'pointer-events-none translate-y-full opacity-0'
            : 'translate-y-0 opacity-100'
        )}
      >
        {(
          [
            { id: 'overview' as ActiveTab, label: 'Home', icon: Home },
            { id: 'rankings' as ActiveTab, label: 'Rankings', icon: Trophy },
            { id: 'free-tools' as ActiveTab, label: 'Tools', icon: LayoutGrid },
            { id: 'prompt-studio' as ActiveTab, label: 'Prompt', icon: Sparkles },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={cn(
                'flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition',
                active
                  ? 'text-[#7C5CFC] dark:text-[#C4B5FD]'
                  : 'text-secondary hover:text-primary'
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            if (currentUser) onOpenAccount();
            else onOpenSignIn();
          }}
          className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold text-secondary transition hover:text-primary"
        >
          <User className="h-[18px] w-[18px]" />
          <span>{currentUser ? 'Account' : 'Sign In'}</span>
        </button>
      </nav>
    </>
  );
}
