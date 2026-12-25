import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadTextFile,
  modelsToCsv,
  parseModelsImport,
  parseUpdatesImport,
  SAMPLE_MODEL_CSV,
  SAMPLE_MODEL_JSON,
  SAMPLE_UPDATE_CSV,
  SAMPLE_UPDATE_JSON,
  updatesToCsv,
} from '../lib/csvJsonParser';
import { cn } from '../lib/format';
import { CLIENT_LIVE_SOURCES } from '../lib/liveSync';
import { getSupabaseStatusLabel } from '../lib/supabase';
import type {
  AIModel,
  ChangelogUpdate,
  FreeTool,
  LiveSyncPayload,
  ParsedImportResult,
} from '../types/aiPulse';

const SOURCES = CLIENT_LIVE_SOURCES;

interface AdminImportDrawerProps {
  open: boolean;
  initialSection?: 'import' | 'export' | 'pipeline';
  onClose: () => void;
  models: AIModel[];
  updates: ChangelogUpdate[];
  freeTools: FreeTool[];
  onImportModels: (models: AIModel[]) => void;
  onImportUpdates: (updates: ChangelogUpdate[]) => void;
  onResetDefaults: () => void;
  importedCount: number;
  syncState: LiveSyncPayload | null;
  syncing: boolean;
  onSyncNow: () => void;
}

export function AdminImportDrawer({
  open,
  initialSection = 'import',
  onClose,
  models,
  updates,
  freeTools,
  onImportModels,
  onImportUpdates,
  onResetDefaults,
  importedCount,
  syncState,
  syncing,
  onSyncNow,
}: AdminImportDrawerProps) {
  const [section, setSection] = useState<'import' | 'export' | 'pipeline'>(initialSection);
  const [target, setTarget] = useState<'models' | 'updates'>('models');
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [rawInput, setRawInput] = useState('');
  const [modelPreview, setModelPreview] = useState<ParsedImportResult<AIModel> | null>(null);
  const [updatePreview, setUpdatePreview] = useState<ParsedImportResult<ChangelogUpdate> | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection, open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const clearPreview = () => {
    setModelPreview(null);
    setUpdatePreview(null);
  };

  const loadSample = () => {
    clearPreview();
    if (target === 'models') {
      setRawInput(format === 'json' ? SAMPLE_MODEL_JSON : SAMPLE_MODEL_CSV);
    } else {
      setRawInput(format === 'json' ? SAMPLE_UPDATE_JSON : SAMPLE_UPDATE_CSV);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const detectedFormat: 'json' | 'csv' = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
    setFormat(detectedFormat);
    setRawInput(text);
    clearPreview();
  };

  const handleValidate = () => {
    if (target === 'models') {
      const result = parseModelsImport(rawInput, format, new Set(models.map((m) => m.id)));
      setModelPreview(result);
      setUpdatePreview(null);
    } else {
      const result = parseUpdatesImport(rawInput, format, new Set(updates.map((u) => u.id)));
      setUpdatePreview(result);
      setModelPreview(null);
    }
  };

  const handleApplyImport = () => {
    if (target === 'models' && modelPreview && modelPreview.items.length > 0) {
      onImportModels(modelPreview.items);
      notify(
        `Imported ${modelPreview.items.length} model(s) (${modelPreview.newCount} new, ${modelPreview.updateCount} updated).`
      );
      setRawInput('');
      clearPreview();
    } else if (target === 'updates' && updatePreview && updatePreview.items.length > 0) {
      onImportUpdates(updatePreview.items);
      notify(
        `Imported ${updatePreview.items.length} update(s) (${updatePreview.newCount} new, ${updatePreview.updateCount} updated).`
      );
      setRawInput('');
      clearPreview();
    }
  };

  const activePreview = target === 'models' ? modelPreview : updatePreview;
  const errorCount = activePreview?.issues.filter((i) => i.severity === 'error').length ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="animate-drawer-in relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Admin &amp; Data Import Drawer
            </h2>
            <p className="text-xs text-muted">
              Storage: <span className="font-medium text-secondary">{getSupabaseStatusLabel()}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin drawer"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-nav */}
        <div className="flex gap-1 border-b border-subtle bg-[color:var(--bg-elevated)]/50 px-5 py-2 sm:px-6">
          {(
            [
              { id: 'import', label: 'Paste CSV / JSON', icon: Upload },
              { id: 'export', label: 'Export & Reset', icon: Download },
              { id: 'pipeline', label: 'Auto-Sync Pipeline', icon: RefreshCw },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  section === t.id
                    ? 'bg-[color:var(--bg-surface)] text-sky-600 shadow-sm ring-1 ring-inset ring-sky-500/25 dark:text-sky-300'
                    : 'text-secondary hover:text-primary'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Toast */}
        {toast && (
          <div className="mx-5 mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 sm:mx-6">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {section === 'import' && (
            <div className="space-y-4">
              {/* Target + Format controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
                  {(['models', 'updates'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTarget(t);
                        clearPreview();
                      }}
                      className={cn(
                        'rounded-lg px-3 py-1.5 font-semibold capitalize transition',
                        target === t
                          ? 'bg-[color:var(--bg-surface)] text-primary shadow-sm'
                          : 'text-muted hover:text-primary'
                      )}
                    >
                      {t === 'models' ? 'Models & Benchmarks' : 'Changelog Updates'}
                    </button>
                  ))}
                </div>

                <div className="flex rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
                  {(['json', 'csv'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        setFormat(f);
                        clearPreview();
                      }}
                      className={cn(
                        'rounded-lg px-3 py-1.5 font-mono font-semibold uppercase transition',
                        format === f
                          ? 'bg-[color:var(--bg-surface)] text-primary shadow-sm'
                          : 'text-muted hover:text-primary'
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Helper row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadSample}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 font-medium text-primary hover:border-sky-500/40"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-sky-500" />
                    Load Sample {format.toUpperCase()}
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 font-medium text-primary hover:border-sky-500/40">
                    <Upload className="h-3.5 w-3.5 text-emerald-500" />
                    Upload File
                    <input
                      type="file"
                      accept=".json,.csv,application/json,text/csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <span className="text-[11px] text-muted">
                  Multi-value CSV cells use pipe <code className="text-primary">|</code>
                </span>
              </div>

              {/* Paste Box */}
              <textarea
                value={rawInput}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  clearPreview();
                }}
                rows={10}
                spellCheck={false}
                placeholder={
                  format === 'json'
                    ? `Paste ${target} JSON array or object here...`
                    : `Paste ${target} CSV with header row here...`
                }
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-3.5 font-mono text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />

              {/* Validate / Apply Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!rawInput.trim()}
                  onClick={handleValidate}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Validate &amp; Preview
                </button>
                {activePreview && activePreview.items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyImport}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Apply {activePreview.items.length} Row(s) Live
                  </button>
                )}
              </div>

              {/* Validation Output */}
              {activePreview && (
                <div className="space-y-3 rounded-2xl border border-subtle bg-[color:var(--bg-elevated)]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-primary">
                      Preview Summary:{' '}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {activePreview.newCount} new
                      </span>
                      {' · '}
                      <span className="text-sky-600 dark:text-sky-400">
                        {activePreview.updateCount} update(s)
                      </span>
                    </span>
                    {errorCount > 0 && (
                      <span className="text-rose-500">{errorCount} error(s)</span>
                    )}
                  </div>

                  {activePreview.issues.length > 0 && (
                    <div className="space-y-1.5">
                      {activePreview.issues.map((iss, idx) => (
                        <div
                          key={`${iss.row}-${iss.field}-${idx}`}
                          className={cn(
                            'flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[11px]',
                            iss.severity === 'error'
                              ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                              : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {iss.severity === 'error' ? (
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            Row {iss.row} ({iss.field}): {iss.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activePreview.items.length > 0 && (
                    <div className="max-h-48 overflow-auto rounded-lg border border-subtle bg-[color:var(--bg-surface)]">
                      <table className="w-full text-left text-[11px]">
                        <thead className="border-b border-subtle bg-[color:var(--bg-elevated)]">
                          <tr>
                            <th className="px-2.5 py-1.5 font-semibold text-muted">ID</th>
                            <th className="px-2.5 py-1.5 font-semibold text-muted">
                              {target === 'models' ? 'Model Name' : 'Update Title'}
                            </th>
                            <th className="px-2.5 py-1.5 font-semibold text-muted">Provider</th>
                            <th className="px-2.5 py-1.5 font-semibold text-muted">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[color:var(--border-subtle)]">
                          {activePreview.items.map((item) => (
                            <tr key={item.id}>
                              <td className="px-2.5 py-1.5 font-mono text-muted">{item.id}</td>
                              <td className="px-2.5 py-1.5 font-medium text-primary">
                                {'name' in item ? item.name : item.title}
                              </td>
                              <td className="px-2.5 py-1.5 text-secondary">{item.provider}</td>
                              <td className="px-2.5 py-1.5 font-mono text-muted">
                                {'releaseDate' in item ? item.releaseDate : item.date}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {section === 'export' && (
            <div className="space-y-5">
              <div className="surface-elevated rounded-2xl p-4">
                <h3 className="font-display text-sm font-bold text-primary">
                  Download Live Dataset Snapshots
                </h3>
                <p className="mt-1 text-xs text-muted">
                  Includes all seed records plus {importedCount} browser-imported override(s).
                </p>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'ai-pulse-models.json',
                        JSON.stringify(models, null, 2),
                        'application/json'
                      )
                    }
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-3 text-xs font-semibold text-primary hover:border-sky-500/40"
                  >
                    <span>models.json ({models.length})</span>
                    <Download className="h-4 w-4 text-sky-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile('ai-pulse-models.csv', modelsToCsv(models), 'text/csv')
                    }
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-3 text-xs font-semibold text-primary hover:border-sky-500/40"
                  >
                    <span>models.csv ({models.length})</span>
                    <Download className="h-4 w-4 text-emerald-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'ai-pulse-updates.json',
                        JSON.stringify(updates, null, 2),
                        'application/json'
                      )
                    }
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-3 text-xs font-semibold text-primary hover:border-sky-500/40"
                  >
                    <span>updates.json ({updates.length})</span>
                    <Download className="h-4 w-4 text-sky-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile('ai-pulse-updates.csv', updatesToCsv(updates), 'text/csv')
                    }
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-3 text-xs font-semibold text-primary hover:border-sky-500/40"
                  >
                    <span>updates.csv ({updates.length})</span>
                    <Download className="h-4 w-4 text-emerald-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'ai-pulse-directory.json',
                        JSON.stringify(freeTools, null, 2),
                        'application/json'
                      )
                    }
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-3 text-xs font-semibold text-primary hover:border-sky-500/40 sm:col-span-2"
                  >
                    <span>aiDirectory.json ({freeTools.length})</span>
                    <Download className="h-4 w-4 text-violet-500" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.05] p-4">
                <h3 className="font-display text-sm font-bold text-primary">
                  Reset Local Overrides
                </h3>
                <p className="mt-1 text-xs text-secondary">
                  Clears browser-stored CSV/JSON imports and bookmarks, restoring the curated seed dataset.
                </p>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Reset to Default Seed
                  </button>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetDefaults();
                        setConfirmReset(false);
                        notify('Dataset restored to default seed JSON.');
                      }}
                      className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-xl border border-subtle px-3 py-2 text-xs text-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'pipeline' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 text-xs">
                <div className="max-w-md">
                  <p className="font-semibold text-primary">
                    {syncState?.serverMode === 'offline'
                      ? 'Offline Mode — Showing Cached Snapshot'
                      : `Client-Side Live Auto-Sync ${syncState?.enabled ? 'Enabled' : 'Paused'} · Every ${syncState?.intervalMinutes ?? 15} min`}
                  </p>
                  <p className="mt-0.5 text-secondary">
                    Directly syncs OpenRouter live model pricing and 8 official AI RSS/Atom feeds
                    in your browser into <code className="text-primary">localStorage</code> — works
                    on Netlify, Vercel, and mobile with zero backend server.
                  </p>
                  {syncState?.lastError && (
                    <p className="mt-1.5 font-medium text-amber-700 dark:text-amber-300">
                      {syncState.lastError}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={syncing || Boolean(syncState?.syncing)}
                  onClick={onSyncNow}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn(
                      'h-3.5 w-3.5',
                      (syncing || Boolean(syncState?.syncing)) && 'animate-spin'
                    )}
                  />
                  {syncing || syncState?.syncing ? 'Syncing…' : 'Sync All Feeds Now'}
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border border-subtle">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-subtle bg-[color:var(--bg-elevated)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold text-muted">Source</th>
                      <th className="px-3 py-2 font-semibold text-muted">Type</th>
                      <th className="px-3 py-2 font-semibold text-muted">Items / Time</th>
                      <th className="px-3 py-2 font-semibold text-muted">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--border-subtle)]">
                    {(syncState?.sourceStatuses?.length ? syncState.sourceStatuses : SOURCES).map(
                      (src) => (
                        <tr key={src.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-primary">{src.name}</div>
                            <div className="font-mono text-[10px] text-muted">
                              {src.parserStrategy}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-[10px] font-semibold uppercase text-secondary">
                            {src.type}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-muted tabular-nums">
                            {src.lastStatus === 'ok'
                              ? `${src.sampleItemsDetected} (${src.durationMs ?? 0}ms)`
                              : src.cadence}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={cn(
                                'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                                src.lastStatus === 'ok'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : src.lastStatus === 'error'
                                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              )}
                            >
                              {src.lastStatus}
                            </span>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
