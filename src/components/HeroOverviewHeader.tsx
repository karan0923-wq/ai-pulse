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
    accent: 'from-amber-500/22 to-orange-500/12 text-amber-300 border-amber-400/35 hover:shadow-amber-500/25',
  },
  {
    id: 'prompt-studio',
    label: 'Prompt',
    icon: Sparkles,
    accent: 'from-violet-500/28 to-fuchsia-500/15 text-violet-200 border-violet-400/45 hover:shadow-violet-500/35',
    badge: 'NEW',
  },
  {
    id: 'ai-iq',
    label: 'Quiz',
    icon: Brain,
    accent: 'from-sky-500/25 to-cyan-500/14 text-sky-300 border-sky-400/35 hover:shadow-sky-500/25',
  },
  {
    id: 'ideas-vault',
    label: 'Ideas',
    icon: Lightbulb,
    accent: 'from-lime-500/22 to-emerald-500/14 text-lime-300 border-lime-400/40 hover:shadow-lime-500/25',
  },
  {
    id: 'safety',
    label: 'Safety',
    icon: ShieldAlert,
    accent: 'from-rose-500/24 to-red-500/14 text-rose-300 border-rose-400/35 hover:shadow-rose-500/25',
    badge: 'PRO',
  },
  {
    id: 'capabilities',
    label: 'Which AI',
    icon: Compass,
    accent: 'from-indigo-500/24 to-blue-500/14 text-indigo-200 border-indigo-400/35 hover:shadow-indigo-500/25',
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
    <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#05060d] px-5 py-12 text-center text-white shadow-[0_24px_70px_-25px_rgba(124,58,237,0.45)] sm:px-10 sm:py-16">
      {/* Animated 3D Perspective Grid Backdrop */}
      <div className="hero-grid-3d pointer-events-none" aria-hidden="true" />

      {/* Layered Atmospheric Orbs */}
      <div
        className="animate-orb-slow pointer-events-none absolute -top-28 left-1/2 h-80 w-[46rem] -translate-x-1/2 rounded-full bg-violet-600/30 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="animate-orb-slow pointer-events-none absolute -bottom-24 left-[18%] h-64 w-80 rounded-full bg-lime-400/16 blur-[110px]"
        style={{ animationDelay: '-5s' }}
        aria-hidden="true"
      />
      <div
        className="animate-orb-slow pointer-events-none absolute -bottom-20 right-[18%] h-64 w-80 rounded-full bg-sky-500/20 blur-[110px]"
        style={{ animationDelay: '-2.5s' }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/12 px-4 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-violet-200 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_8px_#a3e635]" />
          Live Observatory · {modelCount} Models · {updateCount} Updates
        </span>

        <h1 className="entry-3d-title font-hero mt-5 text-3xl font-extrabold uppercase leading-[0.98] tracking-[-0.03em] text-white sm:text-5xl lg:text-[3.4rem]">
          Explore the{' '}
          <span className="bg-gradient-to-r from-violet-300 via-sky-200 to-lime-300 bg-clip-text text-transparent">
            AI Frontier
          </span>
        </h1>

        <p className="mt-3 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
          Track live frontier benchmarks, craft master prompts, verify suspicious links, and stay
          ahead of every breakthrough in real time.
        </p>

        {/* Sleek Wide Glassmorphic Floating Prompt / Search Bar */}
        <div className="hero-search-glow relative mt-8 flex w-full max-w-2xl items-center rounded-2xl border border-white/15 bg-white/[0.055] p-1.5 shadow-xl shadow-black/40 backdrop-blur-2xl transition">
          <Sparkles className="ml-3.5 h-[18px] w-[18px] shrink-0 text-violet-300" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => onGlobalQueryChange(e.target.value)}
            placeholder="Ask AI Pulse, search models, or paste a prompt..."
            aria-label="Hero search and prompt bar"
            className="w-full bg-transparent px-3 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onGlobalQueryChange('')}
              aria-label="Clear search"
              className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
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
                  className={`relative flex h-14 w-14 items-center justify-center rounded-full border bg-gradient-to-br backdrop-blur-xl transition-all duration-200 group-hover:-translate-y-1.5 group-hover:scale-105 group-hover:shadow-lg ${action.accent}`}
                >
                  <Icon className="h-5 w-5" />
                  {showNewBadge && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-lime-400 px-1.5 py-0.5 font-mono text-[8.5px] font-bold leading-none text-slate-950 shadow-sm">
                      NEW
                    </span>
                  )}
                  {showProBadge && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-violet-500 px-1.5 py-0.5 font-mono text-[8.5px] font-bold leading-none text-white shadow-sm">
                      PRO
                    </span>
                  )}
                </span>
                <span className="font-display text-[11.5px] font-semibold text-slate-300 transition group-hover:text-white">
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
