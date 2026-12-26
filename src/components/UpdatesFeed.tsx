import { useMemo, useState } from 'react';
import { Bell, BellRing, Bookmark, ExternalLink, RotateCcw, Sparkles, Tag } from 'lucide-react';
import {
  cn,
  daysAgoFrom,
  formatReleaseDateTime,
  getReleaseSortKey,
  getTodayUtcIso,
} from '../lib/format';
import { matchesStrictAndQuery } from '../lib/globalSearch';
import type { ChangelogUpdate, UpdateCategory } from '../types/aiPulse';
import { ProviderLogo } from './ProviderLogo';

interface UpdatesFeedProps {
  updates: ChangelogUpdate[];
  globalQuery: string;
  bookmarkedIds: Set<string>;
  onToggleBookmark: (id: string) => void;
  importedUpdateIds: Set<string>;
  alertsEnabled?: boolean;
  onToggleAlerts?: () => void;
  limit?: number;
  onViewAll?: () => void;
}

const ALL_CATEGORIES: UpdateCategory[] = [
  'Reasoning',
  'Coding',
  'Search',
  'Multimodal',
  'Agents',
  'Pricing',
];

const CATEGORY_COLORS: Record<UpdateCategory, string> = {
  Reasoning: 'bg-pink-500/12 text-pink-700 dark:text-pink-300 border-pink-500/25',
  Coding: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Search: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
  Multimodal: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  Agents: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  Pricing: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
};

export function UpdatesFeed({
  updates,
  globalQuery,
  bookmarkedIds,
  onToggleBookmark,
  importedUpdateIds,
  alertsEnabled = false,
  onToggleAlerts,
  limit,
  onViewAll,
}: UpdatesFeedProps) {
  const referenceDate = getTodayUtcIso();
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | UpdateCategory>('ALL');
  const [dateRange, setDateRange] = useState<'all' | '7d' | '30d' | '90d' | 'custom'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);

  const providers = useMemo(
    () => Array.from(new Set(updates.map((u) => u.provider))).sort(),
    [updates]
  );

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return [...updates]
      .filter((u) => {
        if (savedOnly && !bookmarkedIds.has(u.id)) return false;
        if (providerFilter !== 'ALL' && u.provider !== providerFilter) return false;
        if (categoryFilter !== 'ALL' && !u.categories.includes(categoryFilter)) return false;

        if (dateRange === '7d' && daysAgoFrom(referenceDate, u.date) > 7) return false;
        if (dateRange === '30d' && daysAgoFrom(referenceDate, u.date) > 30) return false;
        if (dateRange === '90d' && daysAgoFrom(referenceDate, u.date) > 90) return false;
        if (dateRange === 'custom') {
          if (fromDate && u.date < fromDate) return false;
          if (toDate && u.date > toDate) return false;
        }

        if (q) {
          const hay = [
            u.title,
            u.provider,
            u.summary,
            u.metricBadge ?? '',
            u.sourceTag,
            ...u.categories,
            ...u.affectedModels,
          ].join(' ');
          if (!matchesStrictAndQuery(hay, q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          getReleaseSortKey(b.date, b.releaseTimestamp) -
          getReleaseSortKey(a.date, a.releaseTimestamp)
      );
  }, [
    updates,
    globalQuery,
    savedOnly,
    bookmarkedIds,
    providerFilter,
    categoryFilter,
    dateRange,
    fromDate,
    toDate,
  ]);

  const displayed = limit ? filtered.slice(0, limit) : filtered;
  const hasFilters =
    providerFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    dateRange !== 'all' ||
    savedOnly;

  const resetFilters = () => {
    setProviderFilter('ALL');
    setCategoryFilter('ALL');
    setDateRange('all');
    setFromDate('');
    setToDate('');
    setSavedOnly(false);
  };

  return (
    <section className="surface-card overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="space-y-3 border-b border-subtle p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Updates &amp; Changelog Feed
            </h2>
            <p className="text-xs text-muted">
              Latest model launches, feature drops &amp; pricing changes ({filtered.length} matching).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onToggleAlerts && (
              <button
                type="button"
                onClick={onToggleAlerts}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition',
                  alertsEnabled
                    ? 'border-[#00E5A0]/45 bg-[#00E5A0]/15 text-emerald-700 dark:text-[#00E5A0]'
                    : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-[#7C5CFC]/45 hover:text-primary'
                )}
              >
                {alertsEnabled ? (
                  <BellRing className="h-3.5 w-3.5" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
                {alertsEnabled ? 'Alerts On' : 'Enable Update Alerts'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                savedOnly
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
              )}
            >
              <Bookmark className={cn('h-3.5 w-3.5', savedOnly && 'fill-current')} />
              Saved ({bookmarkedIds.size})
            </button>
            {onViewAll && (
              <button
                type="button"
                onClick={onViewAll}
                className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Full feed →
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={cn(
              'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
              categoryFilter === 'ALL'
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
            )}
          >
            All Categories
          </button>
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(categoryFilter === cat ? 'ALL' : cat)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                categoryFilter === cat
                  ? CATEGORY_COLORS[cat]
                  : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Provider + Date Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter updates by provider"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary focus:border-sky-500/60 focus:outline-none"
          >
            <option value="ALL">All Providers</option>
            {providers.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter updates by date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary focus:border-sky-500/60 focus:outline-none"
          >
            <option value="all">All dates</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="custom">Custom range</option>
          </select>

          {dateRange === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="Start date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2 py-1 text-primary"
              />
              <span className="text-muted">to</span>
              <input
                type="date"
                aria-label="End date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2 py-1 text-primary"
              />
            </div>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Feed Items */}
      <div className="divide-y divide-[color:var(--border-subtle)]">
        {displayed.map((upd) => {
          const isSaved = bookmarkedIds.has(upd.id);
          const isImported = importedUpdateIds.has(upd.id);

          return (
            <article
              key={upd.id}
              className="p-4 transition hover:bg-[color:var(--bg-hover)]/60 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  {/* Meta row */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                      <ProviderLogo providerId={upd.providerId} size="sm" />
                      {upd.provider}
                    </span>
                    <span className="font-mono text-muted tabular-nums">
                      {formatReleaseDateTime(upd.date, upd.releaseTimestamp)}
                    </span>
                    {upd.impact === 'Major' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        Major
                      </span>
                    )}
                    {upd.impact === 'Price Drop' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Tag className="h-2.5 w-2.5" />
                        Pricing
                      </span>
                    )}
                    {upd.metricBadge && (
                      <span className="rounded-md bg-[color:var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] font-medium text-secondary">
                        {upd.metricBadge}
                      </span>
                    )}
                    {isImported ? (
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-300">
                        Imported
                      </span>
                    ) : upd.liveSynced ? (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                        Live
                      </span>
                    ) : null}
                  </div>

                  {/* Title & Summary */}
                  <h3 className="font-display text-[15px] font-bold leading-snug text-primary">
                    {upd.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-secondary">{upd.summary}</p>

                  {/* Footer Tags & Link */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {upd.categories.map((cat) => (
                        <span
                          key={cat}
                          className={cn(
                            'rounded-md border px-2 py-0.5 text-[10px] font-semibold',
                            CATEGORY_COLORS[cat]
                          )}
                        >
                          {cat}
                        </span>
                      ))}
                      {upd.affectedModels.map((modelName) => (
                        <span
                          key={modelName}
                          className="rounded-md border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] text-secondary"
                        >
                          {modelName}
                        </span>
                      ))}
                    </div>

                    <a
                      href={upd.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-600 transition hover:text-sky-500 hover:underline dark:text-sky-400"
                    >
                      Official notes
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Bookmark */}
                <button
                  type="button"
                  onClick={() => onToggleBookmark(upd.id)}
                  title={isSaved ? 'Remove bookmark' : 'Save update'}
                  className={cn(
                    'shrink-0 rounded-lg border p-2 transition',
                    isSaved
                      ? 'border-amber-500/40 bg-amber-500/12 text-amber-500'
                      : 'border-subtle text-muted hover:border-strong hover:text-primary'
                  )}
                >
                  <Bookmark className={cn('h-4 w-4', isSaved && 'fill-current')} />
                </button>
              </div>
            </article>
          );
        })}

        {displayed.length === 0 && (
          <div className="py-12 text-center text-sm text-muted">
            No changelog updates match these filters.{' '}
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-sky-600 underline dark:text-sky-400"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {limit && filtered.length > limit && onViewAll && (
        <div className="border-t border-subtle bg-[color:var(--bg-elevated)]/40 p-3 text-center">
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
          >
            Show all {filtered.length} updates in full changelog →
          </button>
        </div>
      )}
    </section>
  );
}
