import { useEffect } from 'react';
import { Award, X } from 'lucide-react';
import {
  cn,
  formatContext,
  formatDateShort,
  formatLatency,
  formatPrice,
  getBlendedPrice,
  getPricingTierStyle,
} from '../lib/format';
import type { AIModel } from '../types/aiPulse';
import { ToolLogo } from './ToolLogo';

interface CompareModalProps {
  models: AIModel[];
  open: boolean;
  onClose: () => void;
  onRemoveModel: (modelId: string) => void;
}

export function CompareModal({ models, open, onClose, onRemoveModel }: CompareModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || models.length === 0) return null;

  const maxNum = (vals: Array<number | null>) => {
    const nums = vals.filter((v): v is number => v !== null);
    return nums.length ? Math.max(...nums) : null;
  };
  const minNum = (vals: Array<number | null>) => {
    const nums = vals.filter((v): v is number => v !== null);
    return nums.length ? Math.min(...nums) : null;
  };

  const rows: Array<{
    label: string;
    values: Array<number | string | null>;
    winnerVal: number | null;
    format: (m: AIModel) => string;
    raw: (m: AIModel) => number | null;
  }> = [
    {
      label: 'AA Intelligence v5.1',
      values: models.map((m) => m.intelligenceIndex),
      winnerVal: maxNum(models.map((m) => m.intelligenceIndex)),
      format: (m) => (m.intelligenceIndex !== null ? String(m.intelligenceIndex) : '—'),
      raw: (m) => m.intelligenceIndex,
    },
    {
      label: 'Arena Elo',
      values: models.map((m) => m.arenaElo),
      winnerVal: maxNum(models.map((m) => m.arenaElo)),
      format: (m) => (m.arenaElo !== null ? String(m.arenaElo) : '—'),
      raw: (m) => m.arenaElo,
    },
    {
      label: 'Coding Score',
      values: models.map((m) => m.codingScore),
      winnerVal: maxNum(models.map((m) => m.codingScore)),
      format: (m) => (m.codingScore !== null ? `${m.codingScore}/100` : '—'),
      raw: (m) => m.codingScore,
    },
    {
      label: 'Vision / Multimodal',
      values: models.map((m) => m.visionScore),
      winnerVal: maxNum(models.map((m) => m.visionScore)),
      format: (m) => (m.visionScore !== null ? `${m.visionScore}/100` : 'Text-only'),
      raw: (m) => m.visionScore,
    },
    {
      label: 'Context Window',
      values: models.map((m) => m.contextWindow),
      winnerVal: maxNum(models.map((m) => m.contextWindow)),
      format: (m) => formatContext(m.contextWindow),
      raw: (m) => m.contextWindow,
    },
    {
      label: 'Latency (TTFT)',
      values: models.map((m) => m.ttftSeconds),
      winnerVal: minNum(models.map((m) => m.ttftSeconds)),
      format: (m) => formatLatency(m.ttftSeconds),
      raw: (m) => m.ttftSeconds,
    },
    {
      label: 'Throughput',
      values: models.map((m) => m.throughputTps),
      winnerVal: maxNum(models.map((m) => m.throughputTps)),
      format: (m) => `${m.throughputTps} tok/s`,
      raw: (m) => m.throughputTps,
    },
    {
      label: 'Blended Price (3:1 / 1M)',
      values: models.map((m) => getBlendedPrice(m)),
      winnerVal: minNum(models.map((m) => getBlendedPrice(m))),
      format: (m) => formatPrice(getBlendedPrice(m)),
      raw: (m) => getBlendedPrice(m),
    },
    {
      label: 'Input / Output per 1M',
      values: models.map((m) => m.inputPricePer1M),
      winnerVal: null,
      format: (m) => `${formatPrice(m.inputPricePer1M)} / ${formatPrice(m.outputPricePer1M)}`,
      raw: () => null,
    },
    {
      label: 'License',
      values: models.map((m) => m.licenseName),
      winnerVal: null,
      format: (m) => `${m.licenseType} (${m.licenseName})`,
      raw: () => null,
    },
    {
      label: 'Release Date',
      values: models.map((m) => m.releaseDate),
      winnerVal: null,
      format: (m) => formatDateShort(m.releaseDate),
      raw: () => null,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-fade-up relative z-10 flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-subtle px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Side-by-Side Model Comparison
            </h2>
            <p className="text-xs text-muted">
              Green trophy highlights the leader on each row ({models.length}/4 models selected).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-auto p-4 sm:p-6">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-subtle">
                <th className="w-48 pb-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                  Dimension
                </th>
                {models.map((m) => (
                  <th key={m.id} className="px-3 pb-3 text-left align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                          <ToolLogo
                            name={m.name}
                            provider={m.provider}
                            providerId={m.providerId}
                            domain={m.providerDomain}
                            officialUrl={m.officialUrl}
                            size="sm"
                          />
                          {m.provider}
                        </span>
                        <div className="font-display mt-0.5 text-sm font-bold text-primary">
                          {m.name}
                        </div>
                        <span
                          className={cn(
                            'mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                            getPricingTierStyle(m.pricingTier)
                          )}
                        >
                          {m.pricingTier}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveModel(m.id)}
                        title="Remove from comparison"
                        className="rounded-md p-1 text-muted hover:bg-[color:var(--bg-hover)] hover:text-primary"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border-subtle)]">
              {rows.map((row) => (
                <tr key={row.label} className="hover:bg-[color:var(--bg-hover)]/60">
                  <td className="py-3 pr-3 text-xs font-medium text-secondary">{row.label}</td>
                  {models.map((m) => {
                    const val = row.raw(m);
                    const isWinner =
                      row.winnerVal !== null && val !== null && Math.abs(val - row.winnerVal) < 0.0001;
                    return (
                      <td
                        key={m.id}
                        className={cn(
                          'px-3 py-3 font-mono text-xs tabular-nums',
                          isWinner
                            ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'text-primary'
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {row.format(m)}
                          {isWinner && <Award className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="py-3 pr-3 text-xs font-medium text-secondary align-top">Best For</td>
                {models.map((m) => (
                  <td key={m.id} className="px-3 py-3 align-top">
                    <div className="flex flex-wrap gap-1">
                      {m.bestFor.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-[11px] text-secondary"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
