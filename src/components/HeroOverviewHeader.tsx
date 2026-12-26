import {
  ArrowRight,
  Brain,
  Compass,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { ActiveTab } from './Header';

interface HeroOverviewHeaderProps {
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  modelCount: number;
  updateCount: number;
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

export function HeroOverviewHeader({
  globalQuery,
  onGlobalQueryChange,
  modelCount,
  updateCount,
  onNavigate,
  canAccessProTabs = true,
}: HeroOverviewHeaderProps) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-900/[0.08] bg-white/75 px-5 py-12 text-center text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b0f1b]/75 dark:text-white dark:shadow-[0_24px_60px_-25px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.1)] sm:px-10 sm:py-16">
      {/* Animated 3D Perspective Grid Backdrop (subtle in light mode) */}
      <div
        className="hero-grid-3d pointer-events-none opacity-25 dark:opacity-100"
        aria-hidden="true"
      />

      {/* Layered Atmospheric Orbs (pastel in light mode, restrained obsidian indigo in dark mode) */}
      <div
        className="animate-orb-slow pointer-events-none absolute -top-28 left-1/2 h-80 w-[46rem] -translate-x-1/2 rounded-full bg-indigo-300/35 blur-[120px] dark:bg-indigo-600/24"
        aria-hidden="true"
      />
      <div
        className="animate-orb-slow pointer-events-none absolute -bottom-24 left-[18%] h-64 w-80 rounded-full bg-emerald-200/40 blur-[110px] dark:bg-teal-500/14"
        style={{ animationDelay: '-5s' }}
        aria-hidden="true"
      />
      <div
        className="animate-orb-slow pointer-events-none absolute -bottom-20 right-[18%] h-64 w-80 rounded-full bg-sky-200/45 blur-[110px] dark:bg-sky-500/16"
        style={{ animationDelay: '-2.5s' }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/80 px-4 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-indigo-700 shadow-sm backdrop-blur-md dark:border-violet-400/30 dark:bg-violet-500/12 dark:text-violet-200 dark:shadow-none">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
          Live Observatory · {modelCount} Models · {updateCount} Updates
        </span>

        <h1 className="font-hero mt-5 text-3xl font-extrabold uppercase leading-[0.98] tracking-[-0.03em] text-slate-900 dark:text-white dark:drop-shadow-[0_8px_28px_rgba(0,0,0,0.65)] sm:text-5xl lg:text-[3.4rem]">
          Explore the{' '}
          <span className="bg-gradient-to-r from-indigo-600 via-sky-600 to-teal-600 bg-clip-text text-transparent dark:from-indigo-300 dark:via-sky-200 dark:to-teal-300">
            AI Frontier
          </span>
        </h1>

        <p className="mt-3 max-w-xl text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
          Track live frontier benchmarks, craft master prompts, verify suspicious links, and stay
          ahead of every breakthrough in real time.
        </p>

        {/* Sleek Wide 3D Glassmorphic Floating Prompt / Search Bar */}
        <div className="hero-search-glow glass-sheen relative mt-8 flex w-full max-w-2xl items-center rounded-2xl border border-white/85 bg-white/60 p-1.5 shadow-[0_12px_32px_-6px_rgba(15,23,42,0.10),0_4px_10px_-2px_rgba(15,23,42,0.05),inset_0_1.5px_0_rgba(255,255,255,1),inset_0_-1.5px_2px_rgba(15,23,42,0.04)] backdrop-blur-2xl transition dark:border-white/12 dark:bg-[#121624]/55 dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.6),inset_0_1.5px_0_rgba(255,255,255,0.18),inset_0_-1.5px_2px_rgba(0,0,0,0.35)]">
          <Sparkles className="ml-3.5 h-[18px] w-[18px] shrink-0 text-indigo-600 dark:text-indigo-300" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => onGlobalQueryChange(e.target.value)}
            placeholder="Ask AI Pulse, search models, or paste a prompt..."
            aria-label="Hero search and prompt bar"
            className="w-full bg-transparent px-3 py-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onGlobalQueryChange('')}
              aria-label="Clear search"
              className="mr-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('prompt-studio')}
            className="neon-pill-btn hidden shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white sm:inline-flex"
          >
            <span>Prompt Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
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
