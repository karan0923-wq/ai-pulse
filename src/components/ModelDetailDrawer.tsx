import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  buildModelManualGuide,
  buildToolManualGuide,
} from '../lib/aiManualInsights';
import {
  generateDeepBreakdownWithByok,
  loadByokConfig,
  type LiveDeepBreakdown,
} from '../lib/byokClient';
import {
  cn,
  estimateTaskCost,
  formatContext,
  formatDateShort,
  formatLatency,
  formatPrice,
  formatUsdShort,
  getPricingTierStyle,
} from '../lib/format';
import type { AIModel, FreeTool } from '../types/aiPulse';
import { FrontierTierScale } from './FrontierTierBadge';
import { ToolLogo } from './ToolLogo';

interface ModelDetailDrawerProps {
  model: AIModel | null;
  tool?: FreeTool | null;
  onClose: () => void;
  isCompared: boolean;
  onToggleCompare: (modelId: string) => void;
  compareDisabled: boolean;
}

export function ModelDetailDrawer({
  model,
  tool = null,
  onClose,
  isCompared,
  onToggleCompare,
  compareDisabled,
}: ModelDetailDrawerProps) {
  const [copiedId, setCopiedId] = useState(false);
  const [calcInputK, setCalcInputK] = useState(50);
  const [calcOutputK, setCalcOutputK] = useState(10);
  const [liveBreakdown, setLiveBreakdown] = useState<LiveDeepBreakdown | null>(null);
  const [breakdownBusy, setBreakdownBusy] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);

  const open = Boolean(model || tool);
  const activeEntityId = model?.id ?? tool?.id ?? null;

  useEffect(() => {
    setLiveBreakdown(null);
    setBreakdownError(null);
    setBreakdownBusy(false);
  }, [activeEntityId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!model && !tool) return null;

  const guide = model ? buildModelManualGuide(model) : buildToolManualGuide(tool!);
  const title = model ? model.name : tool!.name;
  const provider = model ? model.provider : tool!.provider;
  const providerId = model ? model.providerId : tool!.providerId;
  const domain = model ? model.providerDomain : undefined;
  const officialUrl = model ? model.officialUrl : tool!.officialUrl;
  const releaseDate = model ? model.releaseDate : tool!.releaseDate;

  const displayedCore =
    liveBreakdown?.coreCapabilities.length ? liveBreakdown.coreCapabilities : guide.coreCapabilities;
  const displayedHidden =
    liveBreakdown?.hiddenUses.length ? liveBreakdown.hiddenUses : guide.hiddenUses;
  const displayedLimits =
    liveBreakdown?.limitations.length ? liveBreakdown.limitations : guide.limitations;
  const displayedBestFor =
    liveBreakdown?.bestFor.length ? liveBreakdown.bestFor : guide.bestFor;
  const displayedPricingReality = liveBreakdown?.pricingReality ?? guide.pricingReality;

  const handleAskAiBreakdown = async () => {
    const cfg = loadByokConfig();
    if (!cfg.apiKey.trim()) {
      setBreakdownError(
        'Add a free Gemini or Groq key in Prompt Studio → API Settings to generate live model-specific breakdowns.'
      );
      return;
    }
    setBreakdownError(null);
    setBreakdownBusy(true);
    try {
      const result = await generateDeepBreakdownWithByok(cfg, {
        name: title,
        provider,
        summary: model
          ? `${model.modalities.join(', ')}, ${model.contextWindow.toLocaleString()} context, ${model.licenseName}, pricing ${model.pricingTier}`
          : tool!.description || tool!.summary || '',
        tags: model ? model.bestFor : tool!.tags,
      });
      setLiveBreakdown(result);
    } catch (err) {
      setBreakdownError((err as Error).message || 'Could not generate live breakdown.');
    } finally {
      setBreakdownBusy(false);
    }
  };

  const singleCost = model
    ? estimateTaskCost(model, calcInputK * 1000, calcOutputK * 1000)
    : 0;
  const monthly100Daily = singleCost * 100 * 30;

  const copyApiId = () => {
    if (!model) return;
    navigator.clipboard?.writeText(model.apiId).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} manual and capabilities`}
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="animate-drawer-in relative z-10 flex h-full w-full max-w-xl flex-col border-l border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-subtle p-5 sm:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-[color:var(--bg-elevated)] py-0.5 pl-1 pr-2.5 text-xs font-medium text-primary">
                <ToolLogo
                  name={title}
                  provider={provider}
                  providerId={providerId}
                  domain={domain}
                  officialUrl={officialUrl}
                  size="sm"
                />
                {provider}
              </span>
              {model ? (
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                    model.licenseType === 'Open'
                      ? 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-500/30 bg-slate-500/10 text-secondary'
                  )}
                >
                  {model.licenseType} · {model.licenseName}
                </span>
              ) : (
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                    tool!.pricingType === 'free'
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : tool!.pricingType === 'freemium'
                      ? 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  )}
                >
                  {tool!.pricingLabel || tool!.pricingType}
                </span>
              )}
              {tool?.trialBadge && (
                <span className="rounded-full border border-orange-500/35 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                  {tool.trialBadge}
                </span>
              )}
            </div>

            <h2 className="font-display mt-2.5 text-2xl font-bold text-primary">{title}</h2>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {model && (
                <button
                  type="button"
                  onClick={copyApiId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-secondary transition hover:text-primary"
                >
                  {model.apiId}
                  {copiedId ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <span className="text-xs text-muted">
                Released {formatDateShort(releaseDate)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details drawer"
            className="rounded-xl border border-subtle p-2 text-secondary transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            {model && (
              <button
                type="button"
                disabled={!isCompared && compareDisabled}
                onClick={() => onToggleCompare(model.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
                  isCompared
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-subtle bg-[color:var(--bg-elevated)] text-primary hover:border-strong'
                )}
              >
                <GitCompareArrows className="h-4 w-4" />
                {isCompared ? 'Added to Compare' : 'Compare Model'}
              </button>
            )}
            <a
              href={officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-500 hover:text-white dark:text-sky-300 dark:hover:text-slate-950"
            >
              {model ? 'Official Release Notes' : 'Open Official Site'}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Global AI Level / Frontier Tier Scale */}
          <FrontierTierScale tier={guide.tier} />

          {/* Deep Manual Capability Breakdown */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Deep Manual
                </span>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                    liveBreakdown
                      ? 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : guide.isCurated
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  )}
                >
                  {liveBreakdown
                    ? `Live AI · ${liveBreakdown.providerLabel}`
                    : guide.isCurated
                    ? 'Curated Guide'
                    : 'Auto-Derived Metadata'}
                </span>
              </div>

              <button
                type="button"
                disabled={breakdownBusy}
                onClick={() => void handleAskAiBreakdown()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/12 px-2.5 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-500/20 disabled:opacity-50 dark:text-violet-300"
              >
                {breakdownBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {breakdownBusy ? 'Analyzing…' : 'Ask AI for Deep Breakdown'}
              </button>
            </div>

            {breakdownError && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                {breakdownError}
              </div>
            )}

            {/* Core Capabilities */}
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Core Capabilities
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-primary">
                {displayedCore.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>

            {/* Hidden / Beyond Expectations Uses */}
            <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.07] p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                Hidden / &ldquo;Beyond Expectations&rdquo; Uses
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-primary">
                {displayedHidden.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>

            {/* Limitations */}
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                What It Cannot Do / Limitations
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-primary">
                {displayedLimits.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>

            {/* Best For & Pricing Reality */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="surface-elevated rounded-2xl p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                  <Users className="h-3.5 w-3.5 text-sky-500" />
                  Best For
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {displayedBestFor.map((persona) => (
                    <span
                      key={persona}
                      className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                    >
                      {persona}
                    </span>
                  ))}
                </div>
              </div>

              <div className="surface-elevated rounded-2xl p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                  <Coins className="h-3.5 w-3.5 text-amber-500" />
                  Pricing &amp; Free-Tier Reality
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-secondary">
                  {displayedPricingReality}
                </p>
              </div>
            </div>
          </div>

          {/* Model-Specific Benchmarks & Cost Estimator */}
          {model && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    AA v5.1
                  </p>
                  <p className="font-mono mt-1 text-xl font-bold text-primary tabular-nums">
                    {model.intelligenceIndex ?? '—'}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Arena Elo
                  </p>
                  <p className="font-mono mt-1 text-xl font-bold text-primary tabular-nums">
                    {model.arenaElo ?? '—'}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Context
                  </p>
                  <p className="font-mono mt-1 text-xl font-bold text-primary tabular-nums">
                    {formatContext(model.contextWindow)}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Latency
                  </p>
                  <p className="font-mono mt-1 text-xl font-bold text-primary tabular-nums">
                    {formatLatency(model.ttftSeconds)}
                  </p>
                  <p className="font-mono text-[10px] text-muted">
                    ~{model.throughputTps} tok/s
                  </p>
                </div>
              </div>

              <div className="surface-elevated space-y-3 rounded-2xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Capability Scores
                </h3>
                {[
                  {
                    label: 'Coding',
                    value: model.codingScore,
                    note: model.codingBenchmarkLabel,
                    bar: 'bg-amber-500',
                  },
                  {
                    label: 'Vision / Multimodal',
                    value: model.visionScore,
                    note: model.visionBenchmarkLabel,
                    bar: 'bg-violet-500',
                  },
                  {
                    label: 'Intelligence Index (scaled)',
                    value: model.intelligenceIndex,
                    note: 'AA v5.1 (0–100)',
                    bar: 'bg-sky-500',
                  },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-primary">{row.label}</span>
                      <span className="font-mono text-secondary tabular-nums">
                        {row.value !== null ? row.value : 'N/A'}{' '}
                        <span className="font-sans text-[11px] text-muted">· {row.note}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-500/15">
                      <div
                        className={cn('h-full rounded-full transition-all', row.bar)}
                        style={{ width: `${row.value ?? 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="surface-elevated rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Pricing &amp; Token Cost
                  </h3>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      getPricingTierStyle(model.pricingTier)
                    )}
                  >
                    {model.pricingTier}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] p-2.5">
                    <p className="text-[10px] uppercase text-muted">Input / 1M</p>
                    <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                      {formatPrice(model.inputPricePer1M)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] p-2.5">
                    <p className="text-[10px] uppercase text-muted">Output / 1M</p>
                    <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                      {formatPrice(model.outputPricePer1M)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] p-2.5">
                    <p className="text-[10px] uppercase text-muted">Cache Read</p>
                    <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                      {model.cachedInputPricePer1M !== null
                        ? formatPrice(model.cachedInputPricePer1M)
                        : '—'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 border-t border-subtle pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-secondary">Interactive Task Cost</span>
                    <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                      {formatUsdShort(singleCost)} / run
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-muted">Input: {calcInputK}K tokens</span>
                      <input
                        type="range"
                        min={1}
                        max={500}
                        value={calcInputK}
                        onChange={(e) => setCalcInputK(Number(e.target.value))}
                        className="w-full accent-sky-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-muted">Output: {calcOutputK}K tokens</span>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={calcOutputK}
                        onChange={(e) => setCalcOutputK(Number(e.target.value))}
                        className="w-full accent-sky-500"
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">
                    At 100 runs/day: ~
                    <strong className="font-mono text-primary">
                      {formatUsdShort(monthly100Daily)}/mo
                    </strong>{' '}
                    (excluding cache discounts).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2.5 text-xs text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      model.confidence === 'verified' ? 'bg-emerald-500' : 'bg-amber-500'
                    )}
                  />
                  {model.confidence === 'verified' ? 'Verified Source' : 'Partial / Estimated'} ·{' '}
                  <strong className="font-medium text-primary">{model.sourceTag}</strong>
                </span>
                <span className="font-mono text-[11px] text-muted">
                  Last verified {model.lastVerified}
                </span>
              </div>
            </>
          )}

          {/* Tool-Specific Tags */}
          {tool && tool.tags.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Categories &amp; Search Keywords
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {tool.categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                  >
                    {cat}
                  </span>
                ))}
                {tool.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-[11px] text-secondary"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
