import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Code2,
  Eye,
  GitCompareArrows,
  Globe,
  HardDrive,
  Mic,
  RotateCcw,
  Trophy,
  Video,
} from 'lucide-react';
import { PROVIDER_LIST, PROVIDERS } from '../data/providers';
import { FrontierTierBadge } from './FrontierTierBadge';
import { ToolLogo } from './ToolLogo';
import { getModelFrontierTier } from '../lib/aiManualInsights';
import {
  cn,
  formatContext,
  formatLatency,
  formatPrice,
  getBlendedPrice,
  getPricingTierStyle,
} from '../lib/format';
import { matchesStrictAndQuery } from '../lib/globalSearch';
import type { AIModel, LicenseCategory, Modality, PricingTier } from '../types/aiPulse';

type SortKey =
  | 'intelligenceIndex'
  | 'arenaElo'
  | 'codingScore'
  | 'visionScore'
  | 'contextWindow'
  | 'ttftSeconds'
  | 'blendedPrice'
  | 'name'
  | 'provider'
  | 'licenseType'
  | 'lastVerified';

interface RankingsTableProps {
  models: AIModel[];
  globalQuery: string;
  compareIds: string[];
  onToggleCompare: (modelId: string) => void;
  onOpenCompareModal: () => void;
  onClearCompare: () => void;
  onInspectModel: (model: AIModel) => void;
  importedModelIds: Set<string>;
}

const PRICING_TIERS: PricingTier[] = ['Free', 'Ultra-Low', 'Budget', 'Mid', 'Frontier', 'Enterprise'];
const MODALITY_FILTERS: Modality[] = ['Vision', 'Audio', 'Video', 'Search', 'Code', 'Edge'];

function ModalityBadge({ mod }: { mod: Modality }) {
  switch (mod) {
    case 'Vision':
      return <span title="Vision"><Eye className="h-3.5 w-3.5 text-violet-400" /></span>;
    case 'Audio':
      return <span title="Audio / Voice"><Mic className="h-3.5 w-3.5 text-cyan-400" /></span>;
    case 'Video':
      return <span title="Video Input"><Video className="h-3.5 w-3.5 text-pink-400" /></span>;
    case 'Search':
      return <span title="Live Web Search"><Globe className="h-3.5 w-3.5 text-teal-400" /></span>;
    case 'Code':
      return <span title="Code Optimized"><Code2 className="h-3.5 w-3.5 text-amber-400" /></span>;
    case 'Edge':
      return <span title="On-Device / Edge"><HardDrive className="h-3.5 w-3.5 text-emerald-400" /></span>;
    default:
      return null;
  }
}

export function RankingsTable({
  models,
  globalQuery,
  compareIds,
  onToggleCompare,
  onOpenCompareModal,
  onClearCompare,
  onInspectModel,
  importedModelIds,
}: RankingsTableProps) {
  const [scoreMode, setScoreMode] = useState<'intelligence' | 'arena'>('intelligence');
  const [sortKey, setSortKey] = useState<SortKey>('intelligenceIndex');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [licenseFilter, setLicenseFilter] = useState<'ALL' | LicenseCategory>('ALL');
  const [pricingFilter, setPricingFilter] = useState<'ALL' | PricingTier>('ALL');
  const [selectedModalities, setSelectedModalities] = useState<Modality[]>([]);
  const [localSearch, setLocalSearch] = useState('');

  const topIntelligenceModel = useMemo(
    () =>
      [...models].sort(
        (a, b) =>
          (b.intelligenceIndex ?? -1) - (a.intelligenceIndex ?? -1) ||
          (b.arenaElo ?? -1) - (a.arenaElo ?? -1)
      )[0] ?? null,
    [models]
  );

  const topArenaModel = useMemo(
    () => [...models].sort((a, b) => (b.arenaElo ?? -1) - (a.arenaElo ?? -1))[0] ?? null,
    [models]
  );

  const activeLeader = scoreMode === 'intelligence' ? topIntelligenceModel : topArenaModel;

  // Match models against global + local strict AND query so lab pills reflect live search too
  const queryMatchedModels = useMemo(() => {
    const q = `${globalQuery} ${localSearch}`.trim();
    if (!q) return models;
    return models.filter((m) => {
      const hay = [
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
      ].join(' ');
      return matchesStrictAndQuery(hay, q);
    });
  }, [models, globalQuery, localSearch]);

  // Dynamically combine known 24 labs + any newly auto-discovered labs present in query-matched models
  const dynamicLabs = useMemo(() => {
    const byId = new Map<
      string,
      { id: string; name: string; shortName: string; domain?: string; officialUrl?: string; count: number }
    >();
    const knownMap = new Map<string, (typeof PROVIDER_LIST)[number]>(
      PROVIDER_LIST.map((p) => [p.id, p])
    );
    for (const m of queryMatchedModels) {
      const existing = byId.get(m.providerId);
      if (existing) {
        existing.count++;
        if (!existing.domain && m.providerDomain) existing.domain = m.providerDomain;
      } else {
        const known = knownMap.get(m.providerId) ?? (PROVIDERS as Record<string, (typeof PROVIDER_LIST)[number] | undefined>)[m.providerId];
        byId.set(m.providerId, {
          id: m.providerId,
          name: known?.name ?? m.provider,
          shortName: known?.shortName ?? m.provider.split(' ')[0],
          domain: m.providerDomain,
          officialUrl: m.officialUrl,
          count: 1,
        });
      }
    }
    const ordered: Array<{
      id: string;
      name: string;
      shortName: string;
      domain?: string;
      officialUrl?: string;
      count: number;
    }> = [];
    for (const p of PROVIDER_LIST) {
      const found = byId.get(p.id);
      if (found) {
        ordered.push(found);
        byId.delete(p.id);
      }
    }
    // Append any newly auto-discovered labs alphabetically
    ordered.push(...Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name)));
    return ordered;
  }, [queryMatchedModels]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      // Lower is better for latency and price, alphabetical asc for text
      setSortDir(
        key === 'ttftSeconds' ||
          key === 'blendedPrice' ||
          key === 'name' ||
          key === 'provider' ||
          key === 'licenseType'
          ? 'asc'
          : 'desc'
      );
    }
  };

  const toggleModality = (mod: Modality) => {
    setSelectedModalities((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const hasFilters =
    providerFilter !== 'ALL' ||
    licenseFilter !== 'ALL' ||
    pricingFilter !== 'ALL' ||
    selectedModalities.length > 0 ||
    localSearch.trim().length > 0;

  const resetFilters = () => {
    setProviderFilter('ALL');
    setLicenseFilter('ALL');
    setPricingFilter('ALL');
    setSelectedModalities([]);
    setLocalSearch('');
  };

  const filteredAndSorted = useMemo(() => {
    const list = queryMatchedModels.filter((m) => {
      if (providerFilter !== 'ALL' && m.providerId !== providerFilter) return false;
      if (licenseFilter !== 'ALL' && m.licenseType !== licenseFilter) return false;
      if (pricingFilter !== 'ALL') {
        if (m.pricingTier !== pricingFilter) return false;
        // Strictly ensure Free pricing filter only returns genuinely $0/$0 open/free models
        if (pricingFilter === 'Free' && (m.inputPricePer1M > 0 || m.outputPricePer1M > 0)) {
          return false;
        }
      }
      if (selectedModalities.some((mod) => !m.modalities.includes(mod))) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortDir === 'desc' ? -1 : 1;
      if (sortKey === 'name' || sortKey === 'provider' || sortKey === 'licenseType' || sortKey === 'lastVerified') {
        return a[sortKey].localeCompare(b[sortKey]) * mul;
      }
      if (sortKey === 'blendedPrice') {
        return (getBlendedPrice(a) - getBlendedPrice(b)) * mul;
      }
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va === null && vb === null) return 0;
      if (va === null) return 1; // Always push nulls to bottom
      if (vb === null) return -1;
      return (va - vb) * mul;
    });
  }, [
    queryMatchedModels,
    providerFilter,
    licenseFilter,
    pricingFilter,
    selectedModalities,
    sortKey,
    sortDir,
  ]);

  const SortHeader = ({
    label,
    column,
    align = 'left',
  }: {
    label: string;
    column: SortKey;
    align?: 'left' | 'right';
  }) => {
    const active = sortKey === column;
    return (
      <th
        className={cn(
          'whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted',
          align === 'right' ? 'text-right' : 'text-left'
        )}
      >
        <button
          type="button"
          onClick={() => handleSort(column)}
          className={cn(
            'inline-flex items-center gap-1 transition hover:text-primary',
            active && 'text-sky-600 dark:text-sky-400'
          )}
        >
          {label}
          {active ? (
            sortDir === 'desc' ? (
              <ArrowDown className="h-3 w-3" />
            ) : (
              <ArrowUp className="h-3 w-3" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-40" />
          )}
        </button>
      </th>
    );
  };

  return (
    <section className="surface-card overflow-hidden rounded-2xl">
      {/* Header & Controls */}
      <div className="space-y-3 border-b border-subtle p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-primary">
                Rankings &amp; Benchmarks Table
              </h2>
              {activeLeader &&
                (scoreMode === 'intelligence'
                  ? activeLeader.intelligenceIndex !== null
                  : activeLeader.arenaElo !== null) && (
                  <button
                    type="button"
                    onClick={() => onInspectModel(activeLeader)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <Trophy className="h-3 w-3" />
                    <span>
                      {scoreMode === 'intelligence'
                        ? `AA v5.1 #1: ${activeLeader.name.replace(/\s*\(Max\)$/i, '')} (${activeLeader.intelligenceIndex})`
                        : `Arena #1: ${activeLeader.name.split(' (')[0]} (${activeLeader.arenaElo})`}
                    </span>
                  </button>
                )}
            </div>
            <p className="text-xs text-muted">
              Showing <strong className="text-primary">{filteredAndSorted.length}</strong> of{' '}
              {models.length} models · Click any row for full specs, pricing calculator &amp; limitations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary score toggle */}
            <div className="flex rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setScoreMode('intelligence');
                  setSortKey('intelligenceIndex');
                  setSortDir('desc');
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 font-medium transition',
                  scoreMode === 'intelligence'
                    ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                    : 'text-muted hover:text-primary'
                )}
              >
                AA Index v5.1
              </button>
              <button
                type="button"
                onClick={() => {
                  setScoreMode('arena');
                  setSortKey('arenaElo');
                  setSortDir('desc');
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 font-medium transition',
                  scoreMode === 'arena'
                    ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                    : 'text-muted hover:text-primary'
                )}
              >
                Arena Elo
              </button>
            </div>

            {compareIds.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/12 px-2.5 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={onOpenCompareModal}
                  className="inline-flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  Compare ({compareIds.length}/4)
                </button>
                <button
                  type="button"
                  onClick={onClearCompare}
                  className="ml-1 text-muted hover:text-primary"
                  title="Clear comparison selection"
                >
                  ×
                </button>
              </div>
            )}
          </div>
        </div>

        {/* All AI Labs Quick Logo Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setProviderFilter('ALL')}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition',
              providerFilter === 'ALL'
                ? 'border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
            )}
          >
            All Labs
            <span className="font-mono text-[10px] opacity-75">{queryMatchedModels.length}</span>
          </button>
          {dynamicLabs.map((p) => {
            const active = providerFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setProviderFilter(active ? 'ALL' : p.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition',
                  active
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/25 dark:text-sky-300'
                    : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                )}
              >
                <ToolLogo
                  name={p.name}
                  provider={p.name}
                  providerId={p.id}
                  domain={p.domain}
                  officialUrl={p.officialUrl}
                  size="xs"
                  withFrame={false}
                />
                <span>{p.shortName}</span>
                <span className="font-mono text-[10px] text-muted">{p.count}</span>
              </button>
            );
          })}
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter table..."
            className="w-40 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none sm:w-48"
          />

          <select
            aria-label="Filter by provider"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary focus:border-sky-500/60 focus:outline-none"
          >
            <option value="ALL">All Providers</option>
            {dynamicLabs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by license"
            value={licenseFilter}
            onChange={(e) => setLicenseFilter(e.target.value as 'ALL' | LicenseCategory)}
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary focus:border-sky-500/60 focus:outline-none"
          >
            <option value="ALL">All Licenses</option>
            <option value="Proprietary">Proprietary</option>
            <option value="Open">Open-Weights</option>
          </select>

          <select
            aria-label="Filter by pricing tier"
            value={pricingFilter}
            onChange={(e) => setPricingFilter(e.target.value as 'ALL' | PricingTier)}
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1.5 text-xs text-primary focus:border-sky-500/60 focus:outline-none"
          >
            <option value="ALL">All Pricing</option>
            {PRICING_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1">
            {MODALITY_FILTERS.map((mod) => {
              const active = selectedModalities.includes(mod);
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => toggleModality(mod)}
                  className={cn(
                    'rounded-lg border px-2 py-1 text-[11px] font-medium transition',
                    active
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
                  )}
                >
                  {mod}
                </button>
              );
            })}
          </div>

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

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
          <thead className="border-b border-subtle bg-[color:var(--bg-elevated)]/70">
            <tr>
              <th className="w-10 px-3 py-3 text-center text-[11px] font-semibold text-muted">
                Cmp
              </th>
              <th className="w-10 px-2 py-3 text-center text-[11px] font-semibold text-muted">#</th>
              <SortHeader label="Model" column="name" />
              <SortHeader label="Provider" column="provider" />
              <SortHeader
                label={scoreMode === 'intelligence' ? 'AA Index' : 'Arena Elo'}
                column={scoreMode === 'intelligence' ? 'intelligenceIndex' : 'arenaElo'}
                align="right"
              />
              <SortHeader label="Coding" column="codingScore" align="right" />
              <SortHeader label="Vision" column="visionScore" align="right" />
              <SortHeader label="Context" column="contextWindow" align="right" />
              <SortHeader label="Latency" column="ttftSeconds" align="right" />
              <SortHeader label="Pricing ($/1M)" column="blendedPrice" />
              <SortHeader label="License" column="licenseType" />
              <SortHeader label="Source / Verified" column="lastVerified" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[color:var(--border-subtle)]">
            {filteredAndSorted.map((model, idx) => {
              const isChecked = compareIds.includes(model.id);
              const isImported = importedModelIds.has(model.id);
              const primaryScore =
                scoreMode === 'intelligence' ? model.intelligenceIndex : model.arenaElo;
              const secondaryScore =
                scoreMode === 'intelligence'
                  ? model.arenaElo
                    ? `Elo ${model.arenaElo}`
                    : '—'
                  : model.intelligenceIndex !== null
                  ? `AA ${model.intelligenceIndex}`
                  : '—';

              return (
                <tr
                  key={model.id}
                  onClick={() => onInspectModel(model)}
                  className={cn(
                    'cursor-pointer transition hover:bg-[color:var(--bg-hover)]',
                    isChecked && 'bg-sky-500/[0.06]'
                  )}
                >
                  {/* Compare checkbox */}
                  <td
                    className="px-3 py-3 text-center"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${model.name} for comparison`}
                      checked={isChecked}
                      disabled={!isChecked && compareIds.length >= 4}
                      onChange={() => onToggleCompare(model.id)}
                      className="h-3.5 w-3.5 cursor-pointer rounded border-slate-500 accent-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </td>

                  {/* Rank */}
                  <td className="px-2 py-3 text-center font-mono text-[11px] font-semibold text-muted tabular-nums">
                    {idx + 1}
                  </td>

                  {/* Model */}
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-primary">{model.name}</span>
                        <FrontierTierBadge tier={getModelFrontierTier(model)} compact />
                        {isImported || model.autoDiscovered ? (
                          <span
                            title={
                              model.autoDiscovered
                                ? 'Auto-discovered by New AI Radar'
                                : 'Manually imported model'
                            }
                            className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300"
                          >
                            New
                          </span>
                        ) : model.liveSynced ? (
                          <span
                            title="Pricing/context auto-synced from OpenRouter live API"
                            className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400"
                          >
                            Live
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-muted">{model.apiId}</span>
                        <span className="inline-flex items-center gap-1">
                          {model.modalities.map((mod) => (
                            <ModalityBadge key={mod} mod={mod} />
                          ))}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Provider */}
                  <td className="whitespace-nowrap px-3 py-3">
                    <span className="inline-flex items-center gap-2 font-medium text-secondary">
                      <ToolLogo
                        name={model.name}
                        provider={model.provider}
                        providerId={model.providerId}
                        domain={model.providerDomain}
                        officialUrl={model.officialUrl}
                        size="md"
                      />
                      {model.provider}
                    </span>
                  </td>

                  {/* Intelligence / Arena */}
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex flex-col items-end">
                      <span className="font-mono text-sm font-bold text-primary tabular-nums">
                        {primaryScore ?? '—'}
                      </span>
                      <span className="font-mono text-[10px] text-muted tabular-nums">
                        {secondaryScore}
                      </span>
                    </div>
                  </td>

                  {/* Coding */}
                  <td className="px-3 py-3 text-right">
                    {model.codingScore !== null ? (
                      <div className="inline-flex flex-col items-end gap-1">
                        <span className="font-mono font-semibold text-primary tabular-nums">
                          {model.codingScore}
                        </span>
                        <div className="h-1 w-14 overflow-hidden rounded-full bg-slate-500/20">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${Math.min(100, model.codingScore)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>

                  {/* Vision */}
                  <td className="px-3 py-3 text-right">
                    {model.visionScore !== null ? (
                      <div className="inline-flex flex-col items-end gap-1">
                        <span className="font-mono font-semibold text-primary tabular-nums">
                          {model.visionScore}
                        </span>
                        <div className="h-1 w-14 overflow-hidden rounded-full bg-slate-500/20">
                          <div
                            className="h-full rounded-full bg-violet-500"
                            style={{ width: `${Math.min(100, model.visionScore)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="rounded bg-slate-500/10 px-1.5 py-0.5 text-[10px] text-muted">
                        Text
                      </span>
                    )}
                  </td>

                  {/* Context Window */}
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-medium text-primary tabular-nums">
                    {formatContext(model.contextWindow)}
                  </td>

                  {/* Latency */}
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <div className="font-mono font-medium text-primary tabular-nums">
                      {formatLatency(model.ttftSeconds)}
                    </div>
                    <div className="font-mono text-[10px] text-muted tabular-nums">
                      {model.throughputTps} t/s
                    </div>
                  </td>

                  {/* Pricing */}
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex flex-col items-start gap-0.5">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                          getPricingTierStyle(model.pricingTier)
                        )}
                      >
                        {model.pricingTier}
                      </span>
                      <span className="font-mono text-[10px] text-muted tabular-nums">
                        {formatPrice(model.inputPricePer1M)} / {formatPrice(model.outputPricePer1M)}
                      </span>
                    </div>
                  </td>

                  {/* License */}
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          'w-fit rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
                          model.licenseType === 'Open'
                            ? 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-500/25 bg-slate-500/10 text-secondary'
                        )}
                      >
                        {model.licenseType}
                      </span>
                      <span className="text-[10px] text-muted">{model.licenseName}</span>
                    </div>
                  </td>

                  {/* Source / Verified */}
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-secondary">
                        <span
                          title={
                            model.confidence === 'verified'
                              ? 'Verified from official / independent source'
                              : 'Includes estimated sub-scores or gateway ranges'
                          }
                          className={cn(
                            'h-1.5 w-1.5 shrink-0 rounded-full',
                            model.confidence === 'verified' ? 'bg-emerald-500' : 'bg-amber-500'
                          )}
                        />
                        {model.sourceTag}
                      </span>
                      <span className="font-mono text-[10px] text-muted tabular-nums">
                        {model.lastVerified}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredAndSorted.length === 0 && (
          <div className="py-12 text-center text-sm text-muted">
            No models match the active filters.{' '}
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-sky-600 underline dark:text-sky-400"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-[color:var(--bg-elevated)]/40 px-4 py-2.5 text-[11px] text-muted">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Verified official/benchmark data
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Includes estimated latency/sub-scores
          </span>
        </div>
        <span>Pricing shown as Input / Output per 1M tokens (USD)</span>
      </div>
    </section>
  );
}
