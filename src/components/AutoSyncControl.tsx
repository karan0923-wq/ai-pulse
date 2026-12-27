import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '../lib/format';
import type { LiveSyncPayload } from '../types/aiPulse';

interface AutoSyncControlProps {
  syncState: LiveSyncPayload | null;
  syncing: boolean;
  onSyncNow: () => void;
  onUpdateConfig: (enabled: boolean, intervalMinutes: number) => void;
}

const INTERVAL_OPTIONS = [
  { value: 1, label: '1 min' },
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hr' },
  { value: 360, label: '6 hr' },
];

function formatRelative(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'just now';
  if (diffSec < 3600) return `${Math.round(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatCountdown(iso: string | null): string {
  if (!iso) return 'Off';
  const diffSec = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  if (diffSec < 3600) return `${Math.ceil(diffSec / 60)}m`;
  return `${(diffSec / 3600).toFixed(1)}h`;
}

export function AutoSyncControl({
  syncState,
  syncing,
  onSyncNow,
  onUpdateConfig,
}: AutoSyncControlProps) {
  const [open, setOpen] = useState(false);
  const [, setTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Refresh countdown/relative time every 15s while mounted
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 15000);
    return () => clearInterval(id);
  }, []);

  // Close popover on outside click / Esc
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isOffline = syncState?.serverMode === 'offline';
  const isEnabled = Boolean(syncState?.enabled);
  const isBusy = syncing || Boolean(syncState?.syncing);
  const hasPartial = Boolean(
    !isOffline &&
      syncState?.summary &&
      syncState.summary.sourcesOk > 0 &&
      syncState.summary.sourcesFailed > 0
  );

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      {/* Status + Popover Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Configure automatic live updates"
        className={cn(
          'inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition',
          isOffline
            ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : isBusy
            ? 'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300'
            : hasPartial
            ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : isEnabled
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        )}
      >
        <span className="relative flex h-2 w-2 shrink-0">
          {!isOffline && isEnabled && !isBusy && !hasPartial && (
            <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          )}
          <span
            className={cn(
              'relative inline-flex h-2 w-2 rounded-full',
              isOffline
                ? 'bg-amber-500'
                : isBusy
                ? 'animate-pulse bg-sky-400'
                : hasPartial
                ? 'bg-amber-500'
                : isEnabled
                ? 'bg-emerald-500'
                : 'bg-amber-500'
            )}
          />
        </span>
        <span className="hidden sm:inline">
          {isOffline
            ? 'Offline'
            : isBusy
            ? 'Syncing…'
            : hasPartial && syncState?.summary
            ? `${syncState.summary.sourcesOk}/${syncState.summary.sourcesOk + syncState.summary.sourcesFailed} · ${syncState.nextSyncAt ? formatCountdown(syncState.nextSyncAt) : 'Paused'}`
            : isEnabled
            ? `Auto · ${syncState?.nextSyncAt ? formatCountdown(syncState.nextSyncAt) : `${syncState?.intervalMinutes ?? 15}m`}`
            : 'Paused'}
        </span>
        <ChevronDown className="h-3.5 w-3.5 opacity-70" />
      </button>

      {/* One-Click Sync Now (hidden on <640px; available inside Mobile Drawer & popover) */}
      <button
        type="button"
        onClick={onSyncNow}
        disabled={isBusy}
        title="Sync live AI feeds right now"
        className="hidden h-9 w-9 items-center justify-center rounded-xl border border-subtle bg-[color:var(--bg-surface)] text-secondary transition hover:border-sky-500/50 hover:text-sky-600 disabled:opacity-50 dark:hover:text-sky-400 sm:inline-flex"
      >
        <RefreshCw className={cn('h-4 w-4', isBusy && 'animate-spin text-sky-500')} />
      </button>

      {/* Popover: Fixed centered panel on mobile (<640px), anchored right on sm+ */}
      {open && (
        <div className="animate-fade-up fixed left-3 right-3 top-16 z-[120] max-h-[calc(100vh-5.5rem)] max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border border-slate-900/12 bg-[rgba(255,255,255,0.94)] shadow-[0_24px_60px_rgba(15,23,42,0.20),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-[28px] backdrop-saturate-[160%] dark:border-white/[0.14] dark:bg-[rgba(10,14,24,0.92)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.14)] sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:max-h-[75vh] sm:w-96 sm:max-w-none">
          <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
            <div className="flex items-center gap-2">
              {isOffline ? (
                <WifiOff className="h-4 w-4 text-amber-500" />
              ) : (
                <Wifi className="h-4 w-4 text-emerald-500" />
              )}
              <div>
                <h3 className="font-display text-sm font-bold text-primary">
                  Automatic Live Updates
                </h3>
                <p className="text-[11px] text-muted">
                  Direct client-side · OpenRouter + 8 RSS/Atom feeds
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onUpdateConfig(!isEnabled, syncState?.intervalMinutes ?? 15)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                isEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              )}
            >
              {isEnabled ? (
                <>
                  <Pause className="h-3 w-3" /> ON
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> OFF
                </>
              )}
            </button>
          </div>

          <div className="space-y-3 p-4 text-xs">
            {/* Non-intrusive offline / partial sync status note */}
            {syncState?.lastError && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="leading-snug">{syncState.lastError}</span>
              </div>
            )}

            {/* Interval Selector */}
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <Clock className="h-3 w-3" />
                Auto-Refresh Interval
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {INTERVAL_OPTIONS.map((opt) => {
                  const active = syncState?.intervalMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateConfig(true, opt.value)}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 font-mono text-[11px] font-semibold transition',
                        active
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timestamps & Summary */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/70 p-2.5 text-[11px]">
              <div>
                <span className="text-muted">Last synced</span>
                <p className="font-mono font-semibold text-primary">
                  {formatRelative(syncState?.lastSyncAt ?? null)}
                </p>
              </div>
              <div>
                <span className="text-muted">Next scheduled</span>
                <p className="font-mono font-semibold text-primary">
                  {isOffline
                    ? 'When online'
                    : isEnabled
                    ? `in ${formatCountdown(syncState?.nextSyncAt ?? null)}`
                    : 'Paused'}
                </p>
              </div>
              {syncState?.summary && (
                <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-subtle pt-2 text-[10px] text-secondary">
                  <span
                    className={cn(
                      'font-semibold',
                      syncState.summary.sourcesFailed > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {syncState.summary.sourcesOk}/
                    {syncState.summary.sourcesOk + syncState.summary.sourcesFailed} feeds OK
                  </span>
                  <span>{syncState.summary.patchedSeedModels} prices synced</span>
                  <span>+{syncState.summary.discoveredNewModels} live models</span>
                  <span>+{syncState.summary.liveUpdatesCount} updates</span>
                </div>
              )}
            </div>

            {/* Feed Status List */}
            {syncState?.sourceStatuses && syncState.sourceStatuses.length > 0 && (
              <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                {syncState.sourceStatuses.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-[color:var(--bg-elevated)]/40 px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {s.lastStatus === 'ok' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : s.lastStatus === 'error' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
                      )}
                      <span className="truncate font-medium text-primary">{s.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted tabular-nums">
                      {s.lastStatus === 'ok'
                        ? `${s.sampleItemsDetected} · ${s.durationMs ?? 0}ms`
                        : s.lastStatus === 'error'
                        ? 'Cached'
                        : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Sync Now button */}
            <button
              type="button"
              disabled={isBusy}
              onClick={onSyncNow}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-400 disabled:opacity-60"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isBusy && 'animate-spin')} />
              {isBusy ? 'Syncing live feeds…' : 'Sync All Feeds Now'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
