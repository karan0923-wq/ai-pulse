import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Compass,
  CreditCard,
  Info,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getToolFrontierTier } from '../lib/aiManualInsights';
import { cn, daysAgoFrom, formatDateShort, slugify } from '../lib/format';
import { QUICK_TOPIC_SUGGESTIONS, rankToolsByTopic } from '../lib/topicSearch';
import type {
  FreeTool,
  FreeToolCategory,
  FreeToolFilter,
  PricingBucket,
  ProviderId,
} from '../types/aiPulse';
import { FrontierTierBadge } from './FrontierTierBadge';
import { ToolLogo } from './ToolLogo';

interface FreeAIToolsProps {
  tools: FreeTool[];
  globalQuery: string;
  customToolIds: Set<string>;
  onAddTool: (tool: FreeTool) => void;
  onDeleteTool: (id: string) => void;
  onInspectTool?: (tool: FreeTool) => void;
}

const FILTER_PILLS: FreeToolFilter[] = [
  'All',
  'Just Released',
  'Writing & Chat',
  'Research',
  'Coding',
  'Image & Video',
  'Audio',
  'Productivity',
  'Open Source',
];

const SELECTABLE_CATEGORIES: FreeToolCategory[] = [
  'Writing & Chat',
  'Research',
  'Coding',
  'Image & Video',
  'Audio',
  'Productivity',
  'Open Source',
];

const PRICING_CHOICES: Array<{
  id: string;
  label: string;
  bucket: PricingBucket;
  displayLabel: string;
  defaultTrialBadge?: string;
}> = [
  { id: '100% Free', label: '100% Free (No Payment)', bucket: 'free', displayLabel: '100% Free' },
  { id: 'Open Source', label: 'Open Source (Free)', bucket: 'free', displayLabel: 'Open Source' },
  {
    id: 'Freemium',
    label: 'Freemium (Recurring Free Tier)',
    bucket: 'freemium',
    displayLabel: 'Freemium',
  },
  { id: 'Paid', label: 'Paid Subscription / API', bucket: 'paid', displayLabel: 'Paid' },
  {
    id: 'Paid Trial',
    label: 'Paid (Free Trial / One-Time Credits Only)',
    bucket: 'paid',
    displayLabel: 'Paid',
    defaultTrialBadge: 'Free Trial',
  },
];

const PRICING_STYLES: Record<string, string> = {
  '100% Free':
    'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  'Free Tier':
    'border-teal-500/35 bg-teal-500/12 text-teal-700 dark:text-teal-300',
  'Open Source':
    'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  Freemium:
    'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  Paid:
    'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  free:
    'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  freemium:
    'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  paid:
    'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
};

const REFERENCE_DATE = '2026-12-20';

function getPricingBucket(tool: FreeTool): PricingBucket {
  const raw = (tool.pricingType ?? tool.freeStatus ?? '').toLowerCase();
  if (raw === 'free' || raw === '100% free' || raw === 'open source') return 'free';
  if (raw === 'paid' || raw === 'free credits') return 'paid';
  if (raw === 'freemium' || raw === 'free tier') return 'freemium';
  return tool.isPaid && !tool.isFree ? 'paid' : 'freemium';
}

function getPricingLabel(tool: FreeTool): string {
  if (tool.pricingLabel) return tool.pricingLabel;
  const bucket = getPricingBucket(tool);
  if (bucket === 'free') return tool.freeStatus === 'Open Source' ? 'Open Source' : '100% Free';
  if (bucket === 'paid') return 'Paid';
  return tool.freeStatus === 'Free Tier' ? 'Free Tier' : 'Freemium';
}

function isRecentlyReleased(tool: FreeTool): boolean {
  if (tool.isNew) return true;
  const ageDays = daysAgoFrom(REFERENCE_DATE, tool.releaseDate);
  return ageDays >= -7 && ageDays <= 45;
}

function inferProviderId(provider: string): ProviderId | undefined {
  const p = provider.toLowerCase();
  if (p.includes('openai') || p.includes('chatgpt') || p.includes('sora')) return 'openai';
  if (p.includes('anthropic') || p.includes('claude')) return 'anthropic';
  if (p.includes('google') || p.includes('gemini') || p.includes('gemma') || p.includes('veo')) return 'google';
  if (p.includes('meta') || p.includes('llama') || p.includes('muse')) return 'meta';
  if (p.includes('deepseek')) return 'deepseek';
  if (p.includes('perplexity')) return 'perplexity';
  if (p.includes('xai') || p.includes('grok')) return 'xai';
  if (p.includes('mistral')) return 'mistral';
  if (p.includes('qwen') || p.includes('alibaba')) return 'qwen';
  if (p.includes('moonshot') || p.includes('kimi')) return 'moonshot';
  if (p.includes('zhipu') || p.includes('glm')) return 'zhipu';
  if (p.includes('cohere')) return 'cohere';
  if (p.includes('amazon') || p.includes('nova')) return 'amazon';
  if (p.includes('microsoft') && !p.includes('github')) return 'microsoft';
  if (p.includes('nvidia') || p.includes('nemotron')) return 'nvidia';
  if (p.includes('minimax') || p.includes('hailuo')) return 'minimax';
  if (p.includes('01.ai') || p.includes('01ai')) return '01ai';
  if (p.includes('runway')) return 'runway';
  if (p.includes('midjourney')) return 'midjourney';
  if (p.includes('black forest') || p.includes('flux')) return 'bfl';
  if (p.includes('elevenlabs')) return 'elevenlabs';
  if (p.includes('suno')) return 'suno';
  if (p.includes('kling') || p.includes('kuaishou')) return 'kling';
  if (p.includes('luma')) return 'luma';
  return undefined;
}

function ToolBadgeIcon({ tool }: { tool: FreeTool }) {
  return (
    <ToolLogo
      name={tool.name}
      provider={tool.provider}
      providerId={tool.providerId}
      officialUrl={tool.officialUrl}
      size="lg"
    />
  );
}

interface AddToolModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (tool: FreeTool) => void;
}

function AddAIToolModal({ open, onClose, onSubmit }: AddToolModalProps) {
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [pricingChoiceId, setPricingChoiceId] = useState<string>('Freemium');
  const [trialBadgeInput, setTrialBadgeInput] = useState('');
  const [categories, setCategories] = useState<FreeToolCategory[]>(['Writing & Chat']);
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [releaseDate, setReleaseDate] = useState(REFERENCE_DATE);
  const [officialUrl, setOfficialUrl] = useState('');
  const [markNew, setMarkNew] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedChoice =
    PRICING_CHOICES.find((c) => c.id === pricingChoiceId) ?? PRICING_CHOICES[2];

  const handlePricingChange = (nextId: string) => {
    setPricingChoiceId(nextId);
    const nextChoice = PRICING_CHOICES.find((c) => c.id === nextId);
    setTrialBadgeInput(nextChoice?.defaultTrialBadge ?? '');
  };

  const toggleCategory = (cat: FreeToolCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedProvider = provider.trim();
    const trimmedUrl = officialUrl.trim();

    if (!trimmedName) {
      setError('Please enter the AI tool or model name.');
      return;
    }
    if (!trimmedProvider) {
      setError('Please enter the provider or company name.');
      return;
    }
    if (categories.length === 0) {
      setError('Select at least one category.');
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(trimmedUrl)) {
      setError('Official link must start with https:// or http://');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const bucket = selectedChoice.bucket;
    const trialBadge = bucket === 'paid' ? trialBadgeInput.trim() || undefined : undefined;

    const newTool: FreeTool = {
      id: `dir-custom-${slugify(trimmedName)}-${Date.now().toString(36)}`,
      name: trimmedName,
      provider: trimmedProvider,
      providerId: inferProviderId(trimmedProvider),
      pricingType: bucket,
      pricingLabel: selectedChoice.displayLabel,
      ...(trialBadge ? { trialBadge } : {}),
      isFree: bucket !== 'paid',
      isPaid: bucket === 'paid',
      category: categories[0],
      categories,
      description:
        description.trim() ||
        `${trimmedName} by ${trimmedProvider} — ${tags.join(', ') || categories.join(', ')}.`,
      tags: tags.length > 0 ? tags : categories.map((c) => c.toLowerCase()),
      releaseDate: releaseDate || REFERENCE_DATE,
      isNew: markNew,
      officialUrl: trimmedUrl,
      custom: true,
    };

    onSubmit(newTool);
    setName('');
    setProvider('');
    handlePricingChange('Freemium');
    setCategories(['Writing & Chat']);
    setDescription('');
    setTagsInput('');
    setReleaseDate(REFERENCE_DATE);
    setOfficialUrl('');
    setMarkNew(true);
    setError(null);
    onClose();
  };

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
      <div className="animate-fade-up relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-subtle px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-bold text-primary">
              Add AI Tool
            </h3>
            <p className="text-xs text-muted">
              Add any Free, Freemium, Open Source, or Paid AI tool to your directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-secondary">Tool / AI Name *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Runway Gen-4"
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-secondary">Provider / Company *</span>
              <input
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="e.g., Runway"
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-semibold text-secondary">Pricing Type</span>
              <select
                value={pricingChoiceId}
                onChange={(e) => handlePricingChange(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary focus:border-sky-500/60 focus:outline-none"
              >
                {PRICING_CHOICES.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-secondary">Release Date</span>
              <input
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary focus:border-sky-500/60 focus:outline-none"
              />
            </label>
          </div>

          <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/60 px-3 py-2 text-[11px] text-secondary">
            Filter group:{' '}
            {selectedChoice.bucket === 'paid' ? (
              <strong className="text-amber-600 dark:text-amber-300">
                Paid (strictly excluded from Free)
              </strong>
            ) : (
              <strong className="text-emerald-600 dark:text-emerald-300">
                Free ({selectedChoice.bucket === 'free' ? 'no payment required' : 'ongoing free tier'})
              </strong>
            )}
          </div>

          {selectedChoice.bucket === 'paid' && (
            <label className="block space-y-1">
              <span className="font-semibold text-secondary">
                Trial Badge <span className="font-normal text-muted">(optional)</span>
              </span>
              <input
                type="text"
                value={trialBadgeInput}
                onChange={(e) => setTrialBadgeInput(e.target.value)}
                placeholder='e.g., "Free Trial", "1st Video Free", "7-Day Trial"'
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-amber-500/60 focus:outline-none"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="font-semibold text-secondary">Categories *</span>
            <div className="flex flex-wrap gap-1.5">
              {SELECTABLE_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                      active
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
                    )}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold text-secondary">Short Capabilities Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="1–2 lines explaining what this AI can do..."
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-secondary">Search Keywords / Tags (comma-separated)</span>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="e.g., video editing, reels, logo, pdf, voice, seo"
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-secondary">Official Site URL *</span>
            <input
              type="url"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 font-mono text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-secondary">
            <input
              type="checkbox"
              checked={markNew}
              onChange={(e) => setMarkNew(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-emerald-500"
            />
            Show <strong className="text-emerald-600 dark:text-emerald-400">NEW / Just Released</strong> badge on this card
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-subtle pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-subtle px-4 py-2 font-medium text-secondary hover:text-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-white transition hover:bg-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Save AI Tool
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function FreeAITools({
  tools,
  globalQuery,
  customToolIds,
  onAddTool,
  onDeleteTool,
  onInspectTool,
}: FreeAIToolsProps) {
  const [activeFilter, setActiveFilter] = useState<FreeToolFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFree, setShowFree] = useState(true);
  const [showPaid, setShowPaid] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const combinedQuery = `${searchQuery} ${globalQuery}`.trim();

  // Strict Free vs Paid filtering:
  // - Free shows ONLY 'free' and 'freemium' (strictly excludes all 'paid' and trial-only tools)
  // - Paid shows 'paid' AND trial-only tools
  const pricingFiltered = useMemo(() => {
    if (!showFree && !showPaid) return [];
    if (showFree && showPaid) return tools;
    if (showFree) {
      return tools.filter((t) => {
        const bucket = getPricingBucket(t);
        return bucket === 'free' || bucket === 'freemium';
      });
    }
    return tools.filter((t) => getPricingBucket(t) === 'paid');
  }, [tools, showFree, showPaid]);

  // Apply strict full-query AND topic search
  const topicSearched = useMemo(() => {
    if (!combinedQuery) return pricingFiltered;
    return rankToolsByTopic(pricingFiltered, combinedQuery);
  }, [pricingFiltered, combinedQuery]);

  // Counts for category pills reflect active Free/Paid toggles + search
  const filterCounts = useMemo(() => {
    const counts: Record<FreeToolFilter, number> = {
      All: topicSearched.length,
      'Just Released': topicSearched.filter(isRecentlyReleased).length,
      'Writing & Chat': topicSearched.filter((t) => t.categories.includes('Writing & Chat')).length,
      Research: topicSearched.filter((t) => t.categories.includes('Research')).length,
      Coding: topicSearched.filter((t) => t.categories.includes('Coding')).length,
      'Image & Video': topicSearched.filter((t) => t.categories.includes('Image & Video')).length,
      Audio: topicSearched.filter((t) => t.categories.includes('Audio')).length,
      Productivity: topicSearched.filter((t) => t.categories.includes('Productivity')).length,
      'Open Source': topicSearched.filter((t) => t.categories.includes('Open Source')).length,
    };
    return counts;
  }, [topicSearched]);

  const totalFreeCount = useMemo(
    () =>
      tools.filter((t) => {
        const bucket = getPricingBucket(t);
        return bucket === 'free' || bucket === 'freemium';
      }).length,
    [tools]
  );
  const totalPaidCount = useMemo(
    () => tools.filter((t) => getPricingBucket(t) === 'paid').length,
    [tools]
  );

  const displayedTools = useMemo(() => {
    const base =
      activeFilter === 'All'
        ? topicSearched
        : activeFilter === 'Just Released'
        ? topicSearched.filter(isRecentlyReleased)
        : topicSearched.filter((t) => t.categories.includes(activeFilter));

    if (combinedQuery) return base; // Preserve relevance ranking during search!
    return [...base].sort((a, b) => {
      const aNew = isRecentlyReleased(a) ? 1 : 0;
      const bNew = isRecentlyReleased(b) ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;
      return b.releaseDate.localeCompare(a.releaseDate);
    });
  }, [topicSearched, activeFilter, combinedQuery]);

  const hasFilters =
    activeFilter !== 'All' || searchQuery.trim().length > 0 || !showFree || !showPaid;

  const resetFilters = () => {
    setActiveFilter('All');
    setSearchQuery('');
    setShowFree(true);
    setShowPaid(true);
  };

  return (
    <section className="space-y-5">
      {/* Hero Directory Card */}
      <div className="surface-card space-y-4 rounded-2xl p-4 sm:p-6">
        {/* Heading + Add Button + Free/Paid Switches */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/20 to-emerald-500/20 text-sky-600 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-primary sm:text-2xl">
                Free &amp; Paid AI
              </h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Comprehensive directory of free, freemium, open-source &amp; paid AI tools by topic.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Free ON/OFF Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={showFree}
              onClick={() => setShowFree((v) => !v)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                showFree
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-300'
                  : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
              )}
            >
              <span
                className={cn(
                  'relative inline-flex h-4 w-7 items-center rounded-full transition',
                  showFree ? 'bg-emerald-500' : 'bg-slate-500/40'
                )}
              >
                <span
                  className={cn(
                    'inline-block h-3 w-3 transform rounded-full bg-white shadow transition',
                    showFree ? 'translate-x-3.5' : 'translate-x-0.5'
                  )}
                />
              </span>
              <span>Free</span>
              <span className="font-mono text-[10px] opacity-75">{totalFreeCount}</span>
            </button>

            {/* Paid ON/OFF Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={showPaid}
              onClick={() => setShowPaid((v) => !v)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                showPaid
                  ? 'border-amber-500/50 bg-amber-500/12 text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300'
                  : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
              )}
            >
              <span
                className={cn(
                  'relative inline-flex h-4 w-7 items-center rounded-full transition',
                  showPaid ? 'bg-amber-500' : 'bg-slate-500/40'
                )}
              >
                <span
                  className={cn(
                    'inline-block h-3 w-3 transform rounded-full bg-white shadow transition',
                    showPaid ? 'translate-x-3.5' : 'translate-x-0.5'
                  )}
                />
              </span>
              <CreditCard className="h-3.5 w-3.5 opacity-80" />
              <span>Paid</span>
              <span className="font-mono text-[10px] opacity-75">{totalPaidCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-sky-500/20 transition hover:bg-sky-400 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add AI Tool
            </button>
          </div>
        </div>

        {/* Hero Smart Topic Search Bar */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search any topic (e.g., "clipping", "youtube to shorts", "video editing", "logo", "PDF", "3D", "voice")...'
              className="w-full rounded-2xl border border-subtle bg-[color:var(--bg-elevated)] py-3.5 pl-12 pr-24 text-sm text-primary placeholder:text-muted shadow-inner transition focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-[15px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-secondary hover:text-primary"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick Topic Suggestion Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="mr-1 font-medium text-muted">Try topic:</span>
            {QUICK_TOPIC_SUGGESTIONS.map((topic) => {
              const active = searchQuery.toLowerCase().trim() === topic.toLowerCase();
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSearchQuery(active ? '' : topic)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 font-medium transition',
                    active
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-subtle bg-[color:var(--bg-surface)] text-secondary hover:border-strong hover:text-primary'
                  )}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Pills + Live Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_PILLS.map((pill) => {
              const active = activeFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setActiveFilter(pill)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition',
                    active
                      ? pill === 'Just Released'
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-300'
                        : 'border-sky-500/50 bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/25 dark:text-sky-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                  )}
                >
                  {pill === 'Just Released' && <Sparkles className="h-3 w-3" />}
                  <span>{pill}</span>
                  <span className="font-mono text-[10px] opacity-75">{filterCounts[pill]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted">
            <span>
              Showing <strong className="font-mono text-primary">{displayedTools.length}</strong> of{' '}
              <span className="font-mono">{tools.length}</span> AI tools
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Card Grid */}
      {displayedTools.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {displayedTools.map((tool) => {
            const showNew = isRecentlyReleased(tool);
            const isCustom = tool.custom || customToolIds.has(tool.id);
            const pricingLabel = getPricingLabel(tool);
            const desc = tool.description || tool.summary || '';
            const tagList = tool.tags?.length ? tool.tags : tool.abilities ?? [];

            return (
              <article
                key={tool.id}
                onClick={() => onInspectTool?.(tool)}
                className={cn(
                  'surface-card group flex flex-col justify-between rounded-2xl p-5 transition hover:border-sky-500/40',
                  onInspectTool && 'cursor-pointer'
                )}
              >
                <div>
                  {/* Card Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ToolBadgeIcon tool={tool} />
                      <div className="min-w-0">
                        <h3 className="font-display truncate text-base font-bold text-primary">
                          {tool.name}
                        </h3>
                        <p className="truncate text-xs text-muted">{tool.provider}</p>
                      </div>
                    </div>

                    {isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTool(tool.id);
                        }}
                        title="Remove custom tool"
                        className="shrink-0 rounded-lg border border-subtle p-1.5 text-muted transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Badges Row */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                        PRICING_STYLES[pricingLabel] ?? PRICING_STYLES[getPricingBucket(tool)]
                      )}
                    >
                      {pricingLabel === '100% Free' && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {pricingLabel}
                    </span>

                    {getPricingBucket(tool) === 'paid' && tool.trialBadge && (
                      <span
                        title="Limited trial or one-time credits only — not permanently free"
                        className="inline-flex items-center gap-1 rounded-full border border-orange-500/35 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-300"
                      >
                        <Info className="h-2.5 w-2.5" />
                        {tool.trialBadge}
                      </span>
                    )}

                    {showNew && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        NEW
                      </span>
                    )}

                    {isCustom && (
                      <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-600 dark:text-sky-300">
                        Custom
                      </span>
                    )}

                    <FrontierTierBadge tier={getToolFrontierTier(tool)} compact />

                    <span className="font-mono text-[10px] text-muted tabular-nums">
                      {formatDateShort(tool.releaseDate)}
                    </span>
                  </div>

                  {/* Short Capabilities Description */}
                  <p className="mt-3 text-xs leading-relaxed text-secondary">
                    {desc}
                  </p>

                  {/* Clickable Topic Keyword Tags */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {tagList.slice(0, 6).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSearchQuery(tag);
                        }}
                        title={`Search tools for "${tag}"`}
                        className="rounded-md border border-subtle bg-[color:var(--bg-elevated)] px-2 py-0.5 text-[10.5px] font-medium text-primary transition hover:border-sky-500/45 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Footer Action */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-subtle pt-3.5">
                  <div className="flex flex-wrap gap-1.5">
                    {tool.categories.slice(0, 2).map((cat) => (
                      <span key={cat} className="text-[10px] font-medium text-muted">
                        #{cat.replace(/\s*&\s*/g, '/')}
                      </span>
                    ))}
                  </div>
                  <a
                    href={tool.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500 hover:text-white dark:text-sky-300 dark:hover:text-slate-950"
                  >
                    Open Official Site ↗
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="surface-card rounded-2xl py-14 text-center text-sm text-muted">
          {!showFree && !showPaid ? (
            <>
              Both <strong>Free</strong> and <strong>Paid</strong> toggles are turned off.{' '}
              <button
                type="button"
                onClick={() => {
                  setShowFree(true);
                  setShowPaid(true);
                }}
                className="font-semibold text-sky-600 underline dark:text-sky-400"
              >
                Turn Free &amp; Paid back on
              </button>
            </>
          ) : combinedQuery ? (
            <>
              No exact tools found for &lsquo;{combinedQuery}&rsquo;. Try fewer words.{' '}
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold text-sky-600 underline dark:text-sky-400"
              >
                Reset search &amp; filters
              </button>
            </>
          ) : (
            <>
              No AI tools match &ldquo;{activeFilter}&rdquo;.{' '}
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold text-sky-600 underline dark:text-sky-400"
              >
                Reset search &amp; filters
              </button>
            </>
          )}
        </div>
      )}

      <AddAIToolModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={onAddTool}
      />
    </section>
  );
}
