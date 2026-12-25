import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { getProviderColor } from '../data/providers';
import {
  cn,
  estimateTaskCost,
  formatLatency,
  formatPrice,
  formatUsdShort,
  getBlendedPrice,
} from '../lib/format';
import { matchesStrictAndQuery } from '../lib/globalSearch';
import type { AIModel, ChangelogUpdate, UpdateCategory } from '../types/aiPulse';
import { ProviderLogo } from './ProviderLogo';

interface AnalyticsPanelProps {
  models: AIModel[];
  updates: ChangelogUpdate[];
  theme: 'dark' | 'light';
  onInspectModel: (model: AIModel) => void;
  globalQuery?: string;
  compact?: boolean;
}

type BarMetric = 'intelligenceIndex' | 'arenaElo' | 'codingScore' | 'throughputTps';

const CATEGORIES: UpdateCategory[] = [
  'Reasoning',
  'Coding',
  'Search',
  'Multimodal',
  'Agents',
  'Pricing',
];

export function AnalyticsPanel({
  models,
  updates,
  theme,
  onInspectModel,
  globalQuery = '',
  compact = false,
}: AnalyticsPanelProps) {
  const [barMetric, setBarMetric] = useState<BarMetric>('intelligenceIndex');
  const [colorBy, setColorBy] = useState<'license' | 'provider'>('license');
  const [monthlyReqs, setMonthlyReqs] = useState(50000);
  const [avgInTokens, setAvgInTokens] = useState(4000);
  const [avgOutTokens, setAvgOutTokens] = useState(800);

  const filteredModels = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return models;
    return models.filter((m) =>
      matchesStrictAndQuery(
        [
          m.name,
          m.apiId,
          m.id,
          m.provider,
          m.family,
          m.licenseType,
          m.licenseName,
          m.pricingTier,
          m.sourceTag,
          ...m.bestFor,
          ...m.modalities,
          ...m.strengths,
        ].join(' '),
        q
      )
    );
  }, [models, globalQuery]);

  const filteredUpdates = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return updates;
    return updates.filter((u) =>
      matchesStrictAndQuery(
        [
          u.title,
          u.provider,
          u.summary,
          u.metricBadge ?? '',
          u.sourceTag,
          ...u.categories,
          ...u.affectedModels,
        ].join(' '),
        q
      )
    );
  }, [updates, globalQuery]);

  const axisColor = theme === 'dark' ? '#94a3b8' : '#475569';
  const gridColor = theme === 'dark' ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
  const tooltipBg = theme === 'dark' ? '#0f172a' : '#ffffff';
  const tooltipBorder = theme === 'dark' ? 'rgba(148,163,184,0.25)' : '#cbd5e1';

  const scatterData = useMemo(() => {
    return filteredModels
      .filter((m) => m.intelligenceIndex !== null && getBlendedPrice(m) > 0)
      .map((m) => ({
        ...m,
        blendedPrice: Number(getBlendedPrice(m).toFixed(3)),
        intelligence: m.intelligenceIndex as number,
        zSize: Math.max(80, Math.min(360, m.throughputTps)),
      }));
  }, [filteredModels]);

  const topBarData = useMemo(() => {
    const metricLabelMap: Record<BarMetric, string> = {
      intelligenceIndex: 'Intelligence',
      arenaElo: 'Arena Elo',
      codingScore: 'Coding',
      throughputTps: 'tok/s',
    };
    return [...filteredModels]
      .filter((m) => m[barMetric] !== null)
      .sort((a, b) => (b[barMetric] as number) - (a[barMetric] as number))
      .slice(0, compact ? 8 : 12)
      .map((m) => ({
        id: m.id,
        shortName: m.name.replace(' (Max)', '').replace(' (High)', '').replace(' (Xhigh)', ''),
        value: m[barMetric] as number,
        label: metricLabelMap[barMetric],
        color: getProviderColor(m.providerId),
        model: m,
      }));
  }, [filteredModels, barMetric, compact]);

  const updateVelocityData = useMemo(() => {
    return CATEGORIES.map((cat) => ({
      category: cat,
      count: filteredUpdates.filter((u) => u.categories.includes(cat)).length,
    }));
  }, [filteredUpdates]);

  const costRanking = useMemo(() => {
    const totalIn = monthlyReqs * avgInTokens;
    const totalOut = monthlyReqs * avgOutTokens;
    return [...filteredModels]
      .map((m) => ({
        model: m,
        monthlyCost: estimateTaskCost(m, totalIn, totalOut),
      }))
      .filter((item) => item.model.inputPricePer1M > 0 || item.model.outputPricePer1M > 0)
      .sort((a, b) => a.monthlyCost - b.monthlyCost);
  }, [filteredModels, monthlyReqs, avgInTokens, avgOutTokens]);

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Scatter: Intelligence vs Cost */}
        <div className="surface-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-primary">
                Intelligence vs. Price Frontier
              </h3>
              <p className="text-xs text-muted">
                AA v5.1 score vs. blended 3:1 $/1M tokens (log scale). Top-left = best value.
              </p>
            </div>
            <div className="flex rounded-lg border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
              {(['license', 'provider'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setColorBy(mode)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium capitalize transition',
                    colorBy === mode
                      ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                      : 'text-muted hover:text-primary'
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            {scatterData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-subtle text-xs text-muted">
                No models match &ldquo;{globalQuery}&rdquo;.
              </div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: -12 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="blendedPrice"
                  name="Blended $/1M"
                  scale="log"
                  domain={[0.08, 25]}
                  ticks={[0.1, 0.25, 0.5, 1, 2, 5, 10, 20]}
                  tickFormatter={(v) => `$${v}`}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  stroke={gridColor}
                />
                <YAxis
                  type="number"
                  dataKey="intelligence"
                  name="AA v5.1"
                  domain={[28, 66]}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  stroke={gridColor}
                />
                <ZAxis type="number" dataKey="zSize" range={[60, 220]} name="tok/s" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: axisColor }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as AIModel & { blendedPrice: number };
                    return (
                      <div
                        className="rounded-xl border p-3 text-xs shadow-xl"
                        style={{ backgroundColor: tooltipBg, borderColor: tooltipBorder }}
                      >
                        <div className="flex items-center gap-2">
                          <ProviderLogo providerId={d.providerId} size="md" />
                          <div>
                            <p className="font-display font-bold text-primary">{d.name}</p>
                            <p className="text-muted">{d.provider} · {d.licenseType}</p>
                          </div>
                        </div>
                        <div className="mt-2 space-y-1 font-mono tabular-nums text-secondary">
                          <div>AA v5.1: <span className="text-primary">{d.intelligenceIndex}</span></div>
                          <div>Blended: <span className="text-primary">{formatPrice(d.blendedPrice)}/1M</span></div>
                          <div>TTFT: <span className="text-primary">{formatLatency(d.ttftSeconds)}</span> · {d.throughputTps} tok/s</div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterData}
                  onClick={(node) => {
                    if (node?.payload) onInspectModel(node.payload as AIModel);
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        colorBy === 'license'
                          ? entry.licenseType === 'Open'
                            ? '#6366f1'
                            : '#0ea5e9'
                          : getProviderColor(entry.providerId)
                      }
                      fillOpacity={0.88}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            )}
          </div>
          {colorBy === 'license' && (
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                Proprietary API
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                Open-Weights
              </span>
              <span>Bubble size reflects throughput (tok/s)</span>
            </div>
          )}
        </div>

        {/* Bar Chart: Leaderboard Comparison */}
        <div className="surface-card rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-primary">
                Top Tracked Models Comparison
              </h3>
              <p className="text-xs text-muted">Click any bar to open full model specs &amp; notes.</p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-[11px]">
              {(
                [
                  { id: 'intelligenceIndex', label: 'AA v5.1' },
                  { id: 'arenaElo', label: 'Elo' },
                  { id: 'codingScore', label: 'Coding' },
                  { id: 'throughputTps', label: 'Speed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBarMetric(tab.id)}
                  className={cn(
                    'rounded-md px-2 py-1 font-medium transition',
                    barMetric === tab.id
                      ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                      : 'text-muted hover:text-primary'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            {topBarData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-subtle text-xs text-muted">
                No models match &ldquo;{globalQuery}&rdquo;.
              </div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topBarData}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
              >
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  domain={barMetric === 'arenaElo' ? [1400, 'auto'] : [0, 'auto']}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  stroke={gridColor}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={126}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  stroke={gridColor}
                />
                <Tooltip
                  cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as (typeof topBarData)[number];
                    return (
                      <div
                        className="rounded-xl border p-2.5 text-xs shadow-xl"
                        style={{ backgroundColor: tooltipBg, borderColor: tooltipBorder }}
                      >
                        <p className="font-semibold text-primary">{item.model.name}</p>
                        <p className="font-mono text-secondary tabular-nums">
                          {item.label}: <span className="text-primary">{item.value}</span>
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="value"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                  className="cursor-pointer"
                  onClick={(data) => {
                    if (data?.model) onInspectModel(data.model as AIModel);
                  }}
                >
                  {topBarData.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} fillOpacity={0.9} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Extended Analytics view only */}
      {!compact && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {/* Update Velocity */}
          <div className="surface-card rounded-2xl p-5 lg:col-span-2">
            <h3 className="font-display text-base font-bold text-primary">
              Changelog Activity by Category
            </h3>
            <p className="mb-4 text-xs text-muted">
              Count of tracked releases tagged across each capability domain.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={updateVelocityData} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
                  <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: axisColor, fontSize: 11 }} stroke={gridColor} />
                  <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} stroke={gridColor} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#38bdf8" radius={[6, 6, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly API Cost Estimator */}
          <div className="surface-card rounded-2xl p-5 lg:col-span-3">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-primary">
                Monthly API Spend Simulator
              </h3>
              <p className="text-xs text-muted">
                Estimate uncached monthly token spend across tracked models for your workload.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="surface-elevated rounded-xl p-3 text-xs">
                <span className="text-muted">Requests / month</span>
                <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                  {monthlyReqs.toLocaleString()}
                </p>
                <input
                  type="range"
                  min={1000}
                  max={500000}
                  step={1000}
                  value={monthlyReqs}
                  onChange={(e) => setMonthlyReqs(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </label>
              <label className="surface-elevated rounded-xl p-3 text-xs">
                <span className="text-muted">Avg Input Tokens</span>
                <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                  {avgInTokens.toLocaleString()}
                </p>
                <input
                  type="range"
                  min={500}
                  max={50000}
                  step={500}
                  value={avgInTokens}
                  onChange={(e) => setAvgInTokens(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </label>
              <label className="surface-elevated rounded-xl p-3 text-xs">
                <span className="text-muted">Avg Output Tokens</span>
                <p className="font-mono mt-0.5 text-sm font-semibold text-primary tabular-nums">
                  {avgOutTokens.toLocaleString()}
                </p>
                <input
                  type="range"
                  min={100}
                  max={10000}
                  step={100}
                  value={avgOutTokens}
                  onChange={(e) => setAvgOutTokens(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {costRanking
                .filter((item) =>
                  [
                    'muse-ember-1-1',
                    'claude-haiku-5-5',
                    'deepseek-v4-1-flash-1214',
                    'gemini-3-8-flash',
                    'gemini-4-neon-xhigh',
                    'claude-sonnet-5-5',
                    'gpt-6-2-sol',
                    'claude-fable-5-2-max',
                  ].includes(item.model.id)
                )
                .map(({ model, monthlyCost }) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => onInspectModel(model)}
                    className="flex items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2.5 text-left text-xs transition hover:border-sky-500/40"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <ProviderLogo providerId={model.providerId} size="sm" />
                      <span className="truncate font-medium text-primary">{model.name}</span>
                    </span>
                    <span className="font-mono ml-2 shrink-0 font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                      {formatUsdShort(monthlyCost)}/mo
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
