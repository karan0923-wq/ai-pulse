import { useEffect, useState } from 'react';
import {
  Database,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  type AppPreferences,
  type DefaultLandingPage,
} from '../lib/appPreferences';
import { clearByokKey, loadByokConfig } from '../lib/byokClient';
import { cn, formatSyncTimestampShort } from '../lib/format';
import type { LiveSyncPayload } from '../types/aiPulse';

export type AppSettingsSection =
  | 'general'
  | 'appearance'
  | 'sync'
  | 'api-keys'
  | 'data'
  | 'about';

interface AppSettingsModalProps {
  open: boolean;
  prefs: AppPreferences;
  syncState: LiveSyncPayload | null;
  syncing: boolean;
  modelCount: number;
  updateCount: number;
  onChangePrefs: (next: AppPreferences) => void;
  onSyncNow: () => void;
  onUpdateSyncConfig: (enabled: boolean, intervalMinutes: number) => void;
  onOpenFullApiSettings: () => void;
  onExportJson: () => void;
  onResetCache: () => void;
  onClearSearch: () => void;
  onOpenInstall: () => void;
  onReplayIntro: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onClose: () => void;
}

const SECTIONS: Array<{
  id: AppSettingsSection;
  label: string;
  icon: typeof Settings;
}> = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'sync', label: 'Live Sync', icon: RefreshCw },
  { id: 'api-keys', label: 'API Keys', icon: KeyRound },
  { id: 'data', label: 'Data & Privacy', icon: Database },
  { id: 'about', label: 'App & About', icon: Info },
];

const INTERVAL_OPTIONS = [
  { value: 1, label: 'Every 1 min' },
  { value: 5, label: 'Every 5 min' },
  { value: 15, label: 'Every 15 min' },
  { value: 30, label: 'Every 30 min' },
  { value: 60, label: 'Every 1 hr' },
  { value: 360, label: 'Every 6 hr' },
];

export function AppSettingsModal({
  open,
  prefs,
  syncState,
  syncing,
  modelCount,
  updateCount,
  onChangePrefs,
  onSyncNow,
  onUpdateSyncConfig,
  onOpenFullApiSettings,
  onExportJson,
  onResetCache,
  onClearSearch,
  onOpenInstall,
  onReplayIntro,
  onOpenPrivacy,
  onOpenTerms,
  onClose,
}: AppSettingsModalProps) {
  const [section, setSection] = useState<AppSettingsSection>('general');
  const [revealKey, setRevealKey] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [keyPreview, setKeyPreview] = useState('');
  const [providerName, setProviderName] = useState('Gemini');
  const [swStatus, setSwStatus] = useState('Checking…');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const cfg = loadByokConfig();
    const ok = Boolean(cfg.apiKey.trim());
    setHasKey(ok);
    setKeyPreview(cfg.apiKey.trim());
    setProviderName(
      cfg.provider === 'gemini'
        ? 'Google Gemini'
        : cfg.provider === 'groq'
        ? 'Groq'
        : 'OpenAI-Compatible'
    );
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => setSwStatus(reg?.active ? 'Active & Ready (Offline Cache)' : 'Registered'))
        .catch(() => setSwStatus('Unavailable'));
    } else {
      setSwStatus('Not supported in this browser');
    }
  }, [open, section]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const flashNote = (msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => setStatusNote(null), 2800);
  };

  const maskedKey = keyPreview
    ? `${keyPreview.slice(0, 6)}••••••••${keyPreview.slice(-4)}`
    : 'Not configured';

  const lastSynced = formatSyncTimestampShort(syncState?.lastSyncAt) ?? 'Not synced yet';

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="glass-modal animate-fade-up flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl sm:h-[82vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/12 text-indigo-500 dark:text-indigo-300">
              <Settings className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-primary">Settings</h2>
              <p className="text-[11px] text-muted">
                Saved instantly in your browser · Syncs across refreshes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="glass-3d-pill rounded-xl p-2 text-secondary hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two-column Body */}
        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          {/* Sidebar Tabs (horizontal scrollable on mobile) */}
          <nav
            aria-label="Settings sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-subtle bg-[color:var(--bg-elevated)]/40 p-2.5 no-scrollbar md:w-56 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-3"
          >
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition md:w-full',
                    active
                      ? 'glass-3d-nav-item-active text-indigo-700 dark:text-indigo-200'
                      : 'glass-3d-nav-item text-secondary hover:text-primary'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Main Content Area */}
          <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs sm:p-6">
            {statusNote && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-medium text-emerald-700 dark:text-emerald-300">
                {statusNote}
              </div>
            )}

            {section === 'general' && (
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-primary">General Preferences</h3>

                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Default Landing Page</p>
                    <p className="text-[11px] text-muted">Choose which tab opens first when you load AI Pulse.</p>
                  </div>
                  <select
                    value={prefs.defaultPage}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, defaultPage: e.target.value as DefaultLandingPage })
                    }
                    className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-xs text-primary outline-none"
                  >
                    <option value="overview">Home Overview</option>
                    <option value="rankings">Rankings &amp; Benchmarks</option>
                    <option value="updates">Updates &amp; Changelog</option>
                    <option value="prompt-studio">Prompt Studio</option>
                    <option value="free-tools">Free &amp; Paid AI</option>
                    <option value="safety">Safety Radar</option>
                  </select>
                </div>

                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Language / Region Display</p>
                    <p className="text-[11px] text-muted">Adjust regional formatting &amp; currency detection.</p>
                  </div>
                  <select
                    value={prefs.regionDisplay}
                    onChange={(e) =>
                      onChangePrefs({
                        ...prefs,
                        regionDisplay: e.target.value as AppPreferences['regionDisplay'],
                      })
                    }
                    className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-xs text-primary outline-none"
                  >
                    <option value="auto">Auto-detect (Browser)</option>
                    <option value="india">India (en-IN / ₹)</option>
                    <option value="global">Global (en-US / $)</option>
                  </select>
                </div>

                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Card Density</p>
                    <p className="text-[11px] text-muted">Switch between spacious and compact dashboard cards.</p>
                  </div>
                  <div className="inline-flex gap-1 rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-1">
                    {(['comfortable', 'compact'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onChangePrefs({ ...prefs, cardDensity: d })}
                        className={cn(
                          'rounded-lg px-3 py-1.5 text-[11px] font-semibold capitalize transition',
                          prefs.cardDensity === d
                            ? 'bg-indigo-600 text-white'
                            : 'text-secondary hover:text-primary'
                        )}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="surface-elevated flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Reduce Motion &amp; Animations</p>
                    <p className="text-[11px] text-muted">Minimize transitions and hover lift effects.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.reduceMotion}
                    onChange={(e) => onChangePrefs({ ...prefs, reduceMotion: e.target.checked })}
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>
            )}

            {section === 'appearance' && (
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-primary">Appearance &amp; Glass</h3>

                <div className="surface-elevated space-y-2.5 rounded-2xl p-4">
                  <p className="font-semibold text-primary">Theme Mode</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'dark', label: 'Obsidian Dark', icon: Moon },
                        { id: 'light', label: 'Porcelain Light', icon: Sun },
                        { id: 'system', label: 'System', icon: Monitor },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = prefs.themeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangePrefs({ ...prefs, themeMode: opt.id })}
                          className={cn(
                            'flex flex-col items-center gap-1.5 rounded-xl border p-3 text-[11px] font-semibold transition',
                            active
                              ? 'border-indigo-500/60 bg-indigo-500/15 text-primary'
                              : 'border-subtle bg-[color:var(--bg-surface)] text-secondary hover:text-primary'
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="surface-elevated space-y-2.5 rounded-2xl p-4">
                  <p className="font-semibold text-primary">Accent Color</p>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_SWATCHES.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => onChangePrefs({ ...prefs, accentColor: sw.id })}
                        className={cn(
                          'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition',
                          prefs.accentColor === sw.id
                            ? 'border-strong bg-[color:var(--bg-hover)] text-primary'
                            : 'border-subtle bg-[color:var(--bg-surface)] text-secondary'
                        )}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: sw.hex }}
                        />
                        {sw.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="surface-elevated space-y-2 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-primary">Glass Blur Intensity</p>
                    <span className="font-mono text-[11px] text-secondary">{prefs.glassBlurPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={32}
                    step={2}
                    value={prefs.glassBlurPx}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, glassBlurPx: Number(e.target.value) })
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>

                <label className="surface-elevated flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">3D Space Intro on Startup</p>
                    <p className="text-[11px] text-muted">Play the 3D warp tunnel → Earth animation when opening AI Pulse.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.showIntroOnStartup}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, showIntroOnStartup: e.target.checked })
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>
            )}

            {section === 'sync' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-primary">Live Sync &amp; Data Sources</h3>
                    <p className="text-[11px] text-muted">
                      Last synced: {lastSynced} · {modelCount} models · {updateCount} updates
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={onSyncNow}
                    className="neon-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold text-white disabled:opacity-60"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
                    {syncing ? 'Syncing…' : 'Sync All Feeds Now'}
                  </button>
                </div>

                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Automatic Background Sync</p>
                    <p className="text-[11px] text-muted">Refreshes OpenRouter + official RSS/Atom feeds automatically.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={syncState?.enabled !== false}
                    onChange={(e) =>
                      onUpdateSyncConfig(e.target.checked, syncState?.intervalMinutes ?? 15)
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                </div>

                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Refresh Interval</p>
                    <p className="text-[11px] text-muted">Choose how often live data refreshes in the background.</p>
                  </div>
                  <select
                    value={syncState?.intervalMinutes ?? 15}
                    onChange={(e) =>
                      onUpdateSyncConfig(syncState?.enabled !== false, Number(e.target.value))
                    }
                    className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-xs text-primary outline-none"
                  >
                    {INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                    Connected Feeds ({syncState?.sourceStatuses?.length ?? 0})
                  </p>
                  <div className="space-y-1.5">
                    {(syncState?.sourceStatuses ?? []).map((src) => (
                      <div
                        key={src.id}
                        className="surface-elevated flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-primary">{src.name}</p>
                          <p className="truncate text-[10px] text-muted">
                            {src.lastStatus === 'ok'
                              ? `${src.sampleItemsDetected} items detected`
                              : src.error || 'Pending sync'}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase',
                            src.lastStatus === 'ok'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : src.lastStatus === 'error'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              : 'bg-slate-500/15 text-secondary'
                          )}
                        >
                          {src.lastStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {section === 'api-keys' && (
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-primary">API Keys &amp; Integrations</h3>
                <p className="text-[11px] leading-relaxed text-secondary">
                  All API keys are stored strictly inside your browser&apos;s localStorage and never
                  sent to AI Pulse servers.
                </p>

                <div className="surface-elevated space-y-3 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-primary">{providerName} (BYOK)</p>
                      <p className="font-mono text-[11px] text-muted">
                        {revealKey && hasKey ? keyPreview : maskedKey}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase',
                        hasKey
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      )}
                    >
                      {hasKey ? 'Connected' : 'Not Set'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFullApiSettings();
                      }}
                      className="neon-pill-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Configure Keys &amp; Models
                    </button>
                    {hasKey && (
                      <>
                        <button
                          type="button"
                          onClick={() => setRevealKey((v) => !v)}
                          className="glass-3d-pill rounded-xl px-3 py-2 text-[11px] font-semibold text-secondary hover:text-primary"
                        >
                          {revealKey ? 'Hide Key' : 'Show Key'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearByokKey();
                            setHasKey(false);
                            setKeyPreview('');
                            flashNote('Saved API key removed from browser.');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 px-3 py-2 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Clear Key
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {section === 'data' && (
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-primary">Data &amp; Privacy</h3>

                <label className="surface-elevated flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-primary">Persist Local Offline Cache</p>
                    <p className="text-[11px] text-muted">Keep synced models and updates cached for instant offline loads.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.localCacheEnabled}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, localCacheEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                </label>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      onExportJson();
                      flashNote('Exported tracked models & settings as JSON.');
                    }}
                    className="glass-3d-pill flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold text-primary"
                  >
                    <Download className="h-4 w-4 text-sky-500" />
                    Export Models &amp; Settings (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearSearch();
                      flashNote('Search query cleared.');
                    }}
                    className="glass-3d-pill flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold text-primary"
                  >
                    <X className="h-4 w-4 text-indigo-400" />
                    Clear Search History
                  </button>
                </div>

                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-4">
                  <p className="font-semibold text-rose-600 dark:text-rose-300">
                    Reset Cached Offline Data
                  </p>
                  <p className="mt-1 text-[11px] text-secondary">
                    Clears cached sync snapshots and reloads fresh data from the built-in catalog &amp; live feeds.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onResetCache();
                      flashNote('Cached offline data cleared.');
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Reset Cache
                  </button>
                </div>
              </div>
            )}

            {section === 'about' && (
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-primary">App &amp; About</h3>

                <div className="surface-elevated space-y-2 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">App Version</span>
                    <span className="font-mono font-bold text-primary">AI Pulse v2.4</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Service Worker</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-300">
                      {swStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Live Catalog</span>
                    <span className="font-mono text-primary">
                      {modelCount} models · {updateCount} updates
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenInstall();
                    }}
                    className="glass-3d-pill flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold text-primary"
                  >
                    <Download className="h-4 w-4 text-emerald-500" />
                    Get App (Install PWA)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReplayIntro();
                    }}
                    className="glass-3d-pill flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold text-primary"
                  >
                    <Sparkles className="h-4 w-4 text-indigo-400" />
                    Replay Welcome Screen
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPrivacy();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTerms();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Terms of Service
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
