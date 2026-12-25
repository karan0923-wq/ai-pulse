import type { AIModel, PricingTier } from '../types/aiPulse';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatContext(tokens: number): string {
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return m % 1 === 0 ? `${m}M` : `${Number(m.toFixed(2))}M`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}K`;
  }
  return `${tokens}`;
}

export function formatPrice(usd: number): string {
  if (usd === 0) return '$0.00';
  if (usd < 0.1) return `$${usd.toFixed(3).replace(/0$/, '')}`;
  if (usd < 1) return `$${usd.toFixed(2)}`;
  if (Number.isInteger(usd)) return `$${usd.toFixed(2)}`;
  return `$${usd.toFixed(2)}`;
}

/** Standard 3:1 input:output blended price per 1M tokens (Artificial Analysis style) */
export function getBlendedPrice(model: Pick<AIModel, 'inputPricePer1M' | 'outputPricePer1M'>): number {
  return (model.inputPricePer1M * 3 + model.outputPricePer1M) / 4;
}

export function estimateTaskCost(
  model: Pick<AIModel, 'inputPricePer1M' | 'outputPricePer1M'>,
  inputTokens: number,
  outputTokens: number
): number {
  return (
    (inputTokens / 1_000_000) * model.inputPricePer1M +
    (outputTokens / 1_000_000) * model.outputPricePer1M
  );
}

export function formatUsdShort(usd: number): string {
  if (usd === 0) return 'Free';
  if (usd < 0.001) return `<$0.001`;
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  if (usd < 100) return `$${usd.toFixed(2)}`;
  return `$${Math.round(usd).toLocaleString()}`;
}

export function formatLatency(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  return `${seconds.toFixed(2)}s`;
}

export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getPricingTierStyle(tier: PricingTier): string {
  switch (tier) {
    case 'Free':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
    case 'Ultra-Low':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case 'Budget':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case 'Mid':
      return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30';
    case 'Frontier':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'Enterprise':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function daysAgoFrom(referenceIso: string, targetIso: string): number {
  const ref = new Date(`${referenceIso}T00:00:00Z`).getTime();
  const target = new Date(`${targetIso}T00:00:00Z`).getTime();
  return Math.round((ref - target) / 86_400_000);
}
