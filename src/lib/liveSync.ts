import type {
  AIModel,
  ChangelogUpdate,
  IngestionSource,
  LivePricePatch,
  LiveSyncPayload,
  PricingTier,
  ProviderId,
  UpdateCategory,
} from '../types/aiPulse';

export const LIVE_SYNC_CACHE_KEY = 'ai_pulse_live_sync_cache_v1';
export const LIVE_SYNC_CONFIG_KEY = 'ai_pulse_live_sync_config_v1';
export const DISCOVERED_MODELS_KEY = 'ai_pulse_discovered_models_v1';

// Official lab announcement / launch dates take strict precedence over third-party
// aggregator listing/pricing update timestamps (e.g., OpenRouter `created`).
const OFFICIAL_RELEASE_DATE_OVERRIDES: Record<string, string> = {
  'moonshotai/kimi-k3.2-flash': '2026-12-22',
  'kimi-k3.2-flash': '2026-12-22',
  'live-or-moonshotai-kimi-k3-2-flash': '2026-12-22',
  'kimi k3.2 flash': '2026-12-22',
};

function getOfficialReleaseDateOverride(
  ...keys: Array<string | null | undefined>
): string | null {
  for (const key of keys) {
    if (!key) continue;
    const normalized = key.trim().toLowerCase();
    if (OFFICIAL_RELEASE_DATE_OVERRIDES[normalized]) {
      return OFFICIAL_RELEASE_DATE_OVERRIDES[normalized];
    }
  }
  return null;
}

export interface ClientSyncConfig {
  enabled: boolean;
  intervalMinutes: number;
}

const DEFAULT_CONFIG: ClientSyncConfig = {
  enabled: true,
  intervalMinutes: 15,
};

export const CLIENT_LIVE_SOURCES: IngestionSource[] = [
  {
    id: 'src-openrouter-models',
    name: 'OpenRouter Live Models & Pricing API',
    provider: 'Multi-Lab',
    type: 'api',
    url: 'https://openrouter.ai/api/v1/models',
    cadence: 'Every 15 min',
    parserStrategy: 'openrouter-json',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-openai-rss',
    name: 'OpenAI News Official RSS',
    provider: 'OpenAI',
    type: 'rss',
    url: 'https://openai.com/news/rss.xml',
    cadence: 'Every 15 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-claude-code-atom',
    name: 'Anthropic Claude Code Releases',
    provider: 'Anthropic',
    type: 'rss',
    url: 'https://github.com/anthropics/claude-code/releases.atom',
    cadence: 'Every 15 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-google-ai-rss',
    name: 'Google AI Blog Official RSS',
    provider: 'Google',
    type: 'rss',
    url: 'https://blog.google/technology/ai/rss/',
    cadence: 'Every 15 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-deepmind-rss',
    name: 'Google DeepMind Blog RSS',
    provider: 'Google',
    type: 'rss',
    url: 'https://deepmind.google/blog/rss.xml',
    cadence: 'Every 15 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-huggingface-rss',
    name: 'Hugging Face Open-Weights Blog',
    provider: 'Multi-Lab',
    type: 'rss',
    url: 'https://huggingface.co/blog/feed.xml',
    cadence: 'Every 15 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-gemini-sdk-atom',
    name: 'Google Gemini JS SDK Releases',
    provider: 'Google',
    type: 'rss',
    url: 'https://github.com/google-gemini/generative-ai-js/releases.atom',
    cadence: 'Every 30 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-mistral-sdk-atom',
    name: 'Mistral AI TypeScript SDK Releases',
    provider: 'Mistral AI',
    type: 'rss',
    url: 'https://github.com/mistralai/client-ts/releases.atom',
    cadence: 'Every 30 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
  {
    id: 'src-ollama-atom',
    name: 'Ollama Local Runtime Releases',
    provider: 'Meta / Muse',
    type: 'rss',
    url: 'https://github.com/ollama/ollama/releases.atom',
    cadence: 'Every 30 min',
    parserStrategy: 'rss-json-bridge',
    enabled: true,
    lastRun: null,
    lastStatus: 'stubbed',
    sampleItemsDetected: 0,
  },
];

const TRACKED_OR_PREFIXES: Record<
  string,
  { provider: string; providerId: ProviderId | (string & {}); domain: string; open: boolean }
> = {
  openai: { provider: 'OpenAI', providerId: 'openai', domain: 'openai.com', open: false },
  anthropic: { provider: 'Anthropic', providerId: 'anthropic', domain: 'anthropic.com', open: false },
  google: { provider: 'Google', providerId: 'google', domain: 'ai.google.dev', open: false },
  deepseek: { provider: 'DeepSeek', providerId: 'deepseek', domain: 'deepseek.com', open: true },
  'meta-llama': { provider: 'Meta / Muse', providerId: 'meta', domain: 'ai.meta.com', open: true },
  meta: { provider: 'Meta / Muse', providerId: 'meta', domain: 'ai.meta.com', open: false },
  'x-ai': { provider: 'xAI', providerId: 'xai', domain: 'x.ai', open: false },
  mistralai: { provider: 'Mistral AI', providerId: 'mistral', domain: 'mistral.ai', open: false },
  qwen: { provider: 'Alibaba Qwen', providerId: 'qwen', domain: 'qwenlm.github.io', open: true },
  perplexity: { provider: 'Perplexity', providerId: 'perplexity', domain: 'perplexity.ai', open: false },
  moonshotai: { provider: 'Moonshot AI', providerId: 'moonshot', domain: 'moonshot.ai', open: true },
  'z-ai': { provider: 'Zhipu AI', providerId: 'zhipu', domain: 'bigmodel.cn', open: true },
  cohere: { provider: 'Cohere', providerId: 'cohere', domain: 'cohere.com', open: false },
  amazon: { provider: 'Amazon', providerId: 'amazon', domain: 'aws.amazon.com', open: false },
  microsoft: { provider: 'Microsoft', providerId: 'microsoft', domain: 'microsoft.com', open: true },
  nvidia: { provider: 'NVIDIA', providerId: 'nvidia', domain: 'nvidia.com', open: true },
  minimax: { provider: 'MiniMax', providerId: 'minimax', domain: 'minimax.io', open: true },
  '01-ai': { provider: '01.AI', providerId: '01ai', domain: 'lingyiwanwu.com', open: true },
  // Emerging global major labs auto-monitored by New AI Radar (3-layer <ToolLogo /> handles favicons/monograms)
  bytedance: { provider: 'ByteDance Seed', providerId: 'bytedance', domain: 'seed.bytedance.com', open: true },
  tencent: { provider: 'Tencent Hunyuan', providerId: 'tencent', domain: 'hunyuan.tencent.com', open: true },
  baichuan: { provider: 'Baichuan AI', providerId: 'baichuan', domain: 'baichuan-ai.com', open: true },
  ai21: { provider: 'AI21 Labs', providerId: 'ai21', domain: 'ai21.com', open: false },
  inflection: { provider: 'Inflection AI', providerId: 'inflection', domain: 'inflection.ai', open: false },
  rekaai: { provider: 'Reka AI', providerId: 'rekaai', domain: 'reka.ai', open: false },
  stepfun: { provider: 'StepFun', providerId: 'stepfun', domain: 'stepfun.com', open: true },
  nousresearch: { provider: 'Nous Research', providerId: 'nousresearch', domain: 'nousresearch.com', open: true },
  allenai: { provider: 'AllenAI', providerId: 'allenai', domain: 'allenai.org', open: true },
  writer: { provider: 'Writer', providerId: 'writer', domain: 'writer.com', open: false },
  inception: { provider: 'Inception Labs', providerId: 'inception', domain: 'inceptionlabs.ai', open: false },
  'arcee-ai': { provider: 'Arcee AI', providerId: 'arcee-ai', domain: 'arcee.ai', open: true },
  liquid: { provider: 'Liquid AI', providerId: 'liquid', domain: 'liquid.ai', open: false },
  snowflake: { provider: 'Snowflake', providerId: 'snowflake', domain: 'snowflake.com', open: true },
  'ibm-granite': { provider: 'IBM Granite', providerId: 'ibm-granite', domain: 'ibm.com', open: true },
  upstage: { provider: 'Upstage', providerId: 'upstage', domain: 'upstage.ai', open: false },
  'sakana-ai': { provider: 'Sakana AI', providerId: 'sakana-ai', domain: 'sakana.ai', open: true },
};

export function loadDiscoveredModels(): AIModel[] {
  try {
    const raw = localStorage.getItem(DISCOVERED_MODELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AIModel[]) : [];
  } catch {
    return [];
  }
}

export function saveDiscoveredModels(models: AIModel[]): void {
  try {
    localStorage.setItem(DISCOVERED_MODELS_KEY, JSON.stringify(models));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDiscoveredModels(): void {
  try {
    localStorage.removeItem(DISCOVERED_MODELS_KEY);
  } catch {
    // Ignore
  }
}

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

function decodeEntities(str: string): string {
  return String(str ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtml(str: string): string {
  return decodeEntities(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Fast deterministic non-crypto hash for client-side deduplication IDs
function hashId(provider: string, title: string, date: string): string {
  const input = `${provider}|${title}|${date}`.toLowerCase().trim();
  let h1 = 2166136261;
  let h2 = 5381;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2, 33) ^ ch;
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).slice(0, 6)}`;
}

function toIsoDate(dateStr?: string): string {
  if (!dateStr) return new Date().toISOString().slice(0, 10);
  // Handle rss2json "YYYY-MM-DD HH:MM:SS" cleanly in browsers/Safari
  const normalized = dateStr.includes(' ') && !dateStr.includes('T')
    ? dateStr.replace(' ', 'T') + 'Z'
    : dateStr;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function formatTimeShort(iso: string | null): string {
  if (!iso) return 'earlier';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'earlier';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function inferCategories(text: string): UpdateCategory[] {
  const t = text.toLowerCase();
  const cats = new Set<UpdateCategory>();
  if (/reason|think|math|hle|research|science|benchmark|eval|frontier/.test(t)) cats.add('Reasoning');
  if (/code|codex|sdk|cli|developer|github|pull request|refactor|swe|terminal|mcp|api/.test(t)) cats.add('Coding');
  if (/search|web|citation|browse|ground/.test(t)) cats.add('Search');
  if (/vision|video|audio|voice|image|multimodal|speech|music|banana|screen/.test(t)) cats.add('Multimodal');
  if (/agent|autonomous|workflow|tool|browser|computer|oversight/.test(t)) cats.add('Agents');
  if (/pric|cost|discount|cheap|cache|tier|free|rate|billing|token/.test(t)) cats.add('Pricing');
  if (cats.size === 0) cats.add('Agents');
  return Array.from(cats);
}

function inferProvider(text: string, fallbackProvider: string): { provider: string; providerId: ProviderId } {
  const lower = `${fallbackProvider} ${text}`.toLowerCase();
  if (lower.includes('openai') || lower.includes('chatgpt') || lower.includes('codex'))
    return { provider: 'OpenAI', providerId: 'openai' };
  if (lower.includes('anthropic') || lower.includes('claude'))
    return { provider: 'Anthropic', providerId: 'anthropic' };
  if (lower.includes('google') || lower.includes('gemini') || lower.includes('deepmind') || lower.includes('gemma'))
    return { provider: 'Google', providerId: 'google' };
  if (lower.includes('perplexity') || lower.includes('sonar'))
    return { provider: 'Perplexity', providerId: 'perplexity' };
  if (lower.includes('meta') || lower.includes('llama') || lower.includes('muse') || lower.includes('ollama'))
    return { provider: 'Meta / Muse', providerId: 'meta' };
  if (lower.includes('deepseek')) return { provider: 'DeepSeek', providerId: 'deepseek' };
  if (lower.includes('mistral')) return { provider: 'Mistral AI', providerId: 'mistral' };
  if (lower.includes('qwen') || lower.includes('alibaba'))
    return { provider: 'Alibaba Qwen', providerId: 'qwen' };
  if (lower.includes('xai') || lower.includes('grok')) return { provider: 'xAI', providerId: 'xai' };
  if (lower.includes('moonshot') || lower.includes('kimi'))
    return { provider: 'Moonshot AI', providerId: 'moonshot' };
  if (lower.includes('zhipu') || lower.includes('glm')) return { provider: 'Zhipu AI', providerId: 'zhipu' };
  if (lower.includes('cohere')) return { provider: 'Cohere', providerId: 'cohere' };
  if (lower.includes('amazon') || lower.includes('nova')) return { provider: 'Amazon', providerId: 'amazon' };
  if (lower.includes('microsoft') || lower.includes('phi')) return { provider: 'Microsoft', providerId: 'microsoft' };
  if (lower.includes('nvidia') || lower.includes('nemotron')) return { provider: 'NVIDIA', providerId: 'nvidia' };
  if (lower.includes('minimax') || lower.includes('hailuo')) return { provider: 'MiniMax', providerId: 'minimax' };
  return { provider: 'OpenAI', providerId: 'openai' };
}

function inferPricingTier(inputPer1M: number, outputPer1M: number): PricingTier {
  if (inputPer1M === 0 && outputPer1M === 0) return 'Free';
  const blended = (inputPer1M * 3 + outputPer1M) / 4;
  if (blended < 0.5) return 'Ultra-Low';
  if (blended < 1.8) return 'Budget';
  if (blended < 5.5) return 'Mid';
  return 'Frontier';
}

function roundPrice(num: number): number {
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num < 0.1) return Number(num.toFixed(4));
  return Number(num.toFixed(3));
}

function formatUpdateEntry(
  source: IngestionSource,
  rawTitle: string,
  link: string,
  rawDesc: string,
  rawDate: string
): ChangelogUpdate | null {
  const titleText = stripHtml(rawTitle);
  if (!titleText) return null;

  const date = toIsoDate(rawDate);
  const desc = stripHtml(rawDesc);
  const isAtomRepo = source.id.endsWith('-atom');

  const prefix =
    source.id === 'src-claude-code-atom'
      ? `Claude Code ${titleText}`
      : source.id === 'src-ollama-atom'
      ? `Ollama ${titleText}`
      : source.id === 'src-gemini-sdk-atom'
      ? `Gemini JS SDK ${titleText}`
      : source.id === 'src-mistral-sdk-atom'
      ? `Mistral TS SDK ${titleText}`
      : source.id === 'src-huggingface-rss'
      ? `[Open Ecosystem] ${titleText}`
      : titleText;

  const resolvedProvider =
    source.provider !== 'Multi-Lab'
      ? inferProvider(source.provider, source.provider)
      : inferProvider(`${titleText} ${desc}`, 'DeepSeek');

  const summary = desc
    ? desc.length > 250
      ? `${desc.slice(0, 247).trim()}...`
      : desc
    : `Published via ${source.name}.`;

  const categories = inferCategories(`${prefix} ${desc}`);
  const impact: ChangelogUpdate['impact'] = isAtomRepo
    ? 'Standard'
    : /launch|introduc|announc|releas|new model|gpt-|gemini|claude|deepseek|qwen|mistral/i.test(titleText)
    ? 'Major'
    : /pric|discount|cost|free|cache/i.test(titleText)
    ? 'Price Drop'
    : 'Standard';

  const affectedModels =
    source.id === 'src-claude-code-atom'
      ? ['Claude Opus 5.5', 'Claude Sonnet 5.5']
      : source.id === 'src-gemini-sdk-atom'
      ? ['Gemini 4 Carbon (High)', 'Gemini 4 Neon (Xhigh)']
      : source.id === 'src-mistral-sdk-atom'
      ? ['Mistral Large 4', 'Mistral Small 4']
      : source.id === 'src-ollama-atom'
      ? ['Llama 4 Maverick', 'Qwen4-35B-A3B']
      : [];

  return {
    id: `live-${hashId(source.id, titleText, date)}`,
    title: prefix,
    provider: resolvedProvider.provider,
    providerId: resolvedProvider.providerId,
    categories,
    date,
    impact,
    summary,
    affectedModels,
    metricBadge: isAtomRepo ? titleText.slice(0, 20) : 'Live RSS',
    officialUrl: link || source.url,
    sourceTag: source.name,
    liveSynced: true,
  };
}

function fetchWithTimeout(url: string, timeoutMs: number, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(id));
}

function extractXmlTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function extractAtomLink(block: string): string {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt) return decodeEntities(alt[1]).trim();
  const any = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return any ? decodeEntities(any[1]).trim() : '';
}

function parseXmlFeedFallback(xml: string, source: IngestionSource, maxItems: number): ChangelogUpdate[] {
  const isAtom = /<entry\b/i.test(xml);
  const blocks = isAtom
    ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []
    : xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const results: ChangelogUpdate[] = [];
  for (const block of blocks.slice(0, maxItems)) {
    const title = extractXmlTag(block, 'title');
    const link = isAtom ? extractAtomLink(block) : stripHtml(extractXmlTag(block, 'link'));
    const desc = isAtom
      ? extractXmlTag(block, 'content') || extractXmlTag(block, 'summary')
      : extractXmlTag(block, 'description') || extractXmlTag(block, 'content:encoded');
    const date = isAtom
      ? extractXmlTag(block, 'updated') || extractXmlTag(block, 'published')
      : extractXmlTag(block, 'pubDate') || extractXmlTag(block, 'dc:date');
    const item = formatUpdateEntry(source, title, link, desc, date);
    if (item) results.push(item);
  }
  return results;
}

/**
 * Fetches an RSS or Atom feed directly in the browser using public CORS bridges:
 * 1) Primary: api.rss2json.com (returns clean structured JSON for both RSS & Atom)
 * 2) Automatic Fallback: api.allorigins.win/raw (returns raw XML if rss2json fails/throttles)
 */
async function fetchFeedViaBridges(source: IngestionSource): Promise<ChangelogUpdate[]> {
  const maxItems = source.id.endsWith('-atom') ? 4 : 5;
  const errors: string[] = [];

  // Bridge 1: api.rss2json.com
  try {
    const rss2jsonUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`;
    const res = await fetchWithTimeout(rss2jsonUrl, 7500);
    if (res.ok) {
      const json = (await res.json()) as {
        status?: string;
        items?: Array<{
          title?: string;
          link?: string;
          description?: string;
          content?: string;
          pubDate?: string;
        }>;
      };
      if (json.status === 'ok' && Array.isArray(json.items)) {
        const items: ChangelogUpdate[] = [];
        for (const raw of json.items.slice(0, maxItems)) {
          const entry = formatUpdateEntry(
            source,
            raw.title ?? '',
            raw.link ?? source.url,
            raw.description || raw.content || '',
            raw.pubDate ?? ''
          );
          if (entry) items.push(entry);
        }
        return items;
      }
      errors.push('rss2json non-ok');
    } else {
      errors.push(`rss2json HTTP ${res.status}`);
    }
  } catch {
    errors.push('rss2json timeout');
  }

  // Bridge 2 (Fallback): api.allorigins.win/raw
  try {
    const allOriginsUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(source.url)}`;
    const res = await fetchWithTimeout(allOriginsUrl, 8500);
    if (res.ok) {
      const xml = await res.text();
      if (xml && /<(item|entry)\b/i.test(xml)) {
        return parseXmlFeedFallback(xml, source, maxItems);
      }
      errors.push('allorigins invalid xml');
    } else {
      errors.push(`allorigins HTTP ${res.status}`);
    }
  } catch {
    errors.push('allorigins timeout');
  }

  throw new Error(errors.join(' · ') || 'Bridge unavailable');
}

function normalizeOpenRouterModels(
  payload: { data?: Array<Record<string, unknown>> },
  seedModels: AIModel[],
  previouslyDiscovered: AIModel[]
): {
  pricePatches: LivePricePatch[];
  allDiscoveredModels: AIModel[];
  newlyAddedModels: AIModel[];
  releaseUpdates: ChangelogUpdate[];
  totalCatalogCount: number;
} {
  const rawList = Array.isArray(payload?.data) ? payload.data : [];
  const seedByApiSlug = new Map<string, AIModel>();
  for (const m of seedModels) {
    seedByApiSlug.set(String(m.apiId).toLowerCase(), m);
    seedByApiSlug.set(String(m.id).toLowerCase(), m);
  }

  const existingDiscoveredIds = new Set(previouslyDiscovered.map((m) => m.id));
  const existingDiscoveredSlugs = new Set(
    previouslyDiscovered.map((m) => String(m.apiId).toLowerCase())
  );
  const pricePatches: LivePricePatch[] = [];
  const newlyAddedModels: AIModel[] = [];
  const releaseUpdates: ChangelogUpdate[] = [];
  const seenBaseNames = new Set<string>();
  const today = new Date().toISOString().slice(0, 10);

  // Keep discovery generous so newly scanned OpenRouter releases accumulate cleanly
  const maxNewThisSync = previouslyDiscovered.length === 0 ? 25 : 12;

  const sorted = [...rawList].sort(
    (a, b) => (Number(b.created) || 0) - (Number(a.created) || 0)
  );

  for (const item of sorted) {
    const rawId = String(item?.id ?? '');
    if (!rawId || rawId.startsWith('~') || rawId.includes(':')) continue;
    const [prefix, modelSlug] = rawId.split('/');
    const meta = TRACKED_OR_PREFIXES[prefix];
    if (!meta || !modelSlug) continue;

    const pricing = (item.pricing as Record<string, unknown> | undefined) ?? {};
    const topProvider = (item.top_provider as Record<string, unknown> | undefined) ?? {};
    const arch = (item.architecture as Record<string, unknown> | undefined) ?? {};

    const inputPer1M = roundPrice(Number(pricing.prompt ?? 0) * 1_000_000);
    const outputPer1M = roundPrice(Number(pricing.completion ?? 0) * 1_000_000);
    const cacheReadRaw = pricing.input_cache_read;
    const cachedInputPer1M =
      cacheReadRaw !== undefined && cacheReadRaw !== null && Number(cacheReadRaw) >= 0
        ? roundPrice(Number(cacheReadRaw) * 1_000_000)
        : null;
    const contextWindow = Number(item.context_length ?? 0);
    const maxOutputTokens = Number(topProvider.max_completion_tokens ?? 32768) || 32768;
    // GLOBAL GUARDRAIL: Never use third-party aggregator `created`/`updated`/crawl timestamps
    // as a model's official releaseDate for ANY model. Keep aggregator dates strictly in pricingUpdatedAt.
    const createdNum = Number(item.created);
    const rawCreatedIso =
      Number.isFinite(createdNum) && createdNum > 0
        ? new Date(createdNum * 1000).toISOString().slice(0, 10)
        : null;
    const aggregatorDate =
      rawCreatedIso &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawCreatedIso) &&
      rawCreatedIso >= '2015-01-01' &&
      rawCreatedIso <= today
        ? rawCreatedIso
        : null;
    const officialOverride = getOfficialReleaseDateOverride(rawId, modelSlug, String(item.name ?? ''));
    const verifiedReleaseDate = officialOverride ?? null;
    const releaseDate = verifiedReleaseDate ?? '';
    const releaseDateVerified = Boolean(verifiedReleaseDate);
    const pricingUpdatedAt = aggregatorDate ?? undefined;

    const matchedSeed =
      seedByApiSlug.get(modelSlug.toLowerCase()) ||
      seedByApiSlug.get(rawId.toLowerCase()) ||
      (modelSlug === 'deepseek-v4.1-flash-1214' ? seedByApiSlug.get('deepseek-v4.1-flash') : undefined) ||
      (modelSlug === 'muse-wonder' ? seedByApiSlug.get('muse-wonder-full') : undefined);

    if (matchedSeed) {
      pricePatches.push({
        id: matchedSeed.id,
        contextWindow: contextWindow > 0 ? contextWindow : matchedSeed.contextWindow,
        maxOutputTokens: maxOutputTokens > 0 ? maxOutputTokens : matchedSeed.maxOutputTokens,
        inputPricePer1M: inputPer1M >= 0 ? inputPer1M : matchedSeed.inputPricePer1M,
        outputPricePer1M: outputPer1M >= 0 ? outputPer1M : matchedSeed.outputPricePer1M,
        cachedInputPricePer1M: cachedInputPer1M ?? matchedSeed.cachedInputPricePer1M,
        pricingTier: inferPricingTier(inputPer1M, outputPer1M),
        lastVerified: today,
        liveSynced: true,
      });
      continue;
    }

    const id = `live-or-${slugify(rawId)}`;
    if (existingDiscoveredIds.has(id) || existingDiscoveredSlugs.has(modelSlug.toLowerCase())) {
      continue;
    }
    if (newlyAddedModels.length >= maxNewThisSync) continue;

    const cleanName = String(item.name ?? modelSlug).replace(/^[^:]+:\s*/, '').trim();
    const dedupeKey = `${prefix}:${slugify(cleanName)}`;
    if (seenBaseNames.has(dedupeKey)) continue;
    if (/(embed|rerank|guard|moderation|whisper|tts|stt|transcribe|ocr|safeguard)/i.test(rawId)) {
      continue;
    }
    seenBaseNames.add(dedupeKey);

    const inputMods = Array.isArray(arch.input_modalities)
      ? (arch.input_modalities as string[])
      : ['text'];
    const modalities: AIModel['modalities'] = ['Text'];
    if (inputMods.includes('image')) modalities.push('Vision');
    if (inputMods.includes('audio')) modalities.push('Audio');
    if (inputMods.includes('video')) modalities.push('Video');
    if (/code|coder|flash|pro|gpt|claude|gemini|deepseek|qwen|sonnet|opus/i.test(modelSlug)) {
      modalities.push('Code');
    }

    const desc = stripHtml(String(item.description ?? '')).slice(0, 220);
    const pricingTier = inferPricingTier(inputPer1M, outputPer1M);

    newlyAddedModels.push({
      id,
      name: cleanName,
      apiId: modelSlug,
      provider: meta.provider,
      providerId: meta.providerId,
      providerDomain: meta.domain,
      autoDiscovered: true,
      family: cleanName.split(' ').slice(0, 2).join(' '),
      releaseDate,
      releaseDateVerified,
      ...(pricingUpdatedAt ? { pricingUpdatedAt } : {}),
      lastSyncedAt: new Date().toISOString(),
      intelligenceIndex: null,
      arenaElo: null,
      codingScore: null,
      codingBenchmarkLabel: 'Pending AA/Arena Eval',
      visionScore: null,
      visionBenchmarkLabel: modalities.includes('Vision') ? 'Multimodal Supported' : 'Text Only',
      contextWindow: contextWindow > 0 ? contextWindow : 128000,
      maxOutputTokens,
      ttftSeconds: /flash|nano|mini|haiku|fast|lite|ember/i.test(modelSlug) ? 0.45 : 1.15,
      throughputTps: /flash|nano|mini|haiku|fast|lite|ember/i.test(modelSlug) ? 180 : 95,
      pricingTier,
      inputPricePer1M: inputPer1M,
      outputPricePer1M: outputPer1M,
      cachedInputPricePer1M: cachedInputPer1M,
      pricingNote: 'Auto-discovered from OpenRouter public models API by New AI Radar.',
      licenseType: meta.open ? 'Open' : 'Proprietary',
      licenseName: meta.open ? 'Open Weights (Check Card)' : 'Commercial API',
      parameters: 'See Model Card',
      modalities: Array.from(new Set(modalities)),
      bestFor: [
        'Newly Discovered',
        pricingTier === 'Ultra-Low' || pricingTier === 'Budget' ? 'Cost Efficient' : 'Frontier API',
      ],
      strengths: [
        desc || `Auto-discovered live release from ${meta.provider} via OpenRouter API.`,
        `Live context window: ${contextWindow.toLocaleString()} tokens`,
      ],
      limitations: [
        'AA v5.1 & Arena Elo scores appear once independent benchmark leaderboards publish them.',
        'TTFT/throughput figures are default tier estimates until measured.',
      ],
      sourceTag: 'OpenRouter Auto-Radar',
      confidence: 'verified',
      lastVerified: today,
      officialUrl: `https://openrouter.ai/${rawId}`,
      liveSynced: true,
    });

    if (verifiedReleaseDate && releaseUpdates.length < 6) {
      releaseUpdates.push({
        id: `live-model-${hashId(meta.provider, cleanName, verifiedReleaseDate)}`,
        title: `New model detected: ${meta.provider} — ${cleanName}`,
        provider: meta.provider,
        providerId: meta.providerId,
        categories: inferCategories(`${cleanName} ${desc} ${modalities.join(' ')}`),
        date: verifiedReleaseDate,
        impact: 'Major',
        summary:
          desc ||
          `Auto-detected in OpenRouter public models feed with ${contextWindow.toLocaleString()} token context at $${inputPer1M}/$${outputPer1M} per 1M tokens.`,
        affectedModels: [cleanName],
        metricBadge: `$${inputPer1M}/$${outputPer1M} · Live`,
        officialUrl: `https://openrouter.ai/${rawId}`,
        sourceTag: 'OpenRouter Live API',
        liveSynced: true,
      });
    }
  }

  // Accumulate persisted discovered models across syncs (verified dates newest-first, then latest aggregator listing)
  const mergedById = new Map<string, AIModel>();
  const seenProviderNames = new Set<string>();
  for (const m of [...newlyAddedModels, ...previouslyDiscovered]) {
    const key = `${m.provider.trim().toLowerCase()}|${m.name.trim().toLowerCase()}`;
    if (!mergedById.has(m.id) && !seenProviderNames.has(key)) {
      mergedById.set(m.id, m);
      seenProviderNames.add(key);
    }
  }
  const allDiscoveredModels = Array.from(mergedById.values())
    .sort((a, b) => {
      const aDate = a.releaseDate && a.releaseDate <= today ? a.releaseDate : (a.pricingUpdatedAt ?? '');
      const bDate = b.releaseDate && b.releaseDate <= today ? b.releaseDate : (b.pricingUpdatedAt ?? '');
      return bDate.localeCompare(aDate);
    })
    .slice(0, 120);

  return {
    pricePatches,
    allDiscoveredModels,
    newlyAddedModels,
    releaseUpdates,
    totalCatalogCount: rawList.length,
  };
}

export function loadClientSyncConfig(): ClientSyncConfig {
  try {
    const raw = localStorage.getItem(LIVE_SYNC_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ClientSyncConfig>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_CONFIG.enabled,
      intervalMinutes: Math.max(
        1,
        Math.min(1440, Number(parsed.intervalMinutes) || DEFAULT_CONFIG.intervalMinutes)
      ),
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveClientSyncConfig(config: ClientSyncConfig): ClientSyncConfig {
  const normalized: ClientSyncConfig = {
    enabled: Boolean(config.enabled),
    intervalMinutes: Math.max(1, Math.min(1440, Number(config.intervalMinutes) || 15)),
  };
  try {
    localStorage.setItem(LIVE_SYNC_CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function loadCachedClientSync(): LiveSyncPayload {
  const config = loadClientSyncConfig();
  const online = isBrowserOnline();
  const persistedDiscovered = loadDiscoveredModels();
  try {
    const raw = localStorage.getItem(LIVE_SYNC_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LiveSyncPayload>;
      const lastSyncAt = parsed.lastSyncAt ?? parsed.lastSyncedAt ?? null;
      const mergedNewModels = Array.from(
        new Map(
          [...persistedDiscovered, ...(Array.isArray(parsed.newModels) ? parsed.newModels : [])].map(
            (m) => [m.id, m]
          )
        ).values()
      );
      return {
        serverMode: online ? 'client-live' : 'offline',
        enabled: config.enabled,
        intervalMinutes: config.intervalMinutes,
        syncing: false,
        lastError: online
          ? parsed.lastError ?? null
          : lastSyncAt
          ? `Offline — showing cached data from ${formatTimeShort(lastSyncAt)}`
          : 'Offline — showing built-in catalog until internet reconnects',
        lastSyncAt,
        lastSyncedAt: lastSyncAt,
        nextSyncAt:
          config.enabled && online
            ? new Date(Date.now() + config.intervalMinutes * 60_000).toISOString()
            : null,
        summary: parsed.summary ?? null,
        sourceStatuses:
          Array.isArray(parsed.sourceStatuses) && parsed.sourceStatuses.length > 0
            ? parsed.sourceStatuses
            : CLIENT_LIVE_SOURCES,
        pricePatches: Array.isArray(parsed.pricePatches) ? parsed.pricePatches : [],
        newModels: mergedNewModels,
        updates: Array.isArray(parsed.updates) ? parsed.updates : [],
      };
    }
  } catch {
    // Ignore corrupt cache
  }

  // Optional preload baked into single-file offline HTML snapshot
  if (typeof window !== 'undefined' && window.__AI_PULSE_PRELOAD__) {
    const pre = window.__AI_PULSE_PRELOAD__;
    const lastSyncAt = pre.lastSyncAt ?? null;
    return {
      ...pre,
      serverMode: online ? 'client-live' : 'offline',
      enabled: config.enabled,
      intervalMinutes: config.intervalMinutes,
      syncing: false,
      lastSyncedAt: lastSyncAt,
      lastError: online
        ? null
        : lastSyncAt
        ? `Offline — showing cached data from ${formatTimeShort(lastSyncAt)}`
        : 'Offline — showing built-in catalog',
      nextSyncAt:
        config.enabled && online
          ? new Date(Date.now() + config.intervalMinutes * 60_000).toISOString()
          : null,
    };
  }

  return {
    serverMode: online ? 'client-live' : 'offline',
    enabled: config.enabled,
    intervalMinutes: config.intervalMinutes,
    syncing: false,
    lastError: online ? null : 'Offline — showing built-in catalog until internet reconnects',
    lastSyncAt: null,
    lastSyncedAt: null,
    nextSyncAt:
      config.enabled && online
        ? new Date(Date.now() + config.intervalMinutes * 60_000).toISOString()
        : null,
    summary: null,
    sourceStatuses: CLIENT_LIVE_SOURCES,
    pricePatches: [],
    newModels: [],
    updates: [],
  };
}

function saveCachedClientSync(payload: LiveSyncPayload): void {
  try {
    const record = {
      lastSyncAt: payload.lastSyncAt,
      lastSyncedAt: payload.lastSyncAt,
      lastError: payload.lastError,
      summary: payload.summary,
      sourceStatuses: payload.sourceStatuses,
      pricePatches: payload.pricePatches ?? [],
      newModels: payload.newModels ?? [],
      updates: payload.updates ?? [],
    };
    localStorage.setItem(LIVE_SYNC_CACHE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function shouldAutoSyncOnLoad(
  cached: LiveSyncPayload,
  config: ClientSyncConfig
): boolean {
  if (!isBrowserOnline() || !config.enabled) return false;
  if (!cached.lastSyncAt) return true;
  const elapsedMs = Date.now() - new Date(cached.lastSyncAt).getTime();
  return Number.isNaN(elapsedMs) || elapsedMs >= config.intervalMinutes * 60_000;
}

let inFlightSync: Promise<LiveSyncPayload> | null = null;

/**
 * Runs a 100% client-side live sync directly from the browser:
 * - OpenRouter public CORS API (https://openrouter.ai/api/v1/models)
 * - 8 official AI RSS/Atom feeds via rss2json -> allorigins automatic fallback
 * Saves every successful/partial sync into localStorage and preserves last known good data on errors.
 */
export async function runClientLiveSync(
  seedModels: AIModel[],
  previous?: LiveSyncPayload | null,
  configOverride?: ClientSyncConfig
): Promise<LiveSyncPayload> {
  if (inFlightSync) return inFlightSync;

  const config = configOverride ?? loadClientSyncConfig();
  const prev = previous ?? loadCachedClientSync();

  if (!isBrowserOnline()) {
    const offlineTime = formatTimeShort(prev.lastSyncAt);
    return {
      ...prev,
      serverMode: 'offline',
      enabled: config.enabled,
      intervalMinutes: config.intervalMinutes,
      syncing: false,
      nextSyncAt: null,
      lastError: prev.lastSyncAt
        ? `Offline — showing cached data from ${offlineTime}`
        : 'Offline — showing built-in catalog until internet reconnects',
    };
  }

  inFlightSync = (async (): Promise<LiveSyncPayload> => {
    const sourceStatuses: IngestionSource[] = [];
    const previouslyDiscovered = Array.from(
      new Map([...loadDiscoveredModels(), ...(prev.newModels ?? [])].map((m) => [m.id, m])).values()
    );
    let pricePatches: LivePricePatch[] = prev.pricePatches ?? [];
    let newModels: AIModel[] = previouslyDiscovered;
    let newlyAddedModels: AIModel[] = [];
    let openRouterCatalog = prev.summary?.openRouterCatalog ?? 0;

    // Keep prior updates per sourceTag so a temporarily failed feed never wipes known good entries
    const updatesBySource = new Map<string, ChangelogUpdate[]>();
    for (const u of prev.updates ?? []) {
      const bucket = updatesBySource.get(u.sourceTag) ?? [];
      bucket.push(u);
      updatesBySource.set(u.sourceTag, bucket);
    }

    await Promise.allSettled(
      CLIENT_LIVE_SOURCES.map(async (source) => {
        const t0 = Date.now();
        try {
          if (source.parserStrategy === 'openrouter-json') {
            const res = await fetchWithTimeout(source.url, 9000, {
              headers: { Accept: 'application/json' },
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
            const parsed = normalizeOpenRouterModels(json, seedModels, previouslyDiscovered);
            pricePatches = parsed.pricePatches;
            newModels = parsed.allDiscoveredModels;
            newlyAddedModels = parsed.newlyAddedModels;
            if (parsed.allDiscoveredModels.length > 0) {
              saveDiscoveredModels(parsed.allDiscoveredModels);
            }
            openRouterCatalog = parsed.totalCatalogCount;
            updatesBySource.set('OpenRouter Live API', parsed.releaseUpdates);
            sourceStatuses.push({
              ...source,
              lastRun: new Date().toISOString(),
              lastStatus: 'ok',
              httpStatus: res.status,
              durationMs: Date.now() - t0,
              sampleItemsDetected: parsed.pricePatches.length + parsed.allDiscoveredModels.length,
              error: null,
            });
          } else {
            const items = await fetchFeedViaBridges(source);
            updatesBySource.set(source.name, items);
            sourceStatuses.push({
              ...source,
              lastRun: new Date().toISOString(),
              lastStatus: 'ok',
              httpStatus: 200,
              durationMs: Date.now() - t0,
              sampleItemsDetected: items.length,
              error: null,
            });
          }
        } catch (err) {
          sourceStatuses.push({
            ...source,
            lastRun: new Date().toISOString(),
            lastStatus: 'error',
            httpStatus: null,
            durationMs: Date.now() - t0,
            sampleItemsDetected: 0,
            error: (err as Error).message || 'Feed unavailable',
          });
        }
      })
    );

    // Preserve source order
    const orderMap = new Map(CLIENT_LIVE_SOURCES.map((s, idx) => [s.id, idx]));
    sourceStatuses.sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));

    const totalSources = sourceStatuses.length;
    const okCount = sourceStatuses.filter((s) => s.lastStatus === 'ok').length;
    const failedCount = totalSources - okCount;

    // Merge newly fetched updates WITH previously cached updates so temporary bridge timeouts
    // never erase already-discovered news/release entries.
    const mergedUpdates: ChangelogUpdate[] = [];
    for (const list of updatesBySource.values()) {
      mergedUpdates.push(...list);
    }
    if (Array.isArray(prev.updates) && prev.updates.length > 0) {
      mergedUpdates.push(...prev.updates);
    }
    const updateById = new Map<string, ChangelogUpdate>();
    const updateByKey = new Set<string>();
    for (const u of mergedUpdates) {
      const key = `${u.provider.trim().toLowerCase()}|${u.title.trim().toLowerCase()}`;
      if (!updateById.has(u.id) && !updateByKey.has(key)) {
        updateById.set(u.id, u);
        updateByKey.add(key);
      }
    }
    const dedupedUpdates = Array.from(updateById.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 180);

    const nowIso = new Date().toISOString();
    const lastSyncAt = okCount > 0 ? nowIso : prev.lastSyncAt;
    const lastError =
      okCount === 0
        ? prev.lastSyncAt
          ? `Offline or feeds unreachable — showing cached data from ${formatTimeShort(prev.lastSyncAt)}`
          : 'Could not reach live feeds right now — showing built-in catalog'
        : failedCount > 0
        ? `Partial sync: ${okCount}/${totalSources} feeds updated`
        : null;

    const payload: LiveSyncPayload = {
      serverMode: okCount > 0 ? 'client-live' : isBrowserOnline() ? 'client-live' : 'offline',
      enabled: config.enabled,
      intervalMinutes: config.intervalMinutes,
      syncing: false,
      lastError,
      lastSyncAt,
      lastSyncedAt: lastSyncAt,
      nextSyncAt: config.enabled
        ? new Date(Date.now() + config.intervalMinutes * 60_000).toISOString()
        : null,
      summary: {
        sourcesOk: okCount,
        sourcesFailed: failedCount,
        openRouterCatalog,
        patchedSeedModels: pricePatches.length,
        discoveredNewModels: newModels.length,
        newlyAddedModels: newlyAddedModels.length,
        newlyAddedNames: newlyAddedModels.map((m) => m.name),
        liveUpdatesCount: dedupedUpdates.length,
      },
      sourceStatuses,
      pricePatches,
      newModels,
      updates: dedupedUpdates,
    };

    if (okCount > 0) {
      saveCachedClientSync(payload);
    }
    return payload;
  })();

  try {
    return await inFlightSync;
  } finally {
    inFlightSync = null;
  }
}

/**
 * Merges live API/RSS data cleanly with seed data while preserving:
 * 1. Curated verified benchmark scores (AA v5.1, Arena Elo, coding/vision scores)
 * 2. Manual user CSV/JSON browser imports (highest precedence!)
 */
export function mergeLiveModels(
  seedModels: AIModel[],
  userImportedModels: AIModel[],
  payload: LiveSyncPayload
): AIModel[] {
  const userIds = new Set(userImportedModels.map((m) => m.id));
  const patchMap = new Map((payload.pricePatches ?? []).map((p) => [p.id, p]));

  const mergedSeed = seedModels.map((model) => {
    if (userIds.has(model.id)) return model;
    const patch = patchMap.get(model.id);
    if (!patch) return model;
    return {
      ...model,
      contextWindow: patch.contextWindow,
      maxOutputTokens: patch.maxOutputTokens,
      inputPricePer1M: patch.inputPricePer1M,
      outputPricePer1M: patch.outputPricePer1M,
      cachedInputPricePer1M: patch.cachedInputPricePer1M,
      pricingTier: patch.pricingTier,
      lastVerified: patch.lastVerified,
      liveSynced: true,
    };
  });

  const byId = new Map<string, AIModel>();
  const seenProviderNames = new Set<string>();
  mergedSeed.forEach((m) => {
    byId.set(m.id, m);
    seenProviderNames.add(`${m.provider.trim().toLowerCase()}|${m.name.trim().toLowerCase()}`);
  });
  (payload.newModels ?? []).forEach((m) => {
    const pNameKey = `${m.provider.trim().toLowerCase()}|${m.name.trim().toLowerCase()}`;
    if (!byId.has(m.id) && !userIds.has(m.id) && !seenProviderNames.has(pNameKey)) {
      const officialOverride = getOfficialReleaseDateOverride(m.id, m.apiId, m.name);
      const isVerified = Boolean(officialOverride) || m.releaseDateVerified === true;
      const pricingUpdatedAt =
        m.pricingUpdatedAt ??
        (!isVerified && m.releaseDate ? m.releaseDate : undefined);
      byId.set(m.id, {
        ...m,
        releaseDate: officialOverride ?? (isVerified ? m.releaseDate : ''),
        releaseDateVerified: isVerified,
        ...(pricingUpdatedAt ? { pricingUpdatedAt } : {}),
        lastSyncedAt: m.lastSyncedAt ?? payload.lastSyncAt ?? undefined,
        liveSynced: true,
      });
      seenProviderNames.add(pNameKey);
    }
  });
  userImportedModels.forEach((m) => byId.set(m.id, m));

  return Array.from(byId.values());
}

export function mergeLiveUpdates(
  seedUpdates: ChangelogUpdate[],
  userImportedUpdates: ChangelogUpdate[],
  payload: LiveSyncPayload
): ChangelogUpdate[] {
  const byId = new Map<string, ChangelogUpdate>();
  const seenKeys = new Set<string>();
  const seenModelNames = new Set<string>();

  const makeKey = (u: ChangelogUpdate) => `${u.provider.toLowerCase()}|${u.title.toLowerCase()}`;

  const recordUpdate = (u: ChangelogUpdate) => {
    byId.set(u.id, u);
    seenKeys.add(makeKey(u));
    (u.affectedModels ?? []).forEach((name) => {
      if (name) seenModelNames.add(name.trim().toLowerCase());
    });
  };

  userImportedUpdates.forEach(recordUpdate);

  seedUpdates.forEach((u) => {
    if (!byId.has(u.id)) recordUpdate(u);
  });

  (payload.updates ?? []).forEach((u) => {
    const key = makeKey(u);
    if (!byId.has(u.id) && !seenKeys.has(key)) {
      const affectedName = u.affectedModels?.[0];
      const officialOverride = getOfficialReleaseDateOverride(u.id, affectedName, u.title);
      if (officialOverride && u.date !== officialOverride && u.id.startsWith('live-model-')) {
        // Keep the aggregator's later date cleanly labeled as a Pricing / API Update
        recordUpdate({
          ...u,
          id: `${u.id}-pricing`,
          title: `Pricing / API Update: ${u.provider} · ${affectedName ?? u.title}`,
          impact: 'Price Drop',
          liveSynced: true,
        });
        // And ensure the official launch entry shows the true release date
        recordUpdate({
          ...u,
          title: `New Model Launch: ${u.provider} · ${affectedName ?? u.title}`,
          date: officialOverride,
          impact: 'Major',
          liveSynced: true,
        });
      } else {
        recordUpdate({
          ...u,
          date: officialOverride ?? u.date,
          liveSynced: true,
        });
      }
    }
  });

  // Automatically ensure every discovered live model with a verified, non-future releaseDate
  // appears at the top of the Updates feed even if the RSS/updates array didn't include it.
  const todayUtc = new Date().toISOString().slice(0, 10);
  (payload.newModels ?? []).forEach((m) => {
    const officialOverride = getOfficialReleaseDateOverride(m.id, m.apiId, m.name);
    const rd = (officialOverride ?? m.releaseDate ?? '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rd) || rd < '2015-01-01' || rd > todayUtc) return;
    const synthId = `live-model-${m.id}`;
    const nameKey = m.name.trim().toLowerCase();
    if (byId.has(synthId) || seenModelNames.has(nameKey)) return;

    const synthUpdate: ChangelogUpdate = {
      id: synthId,
      title: `New Model: ${m.provider} · ${m.name}`,
      provider: m.provider,
      providerId: m.providerId,
      categories: inferCategories(`${m.name} ${m.modalities.join(' ')} ${m.bestFor.join(' ')}`),
      date: rd,
      impact: 'Major',
      summary:
        m.strengths[0] ||
        `Newly tracked release from ${m.provider} with ${m.contextWindow.toLocaleString()} token context.`,
      affectedModels: [m.name],
      metricBadge: `$${m.inputPricePer1M}/$${m.outputPricePer1M} · New`,
      officialUrl: m.officialUrl,
      sourceTag: 'OpenRouter Auto-Radar',
      liveSynced: true,
    };
    recordUpdate(synthUpdate);
  });

  return Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
}
