import seedDirectory from '../data/aiDirectory.json';
import seedModels from '../data/models.json';
import seedUpdates from '../data/updates.json';
import type { AIModel, ChangelogUpdate, DatasetState, FreeTool, PricingBucket } from '../types/aiPulse';
import { isSupabaseConfigured } from './supabase';

const STORAGE_KEY = 'ai-pulse:dataset:v2';
const LEGACY_STORAGE_KEY = 'ai-pulse:dataset:v1';
const THEME_KEY = 'ai-pulse:theme:v1';

interface PersistedPayload {
  models: AIModel[];
  updates: ChangelogUpdate[];
  freeTools: FreeTool[];
  bookmarkedUpdateIds: string[];
  importedModelIds: string[];
  importedUpdateIds: string[];
  customFreeToolIds: string[];
  lastUpdatedAt: string;
}

export function getSeedModels(): AIModel[] {
  return seedModels as AIModel[];
}

export function getSeedUpdates(): ChangelogUpdate[] {
  return seedUpdates as ChangelogUpdate[];
}

export function getSeedFreeTools(): FreeTool[] {
  return seedDirectory as FreeTool[];
}

function normalizePricingBucket(
  rawType?: string,
  legacyStatus?: string
): { pricingType: PricingBucket; pricingLabel: string; trialBadge?: string } {
  const value = (rawType ?? legacyStatus ?? 'freemium').trim();
  const lower = value.toLowerCase();
  if (lower === 'free' || lower === '100% free' || lower === 'open source') {
    return {
      pricingType: 'free',
      pricingLabel: lower === 'open source' ? 'Open Source' : '100% Free',
    };
  }
  if (lower === 'paid' || lower === 'free credits') {
    return {
      pricingType: 'paid',
      pricingLabel: 'Paid',
      trialBadge: lower === 'free credits' ? 'Free Trial' : undefined,
    };
  }
  return {
    pricingType: 'freemium',
    pricingLabel: lower === 'free tier' ? 'Free Tier' : 'Freemium',
  };
}

function normalizeCustomTool(raw: Partial<FreeTool>): FreeTool | null {
  if (!raw.id || !raw.name || !raw.provider || !raw.officialUrl) return null;
  const normalized = normalizePricingBucket(raw.pricingType, raw.freeStatus);
  const pricingType = normalized.pricingType;
  const pricingLabel = raw.pricingLabel ?? normalized.pricingLabel;
  const trialBadge = raw.trialBadge ?? normalized.trialBadge;
  const categories =
    Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories
      : raw.category
      ? [raw.category]
      : (['Writing & Chat'] as FreeTool['categories']);
  // Strictly align booleans: Free shows free + freemium ONLY; Paid shows paid + trial-only
  const isFree = pricingType !== 'paid';
  const isPaid = pricingType === 'paid';
  return {
    id: raw.id,
    name: raw.name,
    provider: raw.provider,
    providerId: raw.providerId,
    pricingType,
    pricingLabel,
    ...(trialBadge ? { trialBadge } : {}),
    isFree,
    isPaid,
    category: raw.category ?? categories[0],
    categories,
    description: raw.description ?? raw.summary ?? '',
    tags: Array.isArray(raw.tags) ? raw.tags : Array.isArray(raw.abilities) ? raw.abilities : [],
    releaseDate: raw.releaseDate ?? '2026-12-20',
    isNew: raw.isNew,
    officialUrl: raw.officialUrl,
    custom: true,
  };
}

export function loadInitialDataset(): DatasetState {
  const seedTools = getSeedFreeTools();
  const defaultState: DatasetState = {
    models: getSeedModels(),
    updates: getSeedUpdates(),
    freeTools: seedTools,
    bookmarkedUpdateIds: [],
    importedModelIds: [],
    importedUpdateIds: [],
    customFreeToolIds: [],
    lastUpdatedAt: '2026-12-20T09:54:00+05:30',
    storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<PersistedPayload>;
    const customIds = Array.isArray(parsed.customFreeToolIds) ? parsed.customFreeToolIds : [];
    const customIdSet = new Set(customIds);
    const preservedCustoms = Array.isArray(parsed.freeTools)
      ? parsed.freeTools
          .filter((t) => t.custom || customIdSet.has(t.id))
          .map(normalizeCustomTool)
          .filter((t): t is FreeTool => Boolean(t))
      : [];

    const importedModelIds = Array.isArray(parsed.importedModelIds) ? parsed.importedModelIds : [];
    const importedModelIdSet = new Set(importedModelIds);
    const preservedImportedModels = Array.isArray(parsed.models)
      ? parsed.models.filter((m) => importedModelIdSet.has(m.id))
      : [];

    const importedUpdateIds = Array.isArray(parsed.importedUpdateIds) ? parsed.importedUpdateIds : [];
    const importedUpdateIdSet = new Set(importedUpdateIds);
    const preservedImportedUpdates = Array.isArray(parsed.updates)
      ? parsed.updates.filter((u) => importedUpdateIdSet.has(u.id))
      : [];

    return {
      // Always include the latest curated seed catalog + preserve any user-imported models/updates
      models: mergeById(defaultState.models, preservedImportedModels),
      updates: mergeById(defaultState.updates, preservedImportedUpdates),
      // Always show full latest seed directory + any custom user-added entries on top
      freeTools: [...preservedCustoms, ...seedTools],
      bookmarkedUpdateIds: Array.isArray(parsed.bookmarkedUpdateIds) ? parsed.bookmarkedUpdateIds : [],
      importedModelIds,
      importedUpdateIds,
      customFreeToolIds: preservedCustoms.map((t) => t.id),
      lastUpdatedAt: typeof parsed.lastUpdatedAt === 'string' ? parsed.lastUpdatedAt : defaultState.lastUpdatedAt,
      storageMode: defaultState.storageMode,
    };
  } catch {
    return defaultState;
  }
}

export function saveDataset(state: DatasetState): void {
  try {
    const payload: PersistedPayload = {
      models: state.models,
      updates: state.updates,
      // Persist only custom tools so future seed directory expansions load automatically
      freeTools: state.freeTools.filter(
        (t) => t.custom || state.customFreeToolIds.includes(t.id)
      ),
      bookmarkedUpdateIds: state.bookmarkedUpdateIds,
      importedModelIds: state.importedModelIds,
      importedUpdateIds: state.importedUpdateIds,
      customFreeToolIds: state.customFreeToolIds,
      lastUpdatedAt: state.lastUpdatedAt,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearPersistedDataset(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore
  }
  return 'dark';
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  existing.forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}
