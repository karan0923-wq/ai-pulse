import { useMemo, useState } from 'react';
import {
  ExternalLink,
  Lightbulb,
  Radar,
  Radio,
  Sparkles,
} from 'lucide-react';
import {
  BREAKTHROUGH_CATEGORIES,
  buildCombinedBreakthroughs,
  IMPACT_STAGES,
  type BreakthroughCategory,
  type ImpactStage,
} from '../data/breakthroughs';
import { cn, formatDateShort } from '../lib/format';
import { matchesStrictAndQuery } from '../lib/globalSearch';
import type { ChangelogUpdate } from '../types/aiPulse';

interface WorldNowRadarProps {
  updates: ChangelogUpdate[];
  globalQuery: string;
}

const IMPACT_BADGE_STYLES: Record<ImpactStage, string> = {
  'Mainstream Now':
    'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  'Early Adopters':
    'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  Breakthrough:
    'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300',
  'Coming Soon':
    'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
};

export function WorldNowRadar({ updates, globalQuery }: WorldNowRadarProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | BreakthroughCategory>('All');
  const [selectedImpact, setSelectedImpact] = useState<'All' | ImpactStage>('All');

  const allBreakthroughs = useMemo(() => buildCombinedBreakthroughs(updates), [updates]);
  const liveCount = useMemo(
    () => allBreakthroughs.filter((item) => item.isLive).length,
    [allBreakthroughs]
  );

  const filtered = useMemo(() => {
    return allBreakthroughs.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedImpact !== 'All' && item.impact !== selectedImpact) return false;
      const haystack = `${item.title} ${item.category} ${item.impact} ${item.summary} ${item.forNormalPeople} ${item.sourceLabel}`;
      return matchesStrictAndQuery(haystack, globalQuery);
    });
  }, [allBreakthroughs, selectedCategory, selectedImpact, globalQuery]);

  const countByStage = useMemo(() => {
    const counts: Record<ImpactStage, number> = {
      'Mainstream Now': 0,
      'Early Adopters': 0,
      Breakthrough: 0,
      'Coming Soon': 0,
    };
    for (const item of allBreakthroughs) {
      counts[item.impact] += 1;
    }
    return counts;
  }, [allBreakthroughs]);

  return (
    <section className="space-y-6">
      {/* Hero Banner */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
              <Radar className="h-3.5 w-3.5" />
              Future &amp; Breakthrough Radar
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              Where the World Is Now
            </h1>
            <p className="max-w-2xl text-sm text-secondary">
              A jargon-free reality check on how far AI and technology have actually moved today —
              auto-fed by your live RSS sync pipeline alongside curated milestones.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:shrink-0">
            {(['Mainstream Now', 'Early Adopters', 'Breakthrough', 'Coming Soon'] as ImpactStage[]).map(
              (stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() =>
                    setSelectedImpact((prev) => (prev === stage ? 'All' : stage))
                  }
                  className={cn(
                    'surface-elevated rounded-xl px-3 py-2 text-left transition hover:border-strong',
                    selectedImpact === stage && 'ring-2 ring-sky-500/45'
                  )}
                >
                  <p className="font-display text-lg font-extrabold text-primary tabular-nums">
                    {countByStage[stage]}
                  </p>
                  <p className="truncate text-[10px] font-medium text-muted">{stage}</p>
                </button>
              )
            )}
          </div>
        </div>

        {/* Live RSS Pipeline Indicator + Filters */}
        <div className="mt-5 space-y-3 border-t border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {BREAKTHROUGH_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition',
                      active
                        ? 'border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                    )}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <Radio className="h-3 w-3" />
              {liveCount > 0 ? `${liveCount} live RSS breakthroughs synced` : 'Auto-linked to Live RSS'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Stage:
            </span>
            {IMPACT_STAGES.map((stage) => {
              const active = selectedImpact === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setSelectedImpact(stage)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                    active
                      ? 'border-violet-500/45 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                  )}
                >
                  {stage}
                </button>
              );
            })}
            <span className="ml-auto text-xs text-muted">
              Showing <strong className="text-primary">{filtered.length}</strong> of{' '}
              {allBreakthroughs.length}
            </span>
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
          No breakthroughs match the active filters. Try selecting <strong>All</strong> categories
          or clearing your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="surface-card flex h-full flex-col justify-between gap-4 rounded-2xl p-5 transition hover:border-sky-500/40"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold',
                      IMPACT_BADGE_STYLES[item.impact]
                    )}
                  >
                    <Sparkles className="h-3 w-3" />
                    {item.impact}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.isLive && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Live RSS
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-muted">
                      {formatDateShort(item.date)}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    {item.category}
                  </p>
                  <h2 className="font-display mt-1 text-base font-bold leading-snug text-primary">
                    {item.title}
                  </h2>
                </div>

                <p className="text-xs leading-relaxed text-secondary">{item.summary}</p>

                {/* Plain-English Takeaway */}
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
                  <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5" />
                    What This Means for Normal People
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-primary">
                    {item.forNormalPeople}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-subtle pt-3 text-[11px]">
                <span className="truncate font-medium text-muted">{item.sourceLabel}</span>
                <a
                  href={item.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  Read Source
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
