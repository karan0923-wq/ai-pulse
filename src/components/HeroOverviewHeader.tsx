import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Brain,
  Compass,
  Lightbulb,
  Newspaper,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { AIModel, ChangelogUpdate } from '../types/aiPulse';
import type { ActiveTab } from './Header';

interface HeroOverviewHeaderProps {
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  modelCount: number;
  updateCount: number;
  models?: AIModel[];
  updates?: ChangelogUpdate[];
  onSelectModel?: (model: AIModel) => void;
  onNavigate: (tab: ActiveTab) => void;
  canAccessProTabs?: boolean;
}

const QUICK_ACTIONS: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof Trophy;
  accent: string;
  badge?: 'NEW' | 'PRO';
}> = [
  {
    id: 'rankings',
    label: 'Rankings',
    icon: Trophy,
    accent:
      'from-amber-100 to-orange-50 text-amber-700 border-amber-300/70 dark:from-amber-500/22 dark:to-orange-500/12 dark:text-amber-300 dark:border-amber-400/35 hover:shadow-amber-500/20',
  },
  {
    id: 'prompt-studio',
    label: 'Prompt',
    icon: Sparkles,
    accent:
      'from-violet-100 to-fuchsia-50 text-violet-700 border-violet-300/70 dark:from-violet-500/28 dark:to-fuchsia-500/15 dark:text-violet-200 dark:border-violet-400/45 hover:shadow-violet-500/25',
    badge: 'NEW',
  },
  {
    id: 'ai-iq',
    label: 'Quiz',
    icon: Brain,
    accent:
      'from-sky-100 to-cyan-50 text-sky-700 border-sky-300/70 dark:from-sky-500/25 dark:to-cyan-500/14 dark:text-sky-300 dark:border-sky-400/35 hover:shadow-sky-500/20',
  },
  {
    id: 'ideas-vault',
    label: 'Ideas',
    icon: Lightbulb,
    accent:
      'from-emerald-100 to-teal-50 text-emerald-700 border-emerald-300/70 dark:from-lime-500/22 dark:to-emerald-500/14 dark:text-lime-300 dark:border-lime-400/40 hover:shadow-emerald-500/20',
  },
  {
    id: 'safety',
    label: 'Safety',
    icon: ShieldAlert,
    accent:
      'from-rose-100 to-red-50 text-rose-700 border-rose-300/70 dark:from-rose-500/24 dark:to-red-500/14 dark:text-rose-300 dark:border-rose-400/35 hover:shadow-rose-500/20',
    badge: 'PRO',
  },
  {
    id: 'capabilities',
    label: 'Which AI',
    icon: Compass,
    accent:
      'from-indigo-100 to-blue-50 text-indigo-700 border-indigo-300/70 dark:from-indigo-500/24 dark:to-blue-500/14 dark:text-indigo-200 dark:border-indigo-400/35 hover:shadow-indigo-500/20',
  },
];

const SEARCHABLE_PAGES: Array<{ id: ActiveTab; label: string; keywords: string }> = [
  { id: 'rankings', label: 'Rankings & Benchmarks', keywords: 'rankings leaderboard elo benchmark score compare' },
  { id: 'updates', label: 'Updates & Changelog', keywords: 'updates news release launch changelog' },
  { id: 'prompt-studio', label: 'Prompt Studio', keywords: 'prompt studio master generator image' },
  { id: 'free-tools', label: 'Free & Paid AI Tools', keywords: 'free paid tools directory apps' },
  { id: 'safety', label: 'Safety Radar', keywords: 'safety radar scam url github checker security' },
  { id: 'ideas-vault', label: 'Ideas Vault', keywords: 'ideas vault business earn freelancing' },
  { id: 'ai-iq', label: 'AI IQ Quiz', keywords: 'quiz iq test awareness' },
  { id: 'capabilities', label: 'Which AI (Capabilities)', keywords: 'which ai matrix compare strengths' },
];

export function HeroOverviewHeader({
  globalQuery,
  onGlobalQueryChange,
  modelCount,
  updateCount,
  models = [],
  updates = [],
  onSelectModel,
  onNavigate,
  canAccessProTabs = true,
}: HeroOverviewHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const results = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { models: [] as AIModel[], updates: [] as ChangelogUpdate[], pages: [] as typeof SEARCHABLE_PAGES };
    const matchedModels = models
      .filter((m) =>
        `${m.name} ${m.provider} ${m.family} ${m.apiId}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const matchedUpdates = updates
      .filter((u) =>
        `${u.title} ${u.provider} ${u.summary}`.toLowerCase().includes(q)
      )
      .slice(0, 3);
    const matchedPages = SEARCHABLE_PAGES.filter((p) =>
      `${p.label} ${p.keywords}`.toLowerCase().includes(q)
    ).slice(0, 3);
    return { models: matchedModels, updates: matchedUpdates, pages: matchedPages };
  }, [globalQuery, models, updates]);

  const hasAnyResults =
    results.models.length > 0 || results.updates.length > 0 || results.pages.length > 0;
  const showDropdown = dropdownOpen && globalQuery.trim().length > 0;

  const handleSubmit = () => {
    const q = globalQuery.trim();
    if (!q) {
      onNavigate('rankings');
      return;
    }
    setDropdownOpen(false);
    if (results.models.length === 1 && onSelectModel) {
      onSelectModel(results.models[0]);
      return;
    }
    onNavigate('rankings');
  };

  return (
    <section className="relative z-[30] overflow-visible rounded-3xl border border-slate-900/[0.08] bg-white/75 px-5 py-12 text-center text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b0f1b]/75 dark:text-white dark:shadow-[0_24px_60px_-25px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.1)] sm:px-10 sm:py-16">
      {/* Clipped atmospheric backdrop layer so live search dropdown can overflow cleanly */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
        <div className="hero-grid-3d opacity-25 dark:opacity-100" />
        <div className="animate-orb-slow absolute -top-28 left-1/2 h-80 w-[46rem] -translate-x-1/2 rounded-full bg-indigo-300/35 blur-[120px] dark:bg-indigo-600/24" />
        <div
          className="animate-orb-slow absolute -bottom-24 left-[18%] h-64 w-80 rounded-full bg-emerald-200/40 blur-[110px] dark:bg-teal-500/14"
          style={{ animationDelay: '-5s' }}
        />
        <div
          className="animate-orb-slow absolute -bottom-20 right-[18%] h-64 w-80 rounded-full bg-sky-200/45 blur-[110px] dark:bg-sky-500/16"
          style={{ animationDelay: '-2.5s' }}
        />
      </div>

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center">
        <span className="hero-badge-glass-3d inline-flex items-center gap-2 rounded-full bg-white/75 px-4 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)] dark:bg-emerald-400" />
          Live Observatory · {modelCount} Models · {updateCount} Updates
        </span>

        <h1 className="hero-title-glass-3d font-hero mt-5 text-3xl font-extrabold uppercase leading-[1.0] tracking-[-0.03em] sm:text-5xl lg:text-[3.45rem]">
          Explore the AI Frontier
        </h1>

        <p className="mt-3 max-w-xl text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
          Track live frontier benchmarks, craft master prompts, verify suspicious links, and stay
          ahead of every breakthrough in real time.
        </p>

        {/* Sleek Wide 3D Glassmorphic Floating Prompt / Search Bar + Live Results Dropdown */}
        <div ref={searchWrapRef} className="relative z-20 mt-8 w-full max-w-2xl pointer-events-auto">
          <div className="hero-search-glow glass-sheen relative flex w-full items-center rounded-2xl border border-white/85 bg-white/65 p-1.5 shadow-[0_12px_32px_-6px_rgba(15,23,42,0.10),0_4px_10px_-2px_rgba(15,23,42,0.05),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(15,23,42,0.04)] backdrop-blur-2xl transition dark:border-white/12 dark:bg-[#121624]/60 dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.6),inset_0_1.5px_0_rgba(255,255,255,0.18),inset_0_-1.5px_2px_rgba(0,0,0,0.35)]">
            <Search className="ml-3.5 h-[18px] w-[18px] shrink-0 text-indigo-600 dark:text-indigo-300" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onGlobalQueryChange(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ask AI Pulse, search models, or paste a prompt..."
              aria-label="Hero search and prompt bar"
              className="w-full bg-transparent px-3 py-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => {
                  onGlobalQueryChange('');
                  setDropdownOpen(false);
                }}
                aria-label="Clear search"
                className="mr-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onNavigate('prompt-studio');
              }}
              className="neon-pill-btn hidden shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white sm:inline-flex"
            >
              <span>Prompt Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Instant Live Results Dropdown */}
          {showDropdown && (
            <div className="animate-fade-up absolute left-0 right-0 top-full z-[999] mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-900/12 bg-[rgba(255,255,255,0.96)] p-2 text-left shadow-[0_28px_64px_rgba(15,23,42,0.22)] backdrop-blur-[28px] backdrop-saturate-[160%] dark:border-white/[0.14] dark:bg-[rgba(10,14,24,0.96)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.14)]">
              {!hasAnyResults ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                  <span>No exact model match for &ldquo;{globalQuery}&rdquo;.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onNavigate('prompt-studio');
                    }}
                    className="font-bold text-indigo-600 hover:underline dark:text-indigo-300"
                  >
                    Open Prompt Studio →
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {results.models.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Models
                      </p>
                      {results.models.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            if (onSelectModel) onSelectModel(m);
                            else onNavigate('rankings');
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <span className="truncate font-semibold text-slate-900 dark:text-white">
                            {m.name}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {m.provider}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.updates.length > 0 && (
                    <div className="border-t border-slate-900/10 pt-1.5 dark:border-white/10">
                      <p className="px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Updates
                      </p>
                      {results.updates.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            onNavigate('updates');
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <Newspaper className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span className="flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
                            {u.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.pages.length > 0 && (
                    <div className="border-t border-slate-900/10 pt-1.5 dark:border-white/10">
                      <p className="px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Pages &amp; Tools
                      </p>
                      {results.pages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            onNavigate(p.id);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/10 dark:text-indigo-300"
                        >
                          <span>{p.label}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6 Floating Circular Glass Icon Pills */}
        <div className="mt-9 grid grid-cols-3 gap-x-5 gap-y-4 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-6">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            const showProBadge = action.badge === 'PRO' && !canAccessProTabs;
            const showNewBadge = action.badge === 'NEW';
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className="group relative flex flex-col items-center gap-2 focus:outline-none"
              >
                <span
                  className={`glass-sheen relative flex h-14 w-14 items-center justify-center rounded-full border bg-gradient-to-br shadow-[0_10px_24px_-6px_rgba(15,23,42,0.12),inset_0_1.5px_0_rgba(255,255,255,0.95),inset_0_-1.5px_2px_rgba(15,23,42,0.05)] backdrop-blur-xl transition-all duration-200 ease-out group-hover:-translate-y-1 group-hover:scale-105 group-active:translate-y-0 group-active:scale-95 dark:shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),inset_0_1.5px_0_rgba(255,255,255,0.18),inset_0_-1.5px_2px_rgba(0,0,0,0.35)] ${action.accent}`}
                >
                  <Icon className="h-5 w-5" />
                  {showNewBadge && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-emerald-500 px-1.5 py-0.5 font-mono text-[8.5px] font-bold leading-none text-white shadow-sm dark:bg-lime-400 dark:text-slate-950">
                      NEW
                    </span>
                  )}
                  {showProBadge && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-indigo-600 px-1.5 py-0.5 font-mono text-[8.5px] font-bold leading-none text-white shadow-sm dark:bg-violet-500">
                      PRO
                    </span>
                  )}
                </span>
                <span className="font-display text-[11.5px] font-semibold text-slate-700 transition group-hover:text-slate-950 dark:text-slate-300 dark:group-hover:text-white">
                  {action.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
