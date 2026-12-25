/**
 * AI Pulse — Real Live Sync Engine (Zero External Dependencies)
 * Fetches verified public RSS/Atom feeds + OpenRouter live models API,
 * normalizes entries into AI Pulse schemas, deduplicates by SHA-256 hash,
 * and persists snapshots to data/live-sync.json.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
export const SOURCES_PATH = path.join(__dirname, 'sources.json');
export const DATA_DIR = path.join(ROOT, 'data');
export const LIVE_SYNC_PATH = path.join(DATA_DIR, 'live-sync.json');
export const SYNC_CONFIG_PATH = path.join(DATA_DIR, 'sync-config.json');
export const SEED_MODELS_PATH = path.join(ROOT, 'src', 'data', 'models.json');

const USER_AGENT = 'AI-Pulse-Dashboard/1.0 (+https://localhost)';

const TRACKED_OR_PREFIXES = {
  openai: { provider: 'OpenAI', providerId: 'openai', open: false },
  anthropic: { provider: 'Anthropic', providerId: 'anthropic', open: false },
  google: { provider: 'Google', providerId: 'google', open: false },
  deepseek: { provider: 'DeepSeek', providerId: 'deepseek', open: true },
  'meta-llama': { provider: 'Meta / Muse', providerId: 'meta', open: true },
  meta: { provider: 'Meta / Muse', providerId: 'meta', open: false },
  'x-ai': { provider: 'xAI', providerId: 'xai', open: false },
  mistralai: { provider: 'Mistral AI', providerId: 'mistral', open: false },
  qwen: { provider: 'Alibaba Qwen', providerId: 'qwen', open: true },
  perplexity: { provider: 'Perplexity', providerId: 'perplexity', open: false },
  moonshotai: { provider: 'Moonshot AI', providerId: 'moonshot', open: true },
  'z-ai': { provider: 'Zhipu AI', providerId: 'zhipu', open: true },
  cohere: { provider: 'Cohere', providerId: 'cohere', open: false },
  amazon: { provider: 'Amazon', providerId: 'amazon', open: false },
  microsoft: { provider: 'Microsoft', providerId: 'microsoft', open: true },
  nvidia: { provider: 'NVIDIA', providerId: 'nvidia', open: true },
  minimax: { provider: 'MiniMax', providerId: 'minimax', open: true },
  '01-ai': { provider: '01.AI', providerId: '01ai', open: true },
};

function decodeEntities(str) {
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

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt) return decodeEntities(alt[1]).trim();
  const any = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return any ? decodeEntities(any[1]).trim() : '';
}

function toIsoDate(dateStr) {
  if (!dateStr) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeHash(provider, title, date) {
  return crypto
    .createHash('sha256')
    .update(`${provider}|${title}|${date}`.toLowerCase().trim())
    .digest('hex')
    .slice(0, 14);
}

function inferCategories(text) {
  const t = text.toLowerCase();
  const cats = new Set();
  if (/reason|think|math|hle|research|science|benchmark|eval|frontier/.test(t)) cats.add('Reasoning');
  if (/code|codex|sdk|cli|developer|github|pull request|refactor|swe|terminal|mcp|api/.test(t)) cats.add('Coding');
  if (/search|web|citation|browse|ground/.test(t)) cats.add('Search');
  if (/vision|video|audio|voice|image|multimodal|speech|music|banana|screen/.test(t)) cats.add('Multimodal');
  if (/agent|autonomous|workflow|tool|browser|computer|oversight/.test(t)) cats.add('Agents');
  if (/pric|cost|discount|cheap|cache|tier|free|rate|billing|token/.test(t)) cats.add('Pricing');
  if (cats.size === 0) cats.add('Agents');
  return Array.from(cats);
}

function inferProvider(text, fallbackProvider) {
  const lower = `${fallbackProvider} ${text}`.toLowerCase();
  if (lower.includes('openai') || lower.includes('chatgpt') || lower.includes('codex'))
    return { provider: 'OpenAI', providerId: 'openai' };
  if (lower.includes('anthropic') || lower.includes('claude'))
    return { provider: 'Anthropic', providerId: 'anthropic' };
  if (lower.includes('google') || lower.includes('gemini') || lower.includes('deepmind') || lower.includes('gemma'))
    return { provider: 'Google', providerId: 'google' };
  if (lower.includes('perplexity') || lower.includes('sonar'))
    return { provider: 'Perplexity', providerId: 'perplexity' };
  if (lower.includes('meta') || lower.includes('llama') || lower.includes('muse'))
    return { provider: 'Meta / Muse', providerId: 'meta' };
  if (lower.includes('deepseek'))
    return { provider: 'DeepSeek', providerId: 'deepseek' };
  if (lower.includes('mistral'))
    return { provider: 'Mistral AI', providerId: 'mistral' };
  if (lower.includes('qwen') || lower.includes('alibaba'))
    return { provider: 'Alibaba Qwen', providerId: 'qwen' };
  if (lower.includes('xai') || lower.includes('grok'))
    return { provider: 'xAI', providerId: 'xai' };
  if (lower.includes('moonshot') || lower.includes('kimi'))
    return { provider: 'Moonshot AI', providerId: 'moonshot' };
  if (lower.includes('zhipu') || lower.includes('glm'))
    return { provider: 'Zhipu AI', providerId: 'zhipu' };
  if (lower.includes('ollama'))
    return { provider: 'Meta / Muse', providerId: 'meta' };
  return { provider: 'OpenAI', providerId: 'openai' };
}

function inferPricingTier(inputPer1M, outputPer1M) {
  if (inputPer1M === 0 && outputPer1M === 0) return 'Free';
  const blended = (inputPer1M * 3 + outputPer1M) / 4;
  if (blended < 0.5) return 'Ultra-Low';
  if (blended < 1.8) return 'Budget';
  if (blended < 5.5) return 'Mid';
  return 'Frontier';
}

function roundPrice(num) {
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num < 0.1) return Number(num.toFixed(4));
  return Number(num.toFixed(3));
}

function parseRssUpdates(xml, source, maxItems = 6) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const results = [];
  for (const block of blocks.slice(0, maxItems)) {
    const title = stripHtml(extractTag(block, 'title'));
    if (!title) continue;
    const link = stripHtml(extractTag(block, 'link')) || source.url;
    const desc = stripHtml(extractTag(block, 'description') || extractTag(block, 'content:encoded'));
    const pubDate = extractTag(block, 'pubDate') || extractTag(block, 'dc:date');
    const date = toIsoDate(pubDate);
    const { provider, providerId } =
      source.provider !== 'Multi-Lab'
        ? inferProvider(source.provider, source.provider)
        : inferProvider(`${title} ${desc}`, 'Meta / Muse');

    const summary = desc ? (desc.length > 260 ? `${desc.slice(0, 257).trim()}...` : desc) : `Published via ${source.name}.`;
    const categories = inferCategories(`${title} ${desc}`);
    const impact =
      /launch|introduc|announc|releas|new model|gpt-|gemini|claude|deepseek|qwen|mistral/i.test(title)
        ? 'Major'
        : /pric|discount|cost|free|cache/i.test(title)
        ? 'Price Drop'
        : 'Standard';

    results.push({
      id: `live-${makeHash(provider, title, date)}`,
      title: source.id === 'src-huggingface-rss' ? `[Open Ecosystem] ${title}` : title,
      provider: source.id === 'src-huggingface-rss' ? inferProvider(`${title} ${desc}`, 'DeepSeek').provider : provider,
      providerId: source.id === 'src-huggingface-rss' ? inferProvider(`${title} ${desc}`, 'DeepSeek').providerId : providerId,
      categories,
      date,
      impact,
      summary,
      affectedModels: [],
      metricBadge: 'Live RSS',
      officialUrl: link,
      sourceTag: source.name,
    });
  }
  return results;
}

function parseAtomUpdates(xml, source, maxItems = 4) {
  const blocks = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const results = [];
  for (const block of blocks.slice(0, maxItems)) {
    const rawTitle = stripHtml(extractTag(block, 'title'));
    if (!rawTitle) continue;
    const link = extractAtomLink(block) || source.url;
    const content = stripHtml(extractTag(block, 'content') || extractTag(block, 'summary'));
    const updated = extractTag(block, 'updated') || extractTag(block, 'published');
    const date = toIsoDate(updated);
    const { provider, providerId } = inferProvider(source.provider, source.provider);

    const prefix =
      source.id === 'src-claude-code-atom'
        ? `Claude Code ${rawTitle}`
        : source.id === 'src-ollama-atom'
        ? `Ollama ${rawTitle}`
        : source.id === 'src-gemini-sdk-atom'
        ? `Gemini JS SDK ${rawTitle}`
        : source.id === 'src-mistral-sdk-atom'
        ? `Mistral TS SDK ${rawTitle}`
        : `${source.name}: ${rawTitle}`;

    const summary = content
      ? content.length > 240
        ? `${content.slice(0, 237).trim()}...`
        : content
      : `Release ${rawTitle} published on GitHub.`;

    results.push({
      id: `live-${makeHash(source.id, rawTitle, date)}`,
      title: prefix,
      provider,
      providerId,
      categories: inferCategories(`${prefix} ${content}`),
      date,
      impact: 'Standard',
      summary,
      affectedModels:
        source.id === 'src-claude-code-atom'
          ? ['Claude Opus 5.5', 'Claude Sonnet 5.5']
          : source.id === 'src-gemini-sdk-atom'
          ? ['Gemini 4 Carbon (High)', 'Gemini 4 Neon (Xhigh)']
          : source.id === 'src-mistral-sdk-atom'
          ? ['Mistral Large 4', 'Mistral Small 4']
          : ['Llama 4 Maverick', 'Qwen4-35B-A3B'],
      metricBadge: rawTitle.slice(0, 20),
      officialUrl: link,
      sourceTag: source.name,
    });
  }
  return results;
}

function normalizeOpenRouterModels(payload, seedModels) {
  const rawList = Array.isArray(payload?.data) ? payload.data : [];
  const seedByApiSlug = new Map();
  for (const m of seedModels) {
    seedByApiSlug.set(String(m.apiId).toLowerCase(), m);
    seedByApiSlug.set(String(m.id).toLowerCase(), m);
  }

  const pricePatches = [];
  const newModels = [];
  const releaseUpdates = [];
  const seenBaseNames = new Set();
  const today = new Date().toISOString().slice(0, 10);

  // Sort newest first so we discover brand-new flagship drops first
  const sorted = [...rawList].sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0));

  for (const item of sorted) {
    const rawId = String(item?.id ?? '');
    // Skip routing aliases, batch/tee/free/nitro variants to avoid duplicate noise
    if (!rawId || rawId.startsWith('~') || rawId.includes(':')) continue;
    const [prefix, modelSlug] = rawId.split('/');
    const meta = TRACKED_OR_PREFIXES[prefix];
    if (!meta || !modelSlug) continue;

    const inputPer1M = roundPrice(Number(item.pricing?.prompt ?? 0) * 1_000_000);
    const outputPer1M = roundPrice(Number(item.pricing?.completion ?? 0) * 1_000_000);
    const cacheReadRaw = item.pricing?.input_cache_read;
    const cachedInputPer1M =
      cacheReadRaw !== undefined && cacheReadRaw !== null && Number(cacheReadRaw) >= 0
        ? roundPrice(Number(cacheReadRaw) * 1_000_000)
        : null;
    const contextWindow = Number(item.context_length ?? 0);
    const maxOutputTokens = Number(item.top_provider?.max_completion_tokens ?? 32768) || 32768;
    const releaseDate = item.created
      ? new Date(Number(item.created) * 1000).toISOString().slice(0, 10)
      : today;

    // 1. Check if this matches an existing curated seed model -> patch live price/context/verified date
    const matchedSeed =
      seedByApiSlug.get(modelSlug.toLowerCase()) ||
      seedByApiSlug.get(rawId.toLowerCase()) ||
      (modelSlug === 'deepseek-v4.1-flash-1214' ? seedByApiSlug.get('deepseek-v4.1-flash') : null) ||
      (modelSlug === 'muse-wonder' ? seedByApiSlug.get('muse-wonder-full') : null);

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

    // 2. Otherwise collect newest tracked-lab models not in seed (cap at 10 crisp recent entries)
    if (newModels.length >= 10) continue;
    const cleanName = String(item.name ?? modelSlug).replace(/^[^:]+:\s*/, '').trim();
    const dedupeKey = `${prefix}:${slugify(cleanName)}`;
    if (seenBaseNames.has(dedupeKey)) continue;
    // Skip clearly specialized non-chat utility variants unless notable
    if (/(embed|rerank|guard|moderation|whisper|tts|stt)/i.test(rawId)) continue;
    seenBaseNames.add(dedupeKey);

    const inputMods = Array.isArray(item.architecture?.input_modalities)
      ? item.architecture.input_modalities
      : ['text'];
    const modalities = ['Text'];
    if (inputMods.includes('image')) modalities.push('Vision');
    if (inputMods.includes('audio')) modalities.push('Audio');
    if (inputMods.includes('video')) modalities.push('Video');
    if (/code|coder|flash|pro|gpt|claude|gemini|deepseek|qwen/i.test(modelSlug)) modalities.push('Code');

    const desc = stripHtml(item.description ?? '').slice(0, 220);
    const id = `live-or-${slugify(rawId)}`;
    const pricingTier = inferPricingTier(inputPer1M, outputPer1M);

    newModels.push({
      id,
      name: cleanName,
      apiId: modelSlug,
      provider: meta.provider,
      providerId: meta.providerId,
      family: cleanName.split(' ').slice(0, 2).join(' '),
      releaseDate,
      intelligenceIndex: null, // Honest: OpenRouter does not provide AA v5.1 scores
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
      pricingNote: 'Live pricing & context synced automatically from OpenRouter public models API.',
      licenseType: meta.open ? 'Open' : 'Proprietary',
      licenseName: meta.open ? 'Open Weights (Check Card)' : 'Commercial API',
      parameters: 'See Model Card',
      modalities: Array.from(new Set(modalities)),
      bestFor: ['Newly Released', pricingTier === 'Ultra-Low' || pricingTier === 'Budget' ? 'Cost Efficient' : 'Frontier API'],
      strengths: [
        desc || `Auto-discovered live release from ${meta.provider} via OpenRouter API.`,
        `Live context window: ${contextWindow.toLocaleString()} tokens`,
      ],
      limitations: [
        'AA v5.1 & Arena Elo scores appear once independent benchmark leaderboards publish them.',
        'TTFT/throughput figures are default tier estimates until measured.',
      ],
      sourceTag: 'OpenRouter Live API',
      confidence: 'verified',
      lastVerified: today,
      officialUrl: `https://openrouter.ai/${rawId}`,
      liveSynced: true,
    });

    if (releaseUpdates.length < 6) {
      releaseUpdates.push({
        id: `live-model-${makeHash(meta.provider, cleanName, releaseDate)}`,
        title: `New model detected: ${meta.provider} — ${cleanName}`,
        provider: meta.provider,
        providerId: meta.providerId,
        categories: inferCategories(`${cleanName} ${desc} ${modalities.join(' ')}`),
        date: releaseDate,
        impact: 'Major',
        summary:
          desc ||
          `Auto-detected in OpenRouter public models feed with ${contextWindow.toLocaleString()} token context at $${inputPer1M}/$${outputPer1M} per 1M tokens.`,
        affectedModels: [cleanName],
        metricBadge: `$${inputPer1M}/$${outputPer1M} · Live`,
        officialUrl: `https://openrouter.ai/${rawId}`,
        sourceTag: 'OpenRouter Live API',
      });
    }
  }

  return { pricePatches, newModels, releaseUpdates, totalCatalogCount: rawList.length };
}

export async function runLiveSync({ writeToDisk = true } = {}) {
  const startedAt = Date.now();
  const sources = JSON.parse(await fs.readFile(SOURCES_PATH, 'utf8'));
  const enabledSources = sources.filter((s) => s.enabled);

  let seedModels = [];
  try {
    seedModels = JSON.parse(await fs.readFile(SEED_MODELS_PATH, 'utf8'));
  } catch {
    seedModels = [];
  }

  const sourceStatuses = [];
  let pricePatches = [];
  let newModels = [];
  let updates = [];
  let openRouterCount = 0;

  await Promise.allSettled(
    enabledSources.map(async (source) => {
      const t0 = Date.now();
      try {
        const res = await fetch(source.url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, application/xml, text/xml, */*' },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          sourceStatuses.push({
            ...source,
            lastRun: new Date().toISOString(),
            lastStatus: 'error',
            httpStatus: res.status,
            durationMs: Date.now() - t0,
            sampleItemsDetected: 0,
            error: `HTTP ${res.status}`,
          });
          return;
        }

        if (source.parserStrategy === 'openrouter-json') {
          const payload = await res.json();
          const parsed = normalizeOpenRouterModels(payload, seedModels);
          pricePatches = parsed.pricePatches;
          newModels = parsed.newModels;
          updates.push(...parsed.releaseUpdates);
          openRouterCount = parsed.totalCatalogCount;
          sourceStatuses.push({
            ...source,
            lastRun: new Date().toISOString(),
            lastStatus: 'ok',
            httpStatus: res.status,
            durationMs: Date.now() - t0,
            sampleItemsDetected: parsed.pricePatches.length + parsed.newModels.length,
            error: null,
          });
        } else if (source.parserStrategy === 'atom-xml') {
          const xml = await res.text();
          const items = parseAtomUpdates(xml, source, 4);
          updates.push(...items);
          sourceStatuses.push({
            ...source,
            lastRun: new Date().toISOString(),
            lastStatus: 'ok',
            httpStatus: res.status,
            durationMs: Date.now() - t0,
            sampleItemsDetected: items.length,
            error: null,
          });
        } else {
          const xml = await res.text();
          const items = parseRssUpdates(xml, source, 5);
          updates.push(...items);
          sourceStatuses.push({
            ...source,
            lastRun: new Date().toISOString(),
            lastStatus: 'ok',
            httpStatus: res.status,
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
          error: err?.message ?? 'Fetch failed',
        });
      }
    })
  );

  // Deduplicate updates by id and sort newest first
  const dedupedUpdates = Array.from(new Map(updates.map((u) => [u.id, u])).values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  // Preserve original source order
  const orderMap = new Map(enabledSources.map((s, idx) => [s.id, idx]));
  sourceStatuses.sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));

  const okCount = sourceStatuses.filter((s) => s.lastStatus === 'ok').length;
  const errCount = sourceStatuses.filter((s) => s.lastStatus === 'error').length;

  const snapshot = {
    lastSyncAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    pricePatches,
    newModels,
    updates: dedupedUpdates,
    sourceStatuses,
    summary: {
      sourcesOk: okCount,
      sourcesFailed: errCount,
      openRouterCatalog: openRouterCount,
      patchedSeedModels: pricePatches.length,
      discoveredNewModels: newModels.length,
      liveUpdatesCount: dedupedUpdates.length,
    },
  };

  if (writeToDisk) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const serialized = JSON.stringify(snapshot, null, 2);
    const tmpPath = `${LIVE_SYNC_PATH}.tmp`;
    try {
      await fs.writeFile(tmpPath, serialized, 'utf8');
      await fs.rename(tmpPath, LIVE_SYNC_PATH);
    } catch {
      // Windows antivirus / indexer can briefly lock rename targets; fall back cleanly to direct write
      try {
        await fs.unlink(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      await fs.writeFile(LIVE_SYNC_PATH, serialized, 'utf8');
    }
  }

  return snapshot;
}

export async function readCachedLiveSnapshot() {
  try {
    const raw = await fs.readFile(LIVE_SYNC_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function readSyncConfig() {
  const defaultInterval = Math.max(1, Number(process.env.SYNC_INTERVAL_MINUTES ?? 15) || 15);
  try {
    const raw = await fs.readFile(SYNC_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      intervalMinutes: Math.max(1, Math.min(1440, Number(parsed.intervalMinutes) || defaultInterval)),
    };
  } catch {
    return { enabled: true, intervalMinutes: defaultInterval };
  }
}

export async function saveSyncConfig(config) {
  const normalized = {
    enabled: Boolean(config.enabled),
    intervalMinutes: Math.max(1, Math.min(1440, Number(config.intervalMinutes) || 15)),
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SYNC_CONFIG_PATH, JSON.stringify(normalized, null, 2), 'utf8');
  return normalized;
}
