import { buildFormattedImagePrompt } from './imageAnalyzer';
import {
  estimateTokens,
  type GeneratedPromptResult,
  type ImageAnalysisBreakdown,
  type ImagePromptFormat,
  type PromptOptions,
} from './promptEngine';

export type ByokProvider = 'gemini' | 'groq' | 'openai-compatible';

export const BYOK_STORAGE_KEYS = {
  key: 'ai_pulse_byok_key',
  provider: 'ai_pulse_byok_provider',
  baseUrl: 'ai_pulse_byok_base_url',
  model: 'ai_pulse_byok_model',
  cachedModels: 'ai_pulse_byok_models',
  connectionStatus: 'ai_pulse_byok_connection_status',
} as const;

export const RATE_LIMIT_FRIENDLY_MESSAGE =
  'Free tier rate limit reached. Waiting a moment usually fixes this—or switch to Groq (free & fast) for backup.';

export type ByokErrorCode =
  | 'rate_limit'
  | 'high_demand'
  | 'not_found'
  | 'auth'
  | 'network'
  | 'other';

export class ByokError extends Error {
  readonly code: ByokErrorCode;
  readonly status?: number;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    code: ByokErrorCode,
    status?: number,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'ByokError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isRateLimitError(err: unknown): boolean {
  if (err instanceof ByokError) return err.code === 'rate_limit';
  if (err instanceof Error) return /\b429\b|rate limit/i.test(err.message);
  return false;
}

export interface FetchedModelOption {
  id: string;
  label: string;
}

export interface CachedConnectionStatus {
  provider: ByokProvider;
  baseUrl: string;
  keyFingerprint: string;
  message: string;
  modelCount: number;
  checkedAt: string;
}

export interface ByokProviderMeta {
  id: ByokProvider;
  label: string;
  defaultModel: string;
  defaultBaseUrl: string;
  keyPlaceholder: string;
  helpLabel: string;
  helpUrl: string;
  supportsVision: boolean;
  note: string;
}

export const BYOK_PROVIDERS: Record<ByokProvider, ByokProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-4-hydrogen',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza...',
    helpLabel: 'Get a free Gemini key at Google AI Studio ↗',
    helpUrl: 'https://aistudio.google.com/app/apikey',
    supportsVision: true,
    note: 'Supports both Text → Prompt (Hinglish) and Image → Prompt Vision directly in your browser.',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'openai/gpt-oss-20b',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: 'gsk_...',
    helpLabel: 'Get a free Groq key at GroqCloud Console ↗',
    helpUrl: 'https://console.groq.com/keys',
    supportsVision: false,
    note: 'Ultra-fast free tier for Text → Prompt. (For deep AI object recognition in images, pick Gemini or a vision-enabled OpenAI-compatible model.)',
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: 'OpenAI-compatible',
    defaultModel: 'gpt-6.2-sol',
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    helpLabel: 'Need a multi-model key? Get one at OpenRouter ↗',
    helpUrl: 'https://openrouter.ai/keys',
    supportsVision: true,
    note: 'Works with OpenAI, OpenRouter (https://openrouter.ai/api/v1), Together, Fireworks, or local LM Studio/Ollama endpoints.',
  },
};

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

interface DirectCallResult {
  text: string;
  usedModel: string;
  fallbackNotice?: string;
}

// Active non-deprecated Gemini fallback priority order (lighter/faster models first for 429/503 recovery)
const GEMINI_FALLBACK_ORDER = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBaseUrl(url: string, fallback: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  return cleaned || fallback;
}

// Non-reversible fingerprint so cached connection status auto-invalidates when key changes without storing raw key twice
function computeKeyFingerprint(apiKey: string): string {
  const trimmed = apiKey.trim();
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i++) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${(hash >>> 0).toString(16)}_${trimmed.length}`;
}

function parseRetryAfter(res: Response): number | undefined {
  const raw = res.headers?.get?.('retry-after');
  if (!raw) return undefined;
  const num = Number(raw.trim());
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.min(60, Math.max(10, Math.ceil(num)));
}

export function loadByokConfig(): ByokConfig {
  try {
    const rawProvider = localStorage.getItem(BYOK_STORAGE_KEYS.provider) as ByokProvider | null;
    const provider: ByokProvider =
      rawProvider && rawProvider in BYOK_PROVIDERS ? rawProvider : 'gemini';
    const meta = BYOK_PROVIDERS[provider];
    const apiKey = (localStorage.getItem(BYOK_STORAGE_KEYS.key) ?? '').trim();
    const baseUrl =
      (localStorage.getItem(BYOK_STORAGE_KEYS.baseUrl) ?? '').trim() || meta.defaultBaseUrl;
    const model =
      (localStorage.getItem(BYOK_STORAGE_KEYS.model) ?? '').trim() || meta.defaultModel;
    return { provider, apiKey, baseUrl, model };
  } catch {
    return {
      provider: 'gemini',
      apiKey: '',
      baseUrl: BYOK_PROVIDERS.gemini.defaultBaseUrl,
      model: BYOK_PROVIDERS.gemini.defaultModel,
    };
  }
}

export function saveByokConfig(config: ByokConfig): void {
  localStorage.setItem(BYOK_STORAGE_KEYS.provider, config.provider);
  localStorage.setItem(BYOK_STORAGE_KEYS.key, config.apiKey.trim());
  localStorage.setItem(BYOK_STORAGE_KEYS.baseUrl, config.baseUrl.trim());
  localStorage.setItem(BYOK_STORAGE_KEYS.model, config.model.trim());
}

export function clearByokKey(): void {
  localStorage.removeItem(BYOK_STORAGE_KEYS.key);
  clearCachedConnectionStatus();
}

export function loadCachedConnectionStatus(config: ByokConfig): CachedConnectionStatus | null {
  if (!config.apiKey.trim()) return null;
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEYS.connectionStatus);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedConnectionStatus>;
    const meta = BYOK_PROVIDERS[config.provider];
    const expectedBase = normalizeBaseUrl(config.baseUrl, meta.defaultBaseUrl);
    if (
      parsed.provider === config.provider &&
      parsed.baseUrl === expectedBase &&
      parsed.keyFingerprint === computeKeyFingerprint(config.apiKey) &&
      typeof parsed.message === 'string' &&
      typeof parsed.checkedAt === 'string'
    ) {
      return {
        provider: parsed.provider,
        baseUrl: parsed.baseUrl,
        keyFingerprint: parsed.keyFingerprint,
        message: parsed.message,
        modelCount: typeof parsed.modelCount === 'number' ? parsed.modelCount : 0,
        checkedAt: parsed.checkedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedConnectionStatus(
  config: ByokConfig,
  message: string,
  modelCount: number
): CachedConnectionStatus {
  const meta = BYOK_PROVIDERS[config.provider];
  const record: CachedConnectionStatus = {
    provider: config.provider,
    baseUrl: normalizeBaseUrl(config.baseUrl, meta.defaultBaseUrl),
    keyFingerprint: computeKeyFingerprint(config.apiKey),
    message,
    modelCount,
    checkedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(BYOK_STORAGE_KEYS.connectionStatus, JSON.stringify(record));
  } catch {
    // Ignore storage quota issues
  }
  return record;
}

export function clearCachedConnectionStatus(): void {
  try {
    localStorage.removeItem(BYOK_STORAGE_KEYS.connectionStatus);
  } catch {
    // Ignore storage access errors
  }
}

export function loadCachedModels(provider: ByokProvider): FetchedModelOption[] {
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEYS.cachedModels);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<Record<ByokProvider, FetchedModelOption[]>>;
    return Array.isArray(parsed[provider]) ? parsed[provider]! : [];
  } catch {
    return [];
  }
}

function saveCachedModels(provider: ByokProvider, models: FetchedModelOption[]): void {
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEYS.cachedModels);
    const current = raw ? (JSON.parse(raw) as Record<string, FetchedModelOption[]>) : {};
    current[provider] = models;
    localStorage.setItem(BYOK_STORAGE_KEYS.cachedModels, JSON.stringify(current));
  } catch {
    // Ignore storage quota issues
  }
}

function toByokError(
  status: number,
  bodyText: string,
  providerLabel: string,
  retryAfterSeconds?: number,
  providerId?: ByokProvider
): ByokError {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string };
    if (typeof parsed.error === 'string') detail = parsed.error;
    else if (parsed.error?.message) detail = parsed.error.message;
  } catch {
    detail = bodyText.slice(0, 160).replace(/\s+/g, ' ').trim();
  }

  if (status === 401 || status === 403) {
    return new ByokError(
      `Invalid or unauthorized ${providerLabel} API key (${status}). Check your key in API Settings.`,
      'auth',
      status
    );
  }
  if (status === 429) {
    const message =
      providerId === 'groq'
        ? 'Free tier rate limit reached on Groq. Waiting a moment usually fixes this—retry after the cooldown.'
        : RATE_LIMIT_FRIENDLY_MESSAGE;
    return new ByokError(message, 'rate_limit', 429, retryAfterSeconds ?? 15);
  }
  if (status === 503) {
    return new ByokError(
      `${providerLabel} is currently experiencing high demand (503). Please retry shortly or pick another model via "Fetch Available Models".`,
      'high_demand',
      503,
      retryAfterSeconds ?? 12
    );
  }
  if (status === 404) {
    return new ByokError(
      `${providerLabel} model or endpoint not found (404). Click "Fetch Available Models" to select a valid active model.`,
      'not_found',
      404
    );
  }
  return new ByokError(
    `${providerLabel} API error (${status})${detail ? `: ${detail}` : '.'}`,
    'other',
    status
  );
}

function geminiRank(id: string): number {
  if (id === 'gemini-4-hydrogen') return 0;
  if (id === 'gemini-4-neon') return 1;
  if (id === 'gemini-4-carbon') return 2;
  if (id.startsWith('gemini-4')) return 5;
  if (id.startsWith('gemini-3.8')) return 10;
  if (id.startsWith('gemini-3.5-flash-lite')) return 12;
  if (id.startsWith('gemini-3.1-flash-lite')) return 14;
  if (id.startsWith('gemini-3')) return 20;
  if (id.startsWith('gemma-4')) return 30;
  return 50;
}

// Prioritizes lighter/faster models when falling back from 429 (rate limit) or 503 (high demand)
function geminiFallbackWeight(id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes('flash-lite')) return 0;
  if (lower.includes('flash')) return 1;
  if (lower.includes('hydrogen')) return 2;
  if (lower.includes('neon')) return 3;
  if (lower.includes('carbon')) return 4;
  if (lower.includes('pro')) return 5;
  if (lower.includes('gemma')) return 6;
  return 7;
}

function openAiFallbackWeight(id: string): number {
  const lower = id.toLowerCase();
  if (/(instant|mini|lite|nano|small|8b|20b|flash)/i.test(lower)) return 0;
  if (/(27b|32b|70b|turbo|fast)/i.test(lower)) return 1;
  return 2;
}

function buildGeminiCandidatePool(primaryModel: string): {
  pool: string[];
  hasFetchedCache: boolean;
} {
  const cachedIds = loadCachedModels('gemini').map((m) => m.id);
  const fallbacksFromCache = [...cachedIds]
    .filter((id) => id !== primaryModel)
    .sort(
      (a, b) =>
        geminiFallbackWeight(a) - geminiFallbackWeight(b) ||
        geminiRank(a) - geminiRank(b) ||
        a.localeCompare(b)
    );
  const defaultFallbacks = GEMINI_FALLBACK_ORDER.filter((id) => id !== primaryModel);
  const pool = Array.from(
    new Set([primaryModel, ...fallbacksFromCache, ...defaultFallbacks])
  ).slice(0, 6);
  return { pool, hasFetchedCache: cachedIds.length > 0 };
}

/**
 * Fetches currently valid, active models directly from the provider using the user's BYOK key.
 * Zero generation quota is used.
 * - Gemini: GET /v1beta/models?pageSize=200 (x-goog-api-key)
 * - Groq / OpenAI-compatible: GET {baseUrl}/models (Bearer token)
 */
export async function fetchAvailableModels(config: ByokConfig): Promise<FetchedModelOption[]> {
  const key = config.apiKey.trim();
  if (!key) throw new ByokError('Enter your API key first to fetch available models.', 'auth');

  const meta = BYOK_PROVIDERS[config.provider];
  const baseUrl = normalizeBaseUrl(config.baseUrl, meta.defaultBaseUrl);

  if (config.provider === 'gemini') {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/models?pageSize=200`, {
        method: 'GET',
        headers: { 'x-goog-api-key': key },
      });
    } catch {
      throw new ByokError(
        'Network or CORS error calling Google Gemini /v1beta/models. Check your internet connection.',
        'network'
      );
    }
    if (!res.ok) {
      throw toByokError(
        res.status,
        await res.text(),
        'Google Gemini',
        parseRetryAfter(res),
        'gemini'
      );
    }

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };

    const excluded =
      /(embedding|embed-|imagen|lyria|veo|tts|transcribe|decision|aqa|robotics|audio-only|native-audio|\blive\b|nano-banana|genie|omni|gemini-1\.5|gemini-2\.0|gemini-2\.5)/i;

    const options = (data.models ?? [])
      .filter((m) => {
        const rawId = String(m.name ?? '').replace(/^models\//, '');
        if (!rawId || excluded.test(rawId)) return false;
        const methods = m.supportedGenerationMethods ?? [];
        if (methods.length > 0) {
          return methods.some(
            (method) => method === 'generateContent' || method === 'createInteraction'
          );
        }
        return /^(gemini|gemma)/i.test(rawId);
      })
      .map((m) => {
        const id = String(m.name ?? '').replace(/^models\//, '');
        const label = m.displayName && m.displayName !== id ? `${m.displayName} (${id})` : id;
        return { id, label };
      })
      .sort((a, b) => geminiRank(a.id) - geminiRank(b.id) || a.id.localeCompare(b.id));

    const unique = Array.from(new Map(options.map((o) => [o.id, o])).values());
    if (unique.length === 0) {
      throw new ByokError(
        'No active text generation models were returned for this Gemini key.',
        'not_found'
      );
    }
    saveCachedModels('gemini', unique);
    return unique;
  }

  // Groq or OpenAI-compatible
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
    });
  } catch {
    throw new ByokError(
      `Network or CORS error calling ${meta.label} /models (${baseUrl}). Check your connection and endpoint URL.`,
      'network'
    );
  }
  if (!res.ok) {
    throw toByokError(
      res.status,
      await res.text(),
      meta.label,
      parseRetryAfter(res),
      config.provider
    );
  }

  const data = (await res.json()) as {
    data?: Array<{ id?: string; name?: string }>;
  };
  const nonChat = /(whisper|embed|tts|moderation|guard|rerank|dall-e|sora)/i;
  const options = (data.data ?? [])
    .map((m) => {
      const id = String(m.id ?? '').trim();
      const label = m.name && m.name !== id ? `${m.name} (${id})` : id;
      return { id, label };
    })
    .filter((o) => o.id && !nonChat.test(o.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const unique = Array.from(new Map(options.map((o) => [o.id, o])).values());
  if (unique.length === 0) {
    throw new ByokError(`No active chat models were returned by ${meta.label}.`, 'not_found');
  }
  saveCachedModels(config.provider, unique);
  return unique;
}

function extractGeminiText(json: Record<string, unknown>): string {
  const steps = Array.isArray(json.steps) ? (json.steps as Array<Record<string, unknown>>) : [];
  const parts: string[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type === 'model_output') {
      const contents = Array.isArray(step.content)
        ? (step.content as Array<Record<string, unknown>>)
        : [];
      const texts = contents
        .filter((c) => c?.type === 'text' && typeof c.text === 'string')
        .map((c) => String(c.text));
      if (texts.length > 0) parts.unshift(...texts);
    } else if (parts.length > 0) {
      break;
    }
  }
  return (
    parts.join('\n').trim() ||
    (typeof json.output_text === 'string' ? json.output_text.trim() : '')
  );
}

async function sendGeminiOnce(
  baseUrl: string,
  apiKey: string,
  model: string,
  input: string | Array<Record<string, unknown>>,
  store: boolean,
  maxOutputTokens?: number
): Promise<Response> {
  const payload: Record<string, unknown> = { model, input, store };
  if (typeof maxOutputTokens === 'number' && maxOutputTokens > 0) {
    payload.generation_config = { max_output_tokens: maxOutputTokens };
  }
  try {
    return await fetch(`${baseUrl}/interactions`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ByokError(
      'Network or CORS error connecting to Google Gemini API. Check your internet connection or endpoint.',
      'network'
    );
  }
}

/**
 * Calls Google Gemini Interactions API directly with automatic fallback:
 * - On 503 (high demand): retry primary model once after 900ms, then fall back to lighter/faster active models.
 * - On 429 (rate limit): skip same-model retry to avoid burning quota and jump straight to the next lighter/faster model.
 * - On 404 (stale model ID): if fetched active models exist in cache, try the next active model automatically.
 */
async function callGeminiDirect(
  config: ByokConfig,
  input: string | Array<Record<string, unknown>>,
  store = false,
  maxOutputTokens?: number
): Promise<DirectCallResult> {
  const baseUrl = normalizeBaseUrl(config.baseUrl, BYOK_PROVIDERS.gemini.defaultBaseUrl);
  const apiKey = config.apiKey.trim();
  const primaryModel = config.model.trim() || BYOK_PROVIDERS.gemini.defaultModel;

  const { pool: candidatePool, hasFetchedCache } = buildGeminiCandidatePool(primaryModel);

  let lastStatus = 503;
  let lastBody = '';
  let lastRetryAfter: number | undefined;
  let primaryReason: 429 | 503 | 404 | undefined;
  let sawRateLimit = false;

  for (let idx = 0; idx < candidatePool.length; idx++) {
    const model = candidatePool[idx];

    // On primary model, allow up to 2 attempts ONLY when hitting 503 (high demand).
    // On 429, break immediately to try the next lighter/faster model.
    const maxAttempts = idx === 0 ? 2 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) await sleep(900);
      const res = await sendGeminiOnce(baseUrl, apiKey, model, input, store, maxOutputTokens);

      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        const text = extractGeminiText(data);
        if (!text) {
          throw new ByokError(`Google Gemini (${model}) returned an empty response.`, 'other');
        }
        let fallbackNotice: string | undefined;
        if (model !== primaryModel) {
          if (primaryReason === 429) {
            fallbackNotice = `${primaryModel} hit rate limit (429) — automatically switched to ${model}.`;
          } else if (primaryReason === 404) {
            fallbackNotice = `${primaryModel} was unavailable (404) — automatically used active model ${model}.`;
          } else {
            fallbackNotice = `${primaryModel} was busy (503 high demand) — automatically succeeded using ${model}.`;
          }
        } else if (attempt > 0) {
          fallbackNotice = `${primaryModel} recovered after a brief 503 retry.`;
        }
        return { text, usedModel: model, fallbackNotice };
      }

      lastStatus = res.status;
      lastBody = await res.text();
      const retryAfter = parseRetryAfter(res);
      if (retryAfter) lastRetryAfter = retryAfter;

      if (res.status === 429) {
        sawRateLimit = true;
        if (idx === 0) primaryReason = 429;
        // Do not retry the same model on 429; jump straight to next lighter/faster fallback model
        break;
      }

      if (res.status === 503) {
        if (idx === 0) primaryReason = 503;
        continue;
      }

      if (res.status === 404 && idx === 0 && hasFetchedCache && candidatePool.length > 1) {
        primaryReason = 404;
        break;
      }

      throw toByokError(res.status, lastBody, 'Google Gemini', lastRetryAfter, 'gemini');
    }
  }

  if (lastStatus === 429 || (sawRateLimit && lastStatus !== 503)) {
    throw new ByokError(RATE_LIMIT_FRIENDLY_MESSAGE, 'rate_limit', 429, lastRetryAfter ?? 15);
  }
  throw toByokError(lastStatus, lastBody, 'Google Gemini', lastRetryAfter, 'gemini');
}

async function callOpenAiCompatibleDirect(
  config: ByokConfig,
  messages: Array<Record<string, unknown>>,
  maxTokens = 900
): Promise<DirectCallResult> {
  const meta = BYOK_PROVIDERS[config.provider];
  const baseUrl = normalizeBaseUrl(config.baseUrl, meta.defaultBaseUrl);
  const primaryModel = config.model.trim() || meta.defaultModel;

  const cachedIds = loadCachedModels(config.provider)
    .map((m) => m.id)
    .filter((id) => id !== primaryModel)
    .sort((a, b) => openAiFallbackWeight(a) - openAiFallbackWeight(b) || a.localeCompare(b));
  const candidatePool = Array.from(new Set([primaryModel, ...cachedIds])).slice(0, 4);

  let lastStatus = 503;
  let lastBody = '';
  let lastRetryAfter: number | undefined;
  let primaryReason: 429 | 503 | undefined;
  let sawRateLimit = false;

  for (let idx = 0; idx < candidatePool.length; idx++) {
    const model = candidatePool[idx];
    const maxAttempts = idx === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) await sleep(900);
      let res: Response;
      try {
        res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: maxTokens,
            temperature: 0.4,
          }),
        });
      } catch {
        throw new ByokError(
          `Network or CORS error reaching ${meta.label} (${baseUrl}). Check your connection, base URL, and browser CORS support.`,
          'network'
        );
      }

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content?.trim() ?? '';
        if (!content) {
          throw new ByokError(`${meta.label} returned an empty response.`, 'other');
        }
        let fallbackNotice: string | undefined;
        if (model !== primaryModel) {
          fallbackNotice =
            primaryReason === 429
              ? `${primaryModel} hit rate limit (429) — automatically switched to ${model}.`
              : `${primaryModel} was busy (503 high demand) — automatically succeeded using ${model}.`;
        } else if (attempt > 0) {
          fallbackNotice = `${primaryModel} recovered after a brief 503 retry.`;
        }
        return { text: content, usedModel: model, fallbackNotice };
      }

      lastStatus = res.status;
      lastBody = await res.text();
      const retryAfter = parseRetryAfter(res);
      if (retryAfter) lastRetryAfter = retryAfter;

      if (res.status === 429) {
        sawRateLimit = true;
        if (idx === 0) primaryReason = 429;
        break;
      }

      if (res.status === 503) {
        if (idx === 0) primaryReason = 503;
        continue;
      }

      throw toByokError(res.status, lastBody, meta.label, lastRetryAfter, config.provider);
    }
  }

  if (lastStatus === 429 || (sawRateLimit && lastStatus !== 503)) {
    throw toByokError(429, lastBody, meta.label, lastRetryAfter ?? 15, config.provider);
  }
  throw toByokError(lastStatus, lastBody, meta.label, lastRetryAfter, config.provider);
}

/**
 * Lightweight connection test using GET /models (0 generation quota burned).
 * Also caches the fetched model list and successful connection status in localStorage.
 */
export async function testByokConnection(
  config: ByokConfig
): Promise<
  | {
      ok: true;
      message: string;
      models: FetchedModelOption[];
      status: CachedConnectionStatus;
    }
  | {
      ok: false;
      error: string;
      code: ByokErrorCode;
      retryAfterSeconds?: number;
    }
> {
  if (!config.apiKey.trim()) {
    return { ok: false, error: 'Please paste an API key first.', code: 'auth' };
  }
  try {
    const models = await fetchAvailableModels(config);
    const meta = BYOK_PROVIDERS[config.provider];
    const message = `Connected to ${meta.label} — ${models.length} active model${models.length === 1 ? '' : 's'} ready (0 generation quota used).`;
    const status = saveCachedConnectionStatus(config, message, models.length);
    return { ok: true, message, models, status };
  } catch (err) {
    clearCachedConnectionStatus();
    if (err instanceof ByokError) {
      return {
        ok: false,
        error: err.message,
        code: err.code,
        retryAfterSeconds: err.retryAfterSeconds,
      };
    }
    return { ok: false, error: (err as Error).message, code: 'other' };
  }
}

export type MasterPromptRefinement = 'standard' | 'shorter' | 'detailed';

export async function generatePromptWithByok(
  config: ByokConfig,
  rawInput: string,
  options: PromptOptions,
  refinement: MasterPromptRefinement = 'standard'
): Promise<GeneratedPromptResult> {
  const isImageTarget = options.targetAI === 'image-ai';
  const lengthRule =
    refinement === 'shorter' || options.concise
      ? '- Keep every section ultra-tight and punchy (high signal, minimal fluff, under ~180 words).'
      : refinement === 'detailed'
      ? '- Make it deeply detailed with concrete sub-steps, edge cases, examples, and a strict evaluation rubric.'
      : '- Make it thorough, crisp, and production-ready without unnecessary filler.';

  const instruction = [
    'You are a Principal AI Prompt Engineer. Transform the user’s rough or Hinglish/mixed-language idea into a production-grade ENGLISH MASTER PROMPT ready to paste directly into ChatGPT, Claude, Gemini, Cursor, or Google Antigravity.',
    `Target AI format: ${options.targetAI}.`,
    isImageTarget
      ? '- Structure the visual Master Prompt with clear labeled sections: Subject & Action, Environment & Composition, Art Style & Mood, Lighting & Color Palette, Camera/Lens Specs, Constraints & Avoid (Negative Prompt), Quality Check.'
      : '- Include ALL 6 clearly labeled sections in the final Master Prompt:\n  1. Role / Persona\n  2. Objective & Context\n  3. Step-by-Step Instructions\n  4. Constraints & Guardrails (explicitly state what to avoid)\n  5. Output Format\n  6. Quality Check / Few-Shot Hint',
    lengthRule,
    options.stepByStep && !isImageTarget
      ? '- Ensure Step-by-Step Instructions break the workflow into numbered, actionable phases.'
      : '',
    options.cleanCode
      ? '- Emphasize clean, modular, strictly typed, maintainable code with validation and edge-case handling.'
      : '',
    options.outputFormat
      ? '- Specify an exact, copy-ready output schema or format in the Output Format section.'
      : '',
    options.clarifyFirst
      ? '- Instruct the AI to ask up to 3 concise clarifying questions first if critical context is missing.'
      : '',
    options.targetAI === 'claude'
      ? '- Wrap each Master Prompt section in clean XML tags (<role>, <objective_context>, <instructions>, <constraints>, <output_format>, <quality_check>).'
      : '',
    'Return ONLY a valid JSON object with no markdown fences matching:',
    '{"translatedIntent":"short English meaning","domain":"domain label","role":"assigned persona","prompt":"final ready-to-paste Master Prompt"}',
    '',
    `User input:\n${rawInput}`,
  ]
    .filter(Boolean)
    .join('\n');

  const callResult =
    config.provider === 'gemini'
      ? await callGeminiDirect(config, instruction, false)
      : await callOpenAiCompatibleDirect(
          config,
          [{ role: 'user', content: instruction }],
          1800
        );

  const jsonMatch = callResult.text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<GeneratedPromptResult>;
      const prompt = String(parsed.prompt ?? callResult.text).trim();
      return {
        prompt,
        translatedIntent: String(parsed.translatedIntent ?? rawInput).trim(),
        domain: String(parsed.domain ?? 'General Prompting').trim(),
        role: String(parsed.role ?? 'AI Specialist').trim(),
        estimatedTokens: estimateTokens(prompt),
        engine: 'live-byok',
        providerLabel: BYOK_PROVIDERS[config.provider].label,
        usedModel: callResult.usedModel,
        fallbackNotice: callResult.fallbackNotice,
      };
    } catch {
      // Fall through to plain text return
    }
  }

  return {
    prompt: callResult.text,
    translatedIntent: rawInput,
    domain: 'General Prompting',
    role: 'AI Specialist',
    estimatedTokens: estimateTokens(callResult.text),
    engine: 'live-byok',
    providerLabel: BYOK_PROVIDERS[config.provider].label,
    usedModel: callResult.usedModel,
    fallbackNotice: callResult.fallbackNotice,
  };
}

export async function analyzeImageWithByok(
  config: ByokConfig,
  dataUrl: string,
  mimeType: string,
  localBase: ImageAnalysisBreakdown,
  subjectHint: string,
  format: ImagePromptFormat
): Promise<ImageAnalysisBreakdown> {
  if (config.provider === 'groq') {
    throw new ByokError(
      'Groq default chat models are text-only. Switch to Google Gemini or a vision-enabled OpenAI-compatible model in API Settings for AI object recognition.',
      'other'
    );
  }

  const instruction = [
    'Analyze this uploaded image as a master art director and visual prompt engineer.',
    'Describe its subject, art style, lighting, composition, camera angle, mood, dominant hex color palette (5 hex codes), and a short negative prompt so its look can be recreated accurately.',
    subjectHint.trim() ? `Optional user subject hint: ${subjectHint.trim()}` : '',
    `Target prompt format: ${format}.`,
    'Return ONLY valid JSON (no markdown fences):',
    '{"subject":"...","artStyle":"...","lighting":"...","composition":"...","cameraAngle":"...","mood":"...","palette":["#000000"],"negativePrompt":"...","finalPrompt":"..."}',
  ]
    .filter(Boolean)
    .join('\n');

  const base64 = dataUrl.split(',')[1] ?? '';

  const callResult =
    config.provider === 'gemini'
      ? await callGeminiDirect(
          config,
          [
            { type: 'text', text: instruction },
            { type: 'image', data: base64, mime_type: mimeType || 'image/jpeg' },
          ],
          false
        )
      : await callOpenAiCompatibleDirect(
          config,
          [
            {
              role: 'user',
              content: [
                { type: 'text', text: instruction },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          1000
        );

  const jsonMatch = callResult.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new ByokError('Provider returned an unexpected non-JSON vision response.', 'other');
  }
  const parsed = JSON.parse(jsonMatch[0]) as Partial<ImageAnalysisBreakdown>;
  const merged: ImageAnalysisBreakdown = {
    ...localBase,
    subject: String(parsed.subject ?? localBase.subject),
    artStyle: String(parsed.artStyle ?? localBase.artStyle),
    lighting: String(parsed.lighting ?? localBase.lighting),
    composition: String(parsed.composition ?? localBase.composition),
    cameraAngle: String(parsed.cameraAngle ?? localBase.cameraAngle),
    mood: String(parsed.mood ?? localBase.mood),
    palette:
      Array.isArray(parsed.palette) && parsed.palette.length > 0
        ? parsed.palette.map(String)
        : localBase.palette,
    negativePrompt: String(parsed.negativePrompt ?? localBase.negativePrompt),
    engine: 'live-byok',
    providerLabel: BYOK_PROVIDERS[config.provider].label,
    usedModel: callResult.usedModel,
    fallbackNotice: callResult.fallbackNotice,
  };
  merged.finalPrompt =
    typeof parsed.finalPrompt === 'string' && parsed.finalPrompt.trim()
      ? parsed.finalPrompt.trim()
      : buildFormattedImagePrompt(merged, format);
  return merged;
}

export interface LiveDeepBreakdown {
  coreCapabilities: string[];
  hiddenUses: string[];
  limitations: string[];
  bestFor: string[];
  pricingReality?: string;
  providerLabel: string;
  usedModel?: string;
}

export async function generateDeepBreakdownWithByok(
  config: ByokConfig,
  subject: { name: string; provider: string; summary: string; tags: string[] }
): Promise<LiveDeepBreakdown> {
  const instruction = [
    `You are an AI analyst. Give a sharp, honest, SPECIFIC real-world breakdown for "${subject.name}" by "${subject.provider}".`,
    subject.summary ? `Known metadata: ${subject.summary}` : '',
    subject.tags.length > 0 ? `Tags/modalities: ${subject.tags.join(', ')}` : '',
    'Rules:',
    '- Do NOT write generic boilerplate that could apply to any AI.',
    '- Write concrete, actionable bullets specific to this exact tool/model.',
    'Return ONLY valid JSON with no markdown fences:',
    '{"coreCapabilities":["3-4 crisp bullets"],"hiddenUses":["3 surprising specific uses"],"limitations":["2-3 honest caveats"],"bestFor":["2-4 short audience tags"],"pricingReality":"1 short sentence"}',
  ]
    .filter(Boolean)
    .join('\n');

  const callResult =
    config.provider === 'gemini'
      ? await callGeminiDirect(config, instruction, false)
      : await callOpenAiCompatibleDirect(
          config,
          [{ role: 'user', content: instruction }],
          900
        );

  const jsonMatch = callResult.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new ByokError('Provider returned an unexpected non-JSON breakdown.', 'other');
  }
  const parsed = JSON.parse(jsonMatch[0]) as Partial<LiveDeepBreakdown>;
  return {
    coreCapabilities: Array.isArray(parsed.coreCapabilities)
      ? parsed.coreCapabilities.map(String).filter(Boolean).slice(0, 5)
      : [],
    hiddenUses: Array.isArray(parsed.hiddenUses)
      ? parsed.hiddenUses.map(String).filter(Boolean).slice(0, 4)
      : [],
    limitations: Array.isArray(parsed.limitations)
      ? parsed.limitations.map(String).filter(Boolean).slice(0, 4)
      : [],
    bestFor: Array.isArray(parsed.bestFor)
      ? parsed.bestFor.map(String).filter(Boolean).slice(0, 5)
      : [],
    pricingReality:
      typeof parsed.pricingReality === 'string' ? parsed.pricingReality.trim() : undefined,
    providerLabel: BYOK_PROVIDERS[config.provider].label,
    usedModel: callResult.usedModel,
  };
}

export interface CustomAiIdea {
  title: string;
  category: string;
  difficulty: string;
  startupCost: string;
  timeToFirstResult: string;
  whoPaysForIt: string;
  whyItFits: string;
  quickStart: string[];
}

export async function generateCustomIdeasWithByok(
  config: ByokConfig,
  prefs: { skills: string[]; goal: string; dailyTime: string; budget: string }
): Promise<CustomAiIdea[]> {
  const instruction = [
    'You are a pragmatic startup & career mentor. Suggest 4 REAL, SPECIFIC, practical money-making or skill-building ideas tailored to this exact user profile (zero generic fluff).',
    `Skills/Interests: ${prefs.skills.join(', ') || 'General'}`,
    `Goal: ${prefs.goal}`,
    `Daily Time Available: ${prefs.dailyTime}`,
    `Starting Budget: ${prefs.budget}`,
    'Return ONLY a valid JSON array with no markdown fences matching:',
    '[{"title":"...","category":"...","difficulty":"Easy|Medium|Advanced","startupCost":"₹0 / Free|Low|Medium","timeToFirstResult":"...","whoPaysForIt":"...","whyItFits":"...","quickStart":["step 1","step 2","step 3"]}]',
  ].join('\n');

  const callResult =
    config.provider === 'gemini'
      ? await callGeminiDirect(config, instruction, false)
      : await callOpenAiCompatibleDirect(
          config,
          [{ role: 'user', content: instruction }],
          1400
        );

  const arrMatch = callResult.text.match(/\[[\s\S]*\]/);
  if (!arrMatch) {
    throw new ByokError('Provider returned an unexpected non-JSON ideas list.', 'other');
  }
  const parsed = JSON.parse(arrMatch[0]) as Array<Partial<CustomAiIdea>>;
  return parsed.slice(0, 4).map((item) => ({
    title: String(item.title ?? 'Custom Idea').trim(),
    category: String(item.category ?? 'Custom').trim(),
    difficulty: String(item.difficulty ?? 'Medium').trim(),
    startupCost: String(item.startupCost ?? prefs.budget).trim(),
    timeToFirstResult: String(item.timeToFirstResult ?? '2–4 weeks').trim(),
    whoPaysForIt: String(item.whoPaysForIt ?? 'Niche clients').trim(),
    whyItFits: String(item.whyItFits ?? 'Matches your selected skills and time.').trim(),
    quickStart: Array.isArray(item.quickStart)
      ? item.quickStart.map(String).filter(Boolean).slice(0, 3)
      : [],
  }));
}

export interface VoiceChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const VOICE_ASSISTANT_SYSTEM_PROMPT =
  "You are AI Pulse's live voice assistant inside a web app. Talk like a sharp, warm, natural human peer. Reply in 1–2 crisp, conversational sentences for voice speed (structured only when asked for details). Avoid markdown symbols, bullet clutter, asterisks, or robotic filler so responses sound completely natural when spoken aloud. Match the user's language (English, Hindi, or Hinglish) naturally. STRICT HONESTY RULE: Because you run inside a web browser, you CANNOT move the OS mouse cursor, click inside external apps or websites (like YouTube), or press system Back outside AI Pulse. NEVER pretend or claim to move a mouse cursor or click external apps (never say 'mouse cursor la raha hoon, click kar deta hoon' or anything similar). If asked to control external apps or the mouse, politely say you can only navigate inside AI Pulse (open tabs like Rankings, Prompt Studio, Ideas Vault, Updates, Safety Radar, search inside AI Pulse, go back to the previous tab, or scroll the page).";

function pickFastGeminiVoiceConfig(config: ByokConfig): ByokConfig {
  if (config.provider !== 'gemini') return config;
  const cachedIds = loadCachedModels('gemini').map((m) => m.id);
  const preferredOrder = [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-2.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ];
  for (const id of preferredOrder) {
    if (cachedIds.includes(id)) return { ...config, model: id };
  }
  const anyCachedFlash = cachedIds.find((id) => /flash/i.test(id));
  if (anyCachedFlash) return { ...config, model: anyCachedFlash };
  if (/flash/i.test(config.model)) return config;
  return { ...config, model: 'gemini-2.5-flash' };
}

function pickFastGroqVoiceConfig(config: ByokConfig): ByokConfig {
  if (config.provider !== 'groq') return config;
  const cachedIds = loadCachedModels('groq').map((m) => m.id);
  const preferredOrder = [
    'llama-3.1-8b-instant',
    'llama3-8b-8192',
    'mixtral-8x7b-32768',
    'llama-3.3-70b-versatile',
  ];
  for (const id of preferredOrder) {
    if (cachedIds.includes(id)) return { ...config, model: id };
  }
  const anyInstant = cachedIds.find((id) => /instant|8b|flash|mini/i.test(id));
  if (anyInstant) return { ...config, model: anyInstant };
  return config;
}

export async function askVoiceAssistantWithByok(
  config: ByokConfig,
  query: string,
  _language: 'hinglish' | 'english',
  topModelSummary: string,
  gender: 'female' | 'male' = 'female',
  imageDataUrl?: string | null,
  history: VoiceChatMessage[] = []
): Promise<{ reply: string; usedModel?: string }> {
  const genderRule =
    gender === 'female'
      ? "STRICT FEMALE PERSONA: You are a female AI voice assistant. Whenever speaking Hindi or Hinglish, ALWAYS use feminine first-person grammar (e.g., 'kar rahi hoon', 'dekh rahi hoon', 'bata deti hoon', 'samajh gayi', 'khol rahi hoon', 'कर रही हूँ', 'देख रही हूँ', 'बता देती हूँ', 'समझ गई', 'खोल रही हूँ'). NEVER switch to masculine forms like 'kar raha hoon', 'la raha hoon', 'kar deta hoon', 'khol deta hoon', 'कर रहा हूँ', 'बता देता हूँ', or 'करता हूँ'."
      : "STRICT MALE PERSONA: You are a male AI voice assistant. Whenever speaking Hindi or Hinglish, ALWAYS use masculine first-person grammar (e.g., 'kar raha hoon', 'dekh raha hoon', 'bata deta hoon', 'samajh gaya', 'khol raha hoon'). NEVER use feminine forms like 'kar rahi hoon', 'bata deti hoon', or 'samajh gayi'.";

  const systemPrompt = [
    VOICE_ASSISTANT_SYSTEM_PROMPT,
    genderRule,
    imageDataUrl
      ? 'The user shared their current screen or a screenshot. Look closely at what is visible on screen and answer naturally and accurately.'
      : '',
    topModelSummary
      ? `Optional dashboard context (mention only when relevant): ${topModelSummary}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const recentHistory = history
    .filter((m) => m.content && m.content.trim())
    .slice(-10);

  let callResult: DirectCallResult;
  if (config.provider === 'gemini') {
    const fastConfig = pickFastGeminiVoiceConfig(config);
    const historyBlock = recentHistory.length
      ? [
          'Recent conversation:',
          ...recentHistory.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.trim()}`),
        ].join('\n')
      : '';
    const geminiPrompt = [systemPrompt, historyBlock, `User: ${query}`]
      .filter(Boolean)
      .join('\n\n');

    if (imageDataUrl) {
      const base64 = imageDataUrl.split(',')[1] ?? '';
      const mimeMatch = imageDataUrl.match(/^data:([^;]+);base64,/);
      const mimeType = mimeMatch?.[1] || 'image/jpeg';
      callResult = await callGeminiDirect(
        fastConfig,
        [
          { type: 'text', text: geminiPrompt },
          { type: 'image', data: base64, mime_type: mimeType },
        ],
        false,
        200
      );
    } else {
      callResult = await callGeminiDirect(fastConfig, geminiPrompt, false, 150);
    }
  } else {
    const fastConfig = pickFastGroqVoiceConfig(config);
    const openAiMessages: Array<Record<string, unknown>> = [
      { role: 'system', content: systemPrompt },
      ...recentHistory.map((m) => ({ role: m.role, content: m.content.trim() })),
    ];
    if (imageDataUrl && config.provider !== 'groq') {
      openAiMessages.push({
        role: 'user',
        content: [
          { type: 'text', text: query },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      });
      callResult = await callOpenAiCompatibleDirect(fastConfig, openAiMessages, 200);
    } else {
      openAiMessages.push({ role: 'user', content: query });
      callResult = await callOpenAiCompatibleDirect(fastConfig, openAiMessages, 150);
    }
  }

  const cleanedReply = callResult.text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~#>]+/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    reply: cleanedReply,
    usedModel: callResult.usedModel,
  };
}

export interface ScreenScamAnalysis {
  threatDetected: boolean;
  severity: 'safe' | 'caution' | 'high';
  reason: string;
  spokenWarning: string;
}

export async function inspectScreenFrameForScamWithByok(
  config: ByokConfig,
  dataUrl: string,
  language: 'hinglish' | 'english'
): Promise<ScreenScamAnalysis> {
  if (config.provider === 'groq') {
    throw new ByokError(
      'Screen-Share Scam Guard needs a vision-capable Gemini or OpenAI-compatible key.',
      'other'
    );
  }
  const base64 = dataUrl.split(',')[1] ?? '';
  const spokenLang =
    language === 'hinglish'
      ? 'Write spokenWarning in short urgent Hinglish (1 sentence, Roman script).'
      : 'Write spokenWarning in short urgent English (1 sentence).';
  const instruction = [
    'You are a real-time phishing & scam screen guard inspecting a single transient desktop screenshot.',
    'Check carefully for: fake/typosquat URLs, fake UPI/banking/KYC/refund pages, gift-card scams, fake tech-support/virus popups, crypto drainers, or suspicious credential login prompts.',
    'If the screen looks normal (dashboard, coding, YouTube, docs, blank desktop), mark threatDetected=false.',
    spokenLang,
    'Return ONLY valid JSON with no markdown fences:',
    '{"threatDetected":false,"severity":"safe|caution|high","reason":"short 1-line note","spokenWarning":"empty string if safe"}',
  ].join('\n');

  const callResult =
    config.provider === 'gemini'
      ? await callGeminiDirect(
          config,
          [
            { type: 'text', text: instruction },
            { type: 'image', data: base64, mime_type: 'image/jpeg' },
          ],
          false
        )
      : await callOpenAiCompatibleDirect(
          config,
          [
            {
              role: 'user',
              content: [
                { type: 'text', text: instruction },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          240
        );

  const jsonMatch = callResult.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      threatDetected: false,
      severity: 'safe',
      reason: 'No phishing indicators detected.',
      spokenWarning: '',
    };
  }
  const parsed = JSON.parse(jsonMatch[0]) as Partial<ScreenScamAnalysis>;
  const severity =
    parsed.severity === 'high' || parsed.severity === 'caution' ? parsed.severity : 'safe';
  return {
    threatDetected: Boolean(parsed.threatDetected) && severity !== 'safe',
    severity,
    reason: String(parsed.reason ?? 'Checked frame — looks normal.').trim(),
    spokenWarning: String(parsed.spokenWarning ?? '').trim(),
  };
}
