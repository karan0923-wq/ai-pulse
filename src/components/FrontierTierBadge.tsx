import { cn } from '../lib/format';
import {
  FRONTIER_TIERS,
  type FrontierTierInfo,
  type FrontierTierLevel,
} from '../lib/aiManualInsights';

const TIER_STYLES: Record<
  FrontierTierLevel,
  { badge: string; barActive: string; dot: string }
> = {
  0: {
    badge: 'border-slate-500/35 bg-slate-500/10 text-slate-700 dark:text-slate-300',
    barActive: 'bg-slate-400',
    dot: 'bg-slate-400',
  },
  1: {
    badge: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
    barActive: 'bg-sky-500',
    dot: 'bg-sky-500',
  },
  2: {
    badge: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    barActive: 'bg-violet-500',
    dot: 'bg-violet-500',
  },
  3: {
    badge: 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
    barActive: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  4: {
    badge:
      'border-emerald-500/45 bg-gradient-to-r from-emerald-500/15 to-cyan-500/15 text-emerald-700 dark:text-emerald-300',
    barActive: 'bg-gradient-to-r from-emerald-500 to-cyan-400',
    dot: 'bg-emerald-500',
  },
};

export function FrontierTierBadge({
  tier,
  compact = false,
  className,
}: {
  tier: FrontierTierInfo;
  compact?: boolean;
  className?: string;
}) {
  const style = TIER_STYLES[tier.level];
  return (
    <span
      title={`${tier.fullLabel} — ${tier.reason}`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border font-semibold',
        compact ? 'px-1.5 py-0.5 text-[9.5px] leading-none' : 'px-2.5 py-0.5 text-[11px]',
        style.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {compact ? `${tier.shortLabel} · ${tier.level === 4 ? 'Frontier' : tier.level === 3 ? 'Agent' : tier.level === 2 ? 'Pro' : tier.level === 1 ? 'Copilot' : 'Helper'}` : tier.fullLabel}
    </span>
  );
}

export function FrontierTierScale({ tier }: { tier: FrontierTierInfo }) {
  const style = TIER_STYLES[tier.level];
  return (
    <div className="surface-elevated space-y-2.5 rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Where It Stands Today · Frontier Tier Scale
          </h3>
          <p className="mt-0.5 text-xs text-secondary">{tier.reason}</p>
        </div>
        <FrontierTierBadge tier={tier} />
      </div>

      {/* 5-segment visual scale (Tier 0 -> Tier 4) */}
      <div className="grid grid-cols-5 gap-1.5 pt-1">
        {FRONTIER_TIERS.map((step) => {
          const filled = step.level <= tier.level;
          const isCurrent = step.level === tier.level;
          return (
            <div key={step.level} title={step.desc} className="space-y-1">
              <div
                className={cn(
                  'h-2 rounded-full transition-all',
                  filled ? style.barActive : 'bg-slate-500/15',
                  isCurrent && 'ring-2 ring-offset-1 ring-offset-[color:var(--bg-elevated)] ring-sky-500/40'
                )}
              />
              <p
                className={cn(
                  'truncate text-center text-[9.5px] font-semibold',
                  isCurrent ? 'text-primary' : 'text-muted'
                )}
              >
                {step.shortLabel}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] text-muted">
        <span>T0 Everyday Helper</span>
        <span>T2 Pro</span>
        <span>T4 Frontier</span>
      </div>
    </div>
  );
}
