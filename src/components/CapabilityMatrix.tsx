import { useMemo, useState } from 'react';
import {
  Brain,
  Code2,
  Coins,
  Cpu,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Mic,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import rawCapabilities from '../data/capabilities.json';
import { cn, estimateTaskCost, formatContext, formatLatency, formatUsdShort } from '../lib/format';
import type { AIModel, CapabilityProfile } from '../types/aiPulse';
import { ProviderLogo } from './ProviderLogo';

const CAPABILITIES = rawCapabilities as unknown as CapabilityProfile[];

const ICONS = {
  search: Search,
  code: Code2,
  layers: Layers,
  image: ImageIcon,
  mic: Mic,
  coins: Coins,
  cpu: Cpu,
  brain: Brain,
};

interface CapabilityMatrixProps {
  models: AIModel[];
  onInspectModel: (model: AIModel) => void;
}

function getHeatClass(score: number | undefined): string {
  if (!score) return 'bg-slate-500/5 text-muted';
  if (score >= 93) return 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 font-bold';
  if (score >= 85) return 'bg-sky-500/20 text-sky-800 dark:text-sky-200 font-semibold';
  if (score >= 75) return 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-200';
  if (score >= 60) return 'bg-slate-500/15 text-secondary';
  return 'bg-slate-500/5 text-muted';
}

export function CapabilityMatrix({ models, onInspectModel }: CapabilityMatrixProps) {
  const [activeCapId, setActiveCapId] = useState<string>(CAPABILITIES[0].id);
  const [showHeatmap, setShowHeatmap] = useState(true);

  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const activeCap =
    CAPABILITIES.find((c) => c.id === activeCapId) ?? CAPABILITIES[0];

  const recommendations = [
    { label: 'Top Overall Pick', role: 'top', model: modelMap.get(activeCap.topPickId) },
    { label: 'Runner-Up', role: 'runner', model: modelMap.get(activeCap.runnerUpId) },
    { label: 'Best Value', role: 'value', model: modelMap.get(activeCap.bestValueId) },
    { label: 'Best Open-Weights', role: 'open', model: modelMap.get(activeCap.bestOpenId) },
  ];

  // Top curated models shown as columns in the interactive matrix heatmap
  const matrixModels = useMemo(() => {
    const preferredIds = [
      'claude-fable-5-2-max',
      'gpt-6-3-astra-max',
      'gemini-4-carbon-high',
      'gemini-4-neon-xhigh',
      'muse-wonder',
      'perplexity-sonar-deep-research',
      'deepseek-v4-pro',
      'deepseek-v4-1-flash-1214',
      'grok-4-1-fast',
      'kimi-k3-1-pro',
      'claude-haiku-5-5',
      'qwen4-35b-a3b',
      'gpt-live-1-2',
      'muse-ember-1-1',
    ];
    return preferredIds.map((id) => modelMap.get(id)).filter((m): m is AIModel => Boolean(m));
  }, [modelMap]);

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-primary">
            Capability Matrix — &ldquo;Which AI for What?&rdquo;
          </h2>
          <p className="text-xs text-muted">
            Select a workflow below to see top picks, value alternatives, open-weight options, and estimated task cost.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHeatmap((v) => !v)}
          className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-strong hover:text-primary"
        >
          {showHeatmap ? 'Hide Matrix Grid' : 'Show Matrix Grid'}
        </button>
      </div>

      {/* Interactive Capability Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {CAPABILITIES.map((cap) => {
          const Icon = ICONS[cap.icon];
          const active = cap.id === activeCapId;
          return (
            <button
              key={cap.id}
              type="button"
              onClick={() => setActiveCapId(cap.id)}
              className={cn(
                'surface-card flex flex-col items-start gap-2 rounded-2xl p-3.5 text-left transition',
                active
                  ? 'border-sky-500/60 bg-sky-500/10 ring-1 ring-inset ring-sky-500/30'
                  : 'hover:border-strong'
              )}
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-sm"
                style={{ backgroundColor: cap.accent }}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold leading-tight text-primary">{cap.shortLabel}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted">
                  {cap.tagline}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Capability Deep-Dive */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeCap.accent }}
              />
              <h3 className="font-display text-lg font-bold text-primary">{activeCap.title}</h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-secondary">{activeCap.description}</p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Sample Cost Benchmark
            </p>
            <p className="mt-0.5 font-medium text-primary">{activeCap.sampleTask.label}</p>
          </div>
        </div>

        {/* 4 Recommended Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {recommendations.map(({ label, role, model }) => {
            if (!model) return null;
            const fitScore = activeCap.scoresByModel[model.id] ?? null;
            const cost = estimateTaskCost(
              model,
              activeCap.sampleTask.inputTokens,
              activeCap.sampleTask.outputTokens
            );

            return (
              <button
                key={role}
                type="button"
                onClick={() => onInspectModel(model)}
                className={cn(
                  'group flex flex-col justify-between rounded-2xl border p-4 text-left transition',
                  role === 'top'
                    ? 'border-emerald-500/40 bg-emerald-500/[0.06] hover:border-emerald-500/70'
                    : 'border-subtle bg-[color:var(--bg-elevated)]/60 hover:border-sky-500/40'
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                        role === 'top'
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : role === 'value'
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : role === 'open'
                          ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'bg-slate-500/15 text-secondary'
                      )}
                    >
                      {role === 'top' && <Trophy className="h-3 w-3" />}
                      {role === 'value' && <Sparkles className="h-3 w-3" />}
                      {label}
                    </span>
                    {fitScore !== null && (
                      <span className="font-mono text-xs font-bold text-primary tabular-nums">
                        {fitScore}/100
                      </span>
                    )}
                  </div>

                  <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                    <ProviderLogo providerId={model.providerId} size="sm" />
                    {model.provider} · {model.licenseType}
                  </p>
                  <p className="font-display mt-0.5 text-base font-bold text-primary group-hover:text-sky-600 dark:group-hover:text-sky-400">
                    {model.name}
                  </p>

                  {fitScore !== null && (
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-500/20">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${fitScore}%`,
                          backgroundColor: role === 'top' ? '#10b981' : activeCap.accent,
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-subtle pt-2.5 text-[11px]">
                  <span className="font-mono text-secondary tabular-nums">
                    {formatContext(model.contextWindow)} · {formatLatency(model.ttftSeconds)}
                  </span>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    ~{formatUsdShort(cost)}/task
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Pro Tip */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs text-primary">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="leading-relaxed">
            <strong className="font-semibold">Routing tip:</strong> {activeCap.tip}
          </p>
        </div>
      </div>

      {/* Heatmap Comparison Matrix */}
      {showHeatmap && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-subtle px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-primary">
              Interactive Strength Heatmap (Models × Capabilities)
            </h3>
            <p className="text-[11px] text-muted">
              Relative fit scores (0–100) for quick routing decisions. Click any model header to inspect details.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-center text-[11px]">
              <thead>
                <tr className="border-b border-subtle bg-[color:var(--bg-elevated)]/60">
                  <th className="sticky left-0 z-10 min-w-[145px] bg-[color:var(--bg-elevated)] px-3 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">
                    Capability
                  </th>
                  {matrixModels.map((m) => (
                    <th key={m.id} className="min-w-[82px] px-1.5 py-2.5 align-bottom font-medium">
                      <button
                        type="button"
                        onClick={() => onInspectModel(m)}
                        className="flex w-full flex-col items-center gap-1 rounded-md p-1 transition hover:bg-[color:var(--bg-hover)]"
                      >
                        <ProviderLogo providerId={m.providerId} size="sm" />
                        <span className="line-clamp-2 leading-tight text-primary">
                          {m.name.replace(' (Max)', '').replace(' (High)', '').replace(' (Xhigh)', '')}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--border-subtle)]">
                {CAPABILITIES.map((cap) => {
                  const Icon = ICONS[cap.icon];
                  const isActiveRow = cap.id === activeCapId;
                  return (
                    <tr
                      key={cap.id}
                      onClick={() => setActiveCapId(cap.id)}
                      className={cn(
                        'cursor-pointer transition',
                        isActiveRow ? 'bg-sky-500/[0.05]' : 'hover:bg-[color:var(--bg-hover)]/40'
                      )}
                    >
                      <td className="sticky left-0 z-10 bg-[color:var(--bg-surface)] px-3 py-2.5 text-left font-semibold text-primary">
                        <span className="inline-flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5" style={{ color: cap.accent }} />
                          {cap.shortLabel}
                        </span>
                      </td>
                      {matrixModels.map((m) => {
                        const score = cap.scoresByModel[m.id];
                        return (
                          <td key={m.id} className="p-1">
                            <div
                              className={cn(
                                'rounded-lg py-1.5 font-mono text-[11px] tabular-nums',
                                getHeatClass(score)
                              )}
                            >
                              {score ?? '—'}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
