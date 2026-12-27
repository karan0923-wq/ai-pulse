import { CalendarClock, Cpu, Gauge, Trophy } from 'lucide-react';
import {
  formatLatency,
  formatPrice,
  formatReleaseDateTime,
  formatSyncTimestampShort,
  getReleaseSortKey,
  getTodayUtcIso,
  isValidVerifiedReleaseDate,
} from '../lib/format';
import type { AIModel, ChangelogUpdate } from '../types/aiPulse';
import { ProviderLogo } from './ProviderLogo';
import { ToolLogo } from './ToolLogo';

interface KpiStripProps {
  models: AIModel[];
  updates: ChangelogUpdate[];
  lastSyncedAt?: string | null;
  onInspectModel: (model: AIModel) => void;
  onJumpToUpdates: () => void;
  onJumpToRankings: () => void;
}

export function KpiStrip({
  models,
  lastSyncedAt,
  onInspectModel,
  onJumpToUpdates,
  onJumpToRankings,
}: KpiStripProps) {
  const openCount = models.filter((m) => m.licenseType === 'Open').length;
  const propCount = models.length - openCount;
  const providerCount = new Set(models.map((m) => m.providerId)).size;

  // Compute LATEST RELEASE DATE strictly from tracked models with a verified, non-null, non-future releaseDate.
  // Never mix RSS/runtime changelog items (like Ollama updates) or crawl timestamps into this metric.
  const todayUtc = getTodayUtcIso();
  const latestModel = models
    .filter((m) => m.releaseDateVerified !== false && isValidVerifiedReleaseDate(m.releaseDate, todayUtc))
    .sort(
      (a, b) =>
        getReleaseSortKey(b.releaseDate, b.releaseTimestamp) -
        getReleaseSortKey(a.releaseDate, a.releaseTimestamp)
    )[0];
  const latestDate = latestModel?.releaseDate ?? null;
  const latestTimestamp = latestModel?.releaseTimestamp ?? null;
  const latestLabel = latestModel
    ? `${latestModel.provider} · ${latestModel.name}`
    : 'No verified release date';
  const syncedLabel = formatSyncTimestampShort(lastSyncedAt);

  // #1 Overall chat/reasoning model by AA Intelligence Index v5.1 (fallback Arena Elo)
  const topModel = [...models].sort(
    (a, b) =>
      (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1) ||
      (b.arenaElo ?? -1) - (a.arenaElo ?? -1)
  )[0];

  // Fastest low-latency option (lowest TTFT)
  const fastestModel = [...models].sort((a, b) => a.ttftSeconds - b.ttftSeconds)[0];

  return (
    <section
      aria-label="Key performance indicators"
      className="relative z-[1] grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* 1. Total Tracked Models */}
      <button
        type="button"
        onClick={onJumpToRankings}
        className="surface-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:border-sky-500/40"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Total Tracked Models
            </p>
            <p className="font-display mt-2 text-3xl font-bold tracking-tight text-primary tabular-nums">
              {models.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 ring-1 ring-inset ring-sky-500/20 transition group-hover:scale-105 dark:text-sky-400">
            <Cpu className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md bg-amber-500/12 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
            {propCount} Proprietary
          </span>
          <span className="rounded-md bg-indigo-500/12 px-2 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
            {openCount} Open-Weights
          </span>
          <span className="text-muted">across {providerCount} labs</span>
        </div>
      </button>

      {/* 2. Latest Release Date (Strictly verified, non-null, non-future model launch dates) */}
      <button
        type="button"
        onClick={() => (latestModel ? onInspectModel(latestModel) : onJumpToUpdates())}
        className="surface-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:border-emerald-500/40"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Latest Release Date
            </p>
            <p className="font-display mt-2 text-xl font-bold leading-tight tracking-tight text-primary tabular-nums sm:text-[1.45rem]">
              {formatReleaseDateTime(latestDate, latestTimestamp)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 transition group-hover:scale-105 dark:text-emerald-400">
            <CalendarClock className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-4 space-y-1">
          <p className="flex items-center gap-1.5 truncate text-xs text-secondary" title={latestLabel}>
            {latestModel && <ProviderLogo providerId={latestModel.providerId} size="xs" />}
            <span className="truncate">{latestLabel}</span>
          </p>
          {syncedLabel && (
            <p className="truncate font-mono text-[10px] text-muted">
              Last synced: {syncedLabel}
            </p>
          )}
        </div>
      </button>

      {/* 3. #1 Overall Chat / Reasoning (Single AA v5.1 model, zero truncation) */}
      <button
        type="button"
        onClick={() => topModel && onInspectModel(topModel)}
        className="surface-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:border-amber-500/40"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              #1 Overall Reasoning
            </p>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 ring-1 ring-inset ring-amber-500/20 transition group-hover:scale-105 dark:text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
          </div>
          <p
            title={topModel?.name}
            className="font-display mt-1 text-[1.15rem] font-bold leading-snug tracking-tight text-primary xl:text-[1.12rem]"
          >
            {topModel ? topModel.name : '—'}
          </p>
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-secondary">
          {topModel && (
            <ToolLogo
              name={topModel.name}
              provider={topModel.provider}
              providerId={topModel.providerId}
              domain={topModel.providerDomain}
              officialUrl={topModel.officialUrl}
              size="xs"
            />
          )}
          <span className="truncate">{topModel?.provider ?? '—'}</span>
          {topModel?.intelligenceIndex !== null && (
            <span className="shrink-0 font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              · AA v5.1: {topModel?.intelligenceIndex}
            </span>
          )}
        </p>
      </button>

      {/* 4. Fastest Low-Latency Option */}
      <button
        type="button"
        onClick={() => fastestModel && onInspectModel(fastestModel)}
        className="surface-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:border-cyan-500/40"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Fastest Low-Latency
            </p>
            <p className="font-display mt-2 flex items-center gap-2 text-[1.15rem] font-bold leading-snug tracking-tight text-primary xl:text-[1.12rem]">
              {fastestModel && (
                <ToolLogo
                  name={fastestModel.name}
                  provider={fastestModel.provider}
                  providerId={fastestModel.providerId}
                  domain={fastestModel.providerDomain}
                  officialUrl={fastestModel.officialUrl}
                  size="md"
                />
              )}
              <span className="truncate">{fastestModel ? fastestModel.name : '—'}</span>
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 ring-1 ring-inset ring-cyan-500/20 transition group-hover:scale-105 dark:text-cyan-400">
            <Gauge className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          {fastestModel && (
            <>
              <span className="rounded-md bg-cyan-500/12 px-2 py-0.5 font-mono font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                {formatLatency(fastestModel.ttftSeconds)} TTFT
              </span>
              <span className="font-mono text-secondary tabular-nums">
                ~{fastestModel.throughputTps} tok/s
              </span>
              <span className="text-muted">
                · {formatPrice(fastestModel.inputPricePer1M)}/1M in
              </span>
            </>
          )}
        </div>
      </button>
    </section>
  );
}
