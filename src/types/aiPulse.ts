export type LicenseCategory = 'Proprietary' | 'Open';

export type PricingTier = 'Free' | 'Ultra-Low' | 'Budget' | 'Mid' | 'Frontier' | 'Enterprise';

export type UpdateCategory =
  | 'Reasoning'
  | 'Coding'
  | 'Search'
  | 'Multimodal'
  | 'Agents'
  | 'Pricing';

export type Modality = 'Text' | 'Vision' | 'Audio' | 'Video' | 'Search' | 'Code' | 'Edge';

export type DataConfidence = 'verified' | 'estimated';

export type ProviderId =
  | 'openai'
  | 'google'
  | 'anthropic'
  | 'perplexity'
  | 'meta'
  | 'deepseek'
  | 'xai'
  | 'mistral'
  | 'qwen'
  | 'moonshot'
  | 'zhipu'
  | 'cohere'
  | 'amazon'
  | 'microsoft'
  | 'nvidia'
  | 'minimax'
  | '01ai'
  | 'runway'
  | 'midjourney'
  | 'bfl'
  | 'elevenlabs'
  | 'suno'
  | 'kling'
  | 'luma';

export interface AIModel {
  id: string;
  name: string;
  apiId: string;
  provider: string;
  providerId: ProviderId | (string & {});
  providerDomain?: string; // Official lab domain for 3-layer <ToolLogo /> favicon fallback
  autoDiscovered?: boolean; // Set true for models auto-added by New AI Radar
  family: string;
  releaseDate: string; // Official announcement / launch date (YYYY-MM-DD), empty if unverified
  releaseTimestamp?: string; // Optional verified official launch UTC ISO timestamp (e.g. 2026-12-22T09:00:00Z)
  releaseDateVerified?: boolean; // True ONLY when releaseDate comes from a verified official launch source
  pricingUpdatedAt?: string; // Third-party aggregator listing / pricing update date (YYYY-MM-DD)
  lastSyncedAt?: string; // When AI Pulse last fetched live API metadata (ISO timestamp)
  intelligenceIndex: number | null; // Artificial Analysis Intelligence Index v5.1 (0-100 scale)
  arenaElo: number | null; // Chatbot Arena / OpenLM Elo rating
  codingScore: number | null; // Coding composite (0-100, e.g., SWE / Terminal-Bench normalized)
  codingBenchmarkLabel: string;
  visionScore: number | null; // Multimodal/Vision composite (0-100) or null if text-only
  visionBenchmarkLabel: string;
  contextWindow: number; // Max context tokens
  maxOutputTokens: number;
  ttftSeconds: number; // Time to first token (seconds)
  throughputTps: number; // Output tokens per second
  pricingTier: PricingTier;
  inputPricePer1M: number; // USD per 1M input tokens
  outputPricePer1M: number; // USD per 1M output tokens
  cachedInputPricePer1M: number | null;
  pricingNote?: string;
  licenseType: LicenseCategory;
  licenseName: string; // e.g., Commercial, MIT, Apache 2.0, Meta Community License
  parameters?: string; // e.g., 1.6T MoE, 35B-A3B, E4B, Undisclosed
  modalities: Modality[];
  bestFor: string[]; // Short tags
  strengths: string[];
  limitations: string[];
  sourceTag: string;
  confidence: DataConfidence;
  lastVerified: string; // YYYY-MM-DD
  officialUrl: string;
  liveSynced?: boolean;
}

export interface ChangelogUpdate {
  id: string;
  title: string;
  provider: string;
  providerId: ProviderId | (string & {});
  categories: UpdateCategory[];
  date: string; // YYYY-MM-DD
  releaseTimestamp?: string; // Optional verified official launch UTC ISO timestamp
  impact: 'Major' | 'Standard' | 'Price Drop';
  summary: string;
  affectedModels: string[];
  metricBadge?: string;
  officialUrl: string;
  sourceTag: string;
  liveSynced?: boolean;
}

export interface CapabilityProfile {
  id: string;
  title: string;
  shortLabel: string;
  tagline: string;
  description: string;
  icon: 'search' | 'code' | 'layers' | 'image' | 'mic' | 'coins' | 'cpu' | 'brain';
  accent: string;
  topPickId: string;
  runnerUpId: string;
  bestValueId: string;
  bestOpenId: string;
  sampleTask: {
    label: string;
    inputTokens: number;
    outputTokens: number;
  };
  tip: string;
  scoresByModel: Record<string, number | undefined>; // 1..100 fit score for matrix heatmap
}

export interface IngestionSource {
  id: string;
  name: string;
  provider: string;
  type: 'rss' | 'changelog' | 'api' | 'leaderboard';
  url: string;
  cadence: string;
  parserStrategy: string;
  enabled: boolean;
  lastRun: string | null;
  lastStatus: 'stubbed' | 'ok' | 'warning' | 'error';
  sampleItemsDetected: number;
  httpStatus?: number | null;
  durationMs?: number;
  error?: string | null;
}

export interface LivePricePatch {
  id: string;
  contextWindow: number;
  maxOutputTokens: number;
  inputPricePer1M: number;
  outputPricePer1M: number;
  cachedInputPricePer1M: number | null;
  pricingTier: PricingTier;
  lastVerified: string;
  liveSynced: boolean;
}

export interface LiveSyncSummary {
  sourcesOk: number;
  sourcesFailed: number;
  openRouterCatalog: number;
  patchedSeedModels: number;
  discoveredNewModels: number;
  newlyAddedModels?: number;
  newlyAddedNames?: string[];
  liveUpdatesCount: number;
}

export interface LiveSyncPayload {
  serverMode: 'client-live' | 'offline';
  enabled: boolean;
  intervalMinutes: number;
  syncing: boolean;
  lastError: string | null;
  lastSyncAt: string | null;
  lastSyncedAt?: string | null;
  nextSyncAt: string | null;
  summary: LiveSyncSummary | null;
  sourceStatuses: IngestionSource[];
  pricePatches?: LivePricePatch[];
  newModels?: AIModel[];
  updates?: ChangelogUpdate[];
}

export type FreeToolCategory =
  | 'Writing & Chat'
  | 'Research'
  | 'Coding'
  | 'Image & Video'
  | 'Audio'
  | 'Productivity'
  | 'Open Source';

export type FreeToolFilter = 'All' | 'Just Released' | FreeToolCategory;

export type PricingBucket = 'free' | 'freemium' | 'paid';

export type FreeTierStatus =
  | PricingBucket
  | '100% Free'
  | 'Free Tier'
  | 'Open Source'
  | 'Freemium'
  | 'Paid'
  | 'Free Credits';

export interface FreeTool {
  id: string;
  name: string;
  provider: string;
  providerId?: ProviderId; // Matches vector logo when available
  pricingType: PricingBucket;
  pricingLabel?: string; // Display badge text e.g. "100% Free", "Open Source", "Freemium", "Paid"
  trialBadge?: string; // Subtle badge for paid/trial-only tools e.g. "1st Video Free", "Free Trial"
  freeStatus?: FreeTierStatus; // Backwards compat for older saved custom items
  isFree: boolean;
  isPaid: boolean;
  category: FreeToolCategory;
  categories: FreeToolCategory[];
  description: string;
  summary?: string; // Backwards compat
  tags: string[];
  abilities?: string[]; // Backwards compat
  releaseDate: string; // Official announcement / launch date (YYYY-MM-DD), empty if unverified
  releaseTimestamp?: string; // Optional verified official launch UTC ISO timestamp (e.g. 2026-12-22T09:00:00Z)
  releaseDateVerified?: boolean; // True ONLY when releaseDate comes from a verified official launch source
  pricingUpdatedAt?: string; // Third-party aggregator listing / pricing update date (YYYY-MM-DD)
  lastSyncedAt?: string; // When AI Pulse last fetched live API metadata (ISO timestamp)
  isNew?: boolean;
  officialUrl: string;
  custom?: boolean; // Set true for user-added tools
}

export interface DatasetState {
  models: AIModel[];
  updates: ChangelogUpdate[];
  freeTools: FreeTool[];
  bookmarkedUpdateIds: string[];
  importedModelIds: string[];
  importedUpdateIds: string[];
  customFreeToolIds: string[];
  lastUpdatedAt: string;
  storageMode: 'local' | 'supabase';
}

export interface ValidationIssue {
  row: number;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ParsedImportResult<T> {
  items: T[];
  issues: ValidationIssue[];
  newCount: number;
  updateCount: number;
}
