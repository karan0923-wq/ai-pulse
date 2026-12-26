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

export function getTodayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Validates that a string is a real, non-future YYYY-MM-DD release date.
 * Rejects missing values, placeholders, "null", invalid calendar dates, and future dates.
 */
export function isValidVerifiedReleaseDate(
  raw: string | null | undefined,
  maxUtcDate: string = getTodayUtcIso()
): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (y < 2015 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return false;
  }
  return trimmed <= maxUtcDate;
}

/**
 * Parses a Unix timestamp in seconds (e.g., OpenRouter `item.created`) into a verified
 * UTC YYYY-MM-DD string. Returns null if missing, invalid, or in the future.
 */
export function parseVerifiedUnixTimestampToIso(
  unixSeconds: unknown,
  maxUtcDate: string = getTodayUtcIso()
): string | null {
  const num = Number(unixSeconds);
  if (!Number.isFinite(num) || num <= 0) return null;
  const dt = new Date(num * 1000);
  if (Number.isNaN(dt.getTime())) return null;
  const iso = dt.toISOString().slice(0, 10);
  return isValidVerifiedReleaseDate(iso, maxUtcDate) ? iso : null;
}

export function formatDateShort(isoDate: string | null | undefined): string {
  if (!isoDate || typeof isoDate !== 'string') return '—';
  const trimmed = isoDate.trim().slice(0, 10);
  const parts = trimmed.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return trimmed || '—';
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function isValidVerifiedReleaseTimestamp(raw: string | null | undefined): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  // Must contain explicit time component (HH:MM) so date-only strings never display fake 12:00 AM
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) return false;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return false;
  if (ms < Date.UTC(2015, 0, 1)) return false;
  return ms <= Date.now();
}

/**
 * Formats an official release date (and exact local time ONLY when a verified UTC timestamp exists).
 * Never shows fake 12:00 AM or crawler/sync timestamps.
 */
export function formatReleaseDateTime(
  dateIso: string | null | undefined,
  timestampIso?: string | null
): string {
  if (isValidVerifiedReleaseTimestamp(timestampIso)) {
    const dt = new Date(timestampIso);
    const datePart = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const timePart = dt.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
    return `${datePart} · ${timePart}`;
  }
  return formatDateShort(dateIso);
}

/**
 * Numeric sort key for models/updates (newest first), preferring verified releaseTimestamp.
 */
export function getReleaseSortKey(
  dateIso: string | null | undefined,
  timestampIso?: string | null
): number {
  if (isValidVerifiedReleaseTimestamp(timestampIso)) {
    return Date.parse(timestampIso);
  }
  if (isValidVerifiedReleaseDate(dateIso)) {
    return Date.parse(`${dateIso.trim().slice(0, 10)}T00:00:00Z`);
  }
  return 0;
}

export function formatSyncTimestampShort(isoTimestamp: string | null | undefined): string | null {
  if (!isoTimestamp) return null;
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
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
