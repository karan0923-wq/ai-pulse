import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '../lib/format';
import {
  clearThreatIntelKey,
  loadThreatIntelConfig,
  saveThreatIntelKey,
  testThreatIntelKey,
  THREAT_INTEL_META,
  type ThreatIntelConfig,
  type ThreatIntelProviderId,
} from '../lib/threatIntelClient';

interface ThreatIntelApiPanelProps {
  onConfigChange?: (config: ThreatIntelConfig) => void;
}

const PROVIDER_IDS: ThreatIntelProviderId[] = ['gsb', 'vt', 'urlscan'];

interface RowState {
  value: string;
  show: boolean;
  testing: boolean;
  status: { ok: boolean; corsBlocked?: boolean; message: string } | null;
}

export function ThreatIntelApiPanel({ onConfigChange }: ThreatIntelApiPanelProps) {
  const [rows, setRows] = useState<Record<ThreatIntelProviderId, RowState>>(() => {
    const saved = loadThreatIntelConfig();
    return {
      gsb: { value: saved.gsbKey, show: false, testing: false, status: null },
      vt: { value: saved.vtKey, show: false, testing: false, status: null },
      urlscan: { value: saved.urlscanKey, show: false, testing: false, status: null },
    };
  });

  useEffect(() => {
    const saved = loadThreatIntelConfig();
    setRows({
      gsb: { value: saved.gsbKey, show: false, testing: false, status: null },
      vt: { value: saved.vtKey, show: false, testing: false, status: null },
      urlscan: { value: saved.urlscanKey, show: false, testing: false, status: null },
    });
  }, []);

  const notifyParent = () => {
    onConfigChange?.(loadThreatIntelConfig());
  };

  const patchRow = (id: ThreatIntelProviderId, patch: Partial<RowState>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  };

  const handleSave = (id: ThreatIntelProviderId) => {
    const trimmed = rows[id].value.trim();
    saveThreatIntelKey(id, trimmed);
    patchRow(id, {
      value: trimmed,
      status: {
        ok: true,
        message: trimmed
          ? `Saved ${THREAT_INTEL_META[id].shortLabel} key in localStorage (${THREAT_INTEL_META[id].storageKey}).`
          : `Cleared ${THREAT_INTEL_META[id].shortLabel} key.`,
      },
    });
    notifyParent();
  };

  const handleClear = (id: ThreatIntelProviderId) => {
    clearThreatIntelKey(id);
    patchRow(id, {
      value: '',
      show: false,
      status: {
        ok: true,
        message: `Removed ${THREAT_INTEL_META[id].shortLabel} key from this browser.`,
      },
    });
    notifyParent();
  };

  const handleTest = async (id: ThreatIntelProviderId) => {
    const trimmed = rows[id].value.trim();
    if (!trimmed) {
      patchRow(id, {
        status: { ok: false, message: 'Paste an API key first before testing.' },
      });
      return;
    }
    patchRow(id, { testing: true, status: null });
    try {
      const result = await testThreatIntelKey(id, trimmed);
      patchRow(id, { testing: false, status: result });
    } catch (err) {
      patchRow(id, {
        testing: false,
        status: { ok: false, message: (err as Error).message || 'Test failed.' },
      });
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Privacy note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3.5 py-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <p className="text-[11px] leading-relaxed text-secondary">
          Optional Threat Intelligence keys are stored{' '}
          <strong className="text-primary">strictly inside your browser</strong> (
          <code className="font-mono text-primary">localStorage</code>) and sent directly to each
          provider. Even without keys, local structural checks and 1-click external reports always work.
        </p>
      </div>

      {PROVIDER_IDS.map((id) => {
        const meta = THREAT_INTEL_META[id];
        const row = rows[id];
        return (
          <div
            key={id}
            className="space-y-2.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/55 p-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <label
                  htmlFor={`threat-key-${id}`}
                  className="font-display text-xs font-bold text-primary"
                >
                  {meta.label}
                </label>
                <p className="font-mono text-[10px] text-muted">{meta.endpointLabel}</p>
              </div>
              <a
                href={meta.helpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                {meta.helpLabel}
                <ExternalLink className="sr-only h-3 w-3" />
              </a>
            </div>

            <div className="relative">
              <input
                id={`threat-key-${id}`}
                type={row.show ? 'text' : 'password'}
                value={row.value}
                onChange={(e) => patchRow(id, { value: e.target.value, status: null })}
                autoComplete="off"
                spellCheck={false}
                placeholder={meta.placeholder}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-surface)] py-2 pl-3 pr-10 font-mono text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <button
                type="button"
                onClick={() => patchRow(id, { show: !row.show })}
                aria-label={row.show ? `Hide ${meta.shortLabel} key` : `Show ${meta.shortLabel} key`}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                {row.show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>

            <p className="text-[10.5px] leading-relaxed text-muted">{meta.corsNote}</p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={row.testing || !row.value.trim()}
                  onClick={() => void handleTest(id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-primary transition hover:border-sky-500/45 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {row.testing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  )}
                  {row.testing ? 'Testing…' : 'Test Key'}
                </button>
                <button
                  type="button"
                  onClick={() => handleClear(id)}
                  disabled={!row.value.trim() && !loadThreatIntelConfig()[`${id}Key` as keyof ThreatIntelConfig]}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove / Clear
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleSave(id)}
                className="rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-sky-500"
              >
                Save
              </button>
            </div>

            {row.status && (
              <div
                className={cn(
                  'flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px]',
                  row.status.ok
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : row.status.corsBlocked
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                )}
              >
                {row.status.ok ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span className="leading-relaxed">{row.status.message}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
