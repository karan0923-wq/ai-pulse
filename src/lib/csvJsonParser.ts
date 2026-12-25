import type {
  AIModel,
  ChangelogUpdate,
  DataConfidence,
  LicenseCategory,
  Modality,
  ParsedImportResult,
  PricingTier,
  ProviderId,
  UpdateCategory,
  ValidationIssue,
} from '../types/aiPulse';
import { slugify } from './format';

const VALID_PROVIDER_IDS: ProviderId[] = [
  'openai',
  'google',
  'anthropic',
  'perplexity',
  'meta',
  'deepseek',
  'xai',
  'mistral',
  'qwen',
  'moonshot',
  'zhipu',
  'cohere',
  'amazon',
  'microsoft',
  'nvidia',
  'minimax',
  '01ai',
  'runway',
  'midjourney',
  'bfl',
  'elevenlabs',
  'suno',
  'kling',
  'luma',
];

const VALID_PRICING_TIERS: PricingTier[] = [
  'Free',
  'Ultra-Low',
  'Budget',
  'Mid',
  'Frontier',
  'Enterprise',
];

const VALID_CATEGORIES: UpdateCategory[] = [
  'Reasoning',
  'Coding',
  'Search',
  'Multimodal',
  'Agents',
  'Pricing',
];

const VALID_MODALITIES: Modality[] = ['Text', 'Vision', 'Audio', 'Video', 'Search', 'Code', 'Edge'];

function inferProviderId(provider: string): ProviderId {
  const lower = provider.toLowerCase();
  if (lower.includes('openai') || lower.includes('chatgpt') || lower.includes('sora')) return 'openai';
  if (lower.includes('google') || lower.includes('gemini') || lower.includes('gemma') || lower.includes('veo')) return 'google';
  if (lower.includes('anthropic') || lower.includes('claude')) return 'anthropic';
  if (lower.includes('perplexity') || lower.includes('sonar')) return 'perplexity';
  if (lower.includes('meta') || lower.includes('muse') || lower.includes('llama')) return 'meta';
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower.includes('xai') || lower.includes('grok')) return 'xai';
  if (lower.includes('mistral')) return 'mistral';
  if (lower.includes('qwen') || lower.includes('alibaba')) return 'qwen';
  if (lower.includes('moonshot') || lower.includes('kimi')) return 'moonshot';
  if (lower.includes('zhipu') || lower.includes('glm')) return 'zhipu';
  if (lower.includes('cohere')) return 'cohere';
  if (lower.includes('amazon') || lower.includes('nova') || lower.includes('bedrock')) return 'amazon';
  if (lower.includes('microsoft') || lower.includes('phi')) return 'microsoft';
  if (lower.includes('nvidia') || lower.includes('nemotron')) return 'nvidia';
  if (lower.includes('minimax') || lower.includes('hailuo')) return 'minimax';
  if (lower.includes('01.ai') || lower.includes('01ai') || lower.includes('yi-')) return '01ai';
  if (lower.includes('runway')) return 'runway';
  if (lower.includes('midjourney')) return 'midjourney';
  if (lower.includes('black forest') || lower.includes('flux')) return 'bfl';
  if (lower.includes('elevenlabs') || lower.includes('eleven labs')) return 'elevenlabs';
  if (lower.includes('suno')) return 'suno';
  if (lower.includes('kling') || lower.includes('kuaishou')) return 'kling';
  if (lower.includes('luma')) return 'luma';
  return 'openai';
}

function inferPricingTier(input: number, output: number): PricingTier {
  if (input === 0 && output === 0) return 'Free';
  const blended = (input * 3 + output) / 4;
  if (blended < 0.5) return 'Ultra-Low';
  if (blended < 1.8) return 'Budget';
  if (blended < 5.5) return 'Mid';
  return 'Frontier';
}

/** RFC-4180 CSV parser supporting quoted commas, escaped quotes, and CRLF */
export function parseCsvRows(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = input.replace(/^\uFEFF/, '').trim();
  if (!normalized) return [];

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = cells[idx] ?? '';
    });
    return obj;
  });
}

function toNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toList(val: unknown, separator = /[;|]/): string[] {
  if (Array.isArray(val)) return val.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof val === 'string') {
    return val
      .split(separator)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseRawRecords(raw: string, format: 'json' | 'csv'): Record<string, unknown>[] {
  if (format === 'csv') return parseCsvRows(raw);
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.models)) return parsed.models;
    if (Array.isArray(parsed.updates)) return parsed.updates;
    return [parsed];
  }
  throw new Error('JSON must be an object or an array of objects.');
}

export function parseModelsImport(
  raw: string,
  format: 'json' | 'csv',
  existingIds: Set<string>
): ParsedImportResult<AIModel> {
  const issues: ValidationIssue[] = [];
  let records: Record<string, unknown>[] = [];
  try {
    records = parseRawRecords(raw, format);
  } catch (err) {
    return {
      items: [],
      issues: [{ row: 0, field: format.toUpperCase(), message: (err as Error).message, severity: 'error' }],
      newCount: 0,
      updateCount: 0,
    };
  }

  if (records.length === 0) {
    return {
      items: [],
      issues: [{ row: 0, field: 'input', message: 'No rows detected. Check headers or JSON syntax.', severity: 'error' }],
      newCount: 0,
      updateCount: 0,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const items: AIModel[] = [];
  let newCount = 0;
  let updateCount = 0;

  records.forEach((rec, idx) => {
    const rowNum = idx + 1;
    const name = String(rec.name ?? '').trim();
    const provider = String(rec.provider ?? '').trim();
    if (!name) {
      issues.push({ row: rowNum, field: 'name', message: 'Missing required model name.', severity: 'error' });
      return;
    }
    if (!provider) {
      issues.push({ row: rowNum, field: 'provider', message: `Missing provider for "${name}".`, severity: 'error' });
      return;
    }

    const id = String(rec.id ?? slugify(name)).trim() || slugify(name);
    const rawProviderId = String(rec.providerId ?? '').trim() as ProviderId;
    const providerId = VALID_PROVIDER_IDS.includes(rawProviderId)
      ? rawProviderId
      : inferProviderId(provider);

    const inputPrice = toNumberOrNull(rec.inputPricePer1M) ?? 0;
    const outputPrice = toNumberOrNull(rec.outputPricePer1M) ?? 0;
    const rawTier = String(rec.pricingTier ?? '').trim() as PricingTier;
    const pricingTier = VALID_PRICING_TIERS.includes(rawTier)
      ? rawTier
      : inferPricingTier(inputPrice, outputPrice);

    const rawLicense = String(rec.licenseType ?? 'Proprietary').toLowerCase();
    const licenseType: LicenseCategory = rawLicense.startsWith('open') ? 'Open' : 'Proprietary';

    const rawConfidence = String(rec.confidence ?? 'estimated').toLowerCase();
    const confidence: DataConfidence = rawConfidence === 'verified' ? 'verified' : 'estimated';

    const contextWindow = toNumberOrNull(rec.contextWindow) ?? 128000;
    if (contextWindow < 1024) {
      issues.push({
        row: rowNum,
        field: 'contextWindow',
        message: `"${name}": contextWindow (${contextWindow}) looks unusually low; verify token units.`,
        severity: 'warning',
      });
    }

    const modalities = toList(rec.modalities).filter((m): m is Modality =>
      VALID_MODALITIES.includes(m as Modality)
    );

    const model: AIModel = {
      id,
      name,
      apiId: String(rec.apiId ?? id).trim(),
      provider,
      providerId,
      family: String(rec.family ?? name.split(' ').slice(0, 2).join(' ')).trim(),
      releaseDate: String(rec.releaseDate ?? today).trim(),
      intelligenceIndex: toNumberOrNull(rec.intelligenceIndex),
      arenaElo: toNumberOrNull(rec.arenaElo),
      codingScore: toNumberOrNull(rec.codingScore),
      codingBenchmarkLabel: String(rec.codingBenchmarkLabel ?? 'Imported Metric').trim(),
      visionScore: toNumberOrNull(rec.visionScore),
      visionBenchmarkLabel: String(rec.visionBenchmarkLabel ?? 'Imported / Unspecified').trim(),
      contextWindow,
      maxOutputTokens: toNumberOrNull(rec.maxOutputTokens) ?? 32768,
      ttftSeconds: toNumberOrNull(rec.ttftSeconds) ?? 1.0,
      throughputTps: toNumberOrNull(rec.throughputTps) ?? 100,
      pricingTier,
      inputPricePer1M: inputPrice,
      outputPricePer1M: outputPrice,
      cachedInputPricePer1M: toNumberOrNull(rec.cachedInputPricePer1M),
      pricingNote: rec.pricingNote ? String(rec.pricingNote) : undefined,
      licenseType,
      licenseName: String(rec.licenseName ?? (licenseType === 'Open' ? 'Open Weights' : 'Commercial API')).trim(),
      parameters: rec.parameters ? String(rec.parameters) : 'Undisclosed',
      modalities: modalities.length > 0 ? modalities : ['Text'],
      bestFor: toList(rec.bestFor).length > 0 ? toList(rec.bestFor) : ['General Purpose'],
      strengths: toList(rec.strengths).length > 0 ? toList(rec.strengths) : ['Imported via Admin Drawer'],
      limitations: toList(rec.limitations).length > 0 ? toList(rec.limitations) : ['Verify benchmarks after import'],
      sourceTag: String(rec.sourceTag ?? 'Manual Import').trim(),
      confidence,
      lastVerified: String(rec.lastVerified ?? today).trim(),
      officialUrl: String(rec.officialUrl ?? 'https://example.com').trim(),
    };

    if (existingIds.has(id)) updateCount++;
    else newCount++;
    items.push(model);
  });

  return { items, issues, newCount, updateCount };
}

export function parseUpdatesImport(
  raw: string,
  format: 'json' | 'csv',
  existingIds: Set<string>
): ParsedImportResult<ChangelogUpdate> {
  const issues: ValidationIssue[] = [];
  let records: Record<string, unknown>[] = [];
  try {
    records = parseRawRecords(raw, format);
  } catch (err) {
    return {
      items: [],
      issues: [{ row: 0, field: format.toUpperCase(), message: (err as Error).message, severity: 'error' }],
      newCount: 0,
      updateCount: 0,
    };
  }

  if (records.length === 0) {
    return {
      items: [],
      issues: [{ row: 0, field: 'input', message: 'No rows detected. Check headers or JSON syntax.', severity: 'error' }],
      newCount: 0,
      updateCount: 0,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const items: ChangelogUpdate[] = [];
  let newCount = 0;
  let updateCount = 0;

  records.forEach((rec, idx) => {
    const rowNum = idx + 1;
    const title = String(rec.title ?? '').trim();
    const provider = String(rec.provider ?? '').trim();
    const summary = String(rec.summary ?? '').trim();

    if (!title) {
      issues.push({ row: rowNum, field: 'title', message: 'Missing required update title.', severity: 'error' });
      return;
    }
    if (!provider) {
      issues.push({ row: rowNum, field: 'provider', message: `Missing provider for "${title}".`, severity: 'error' });
      return;
    }
    if (!summary) {
      issues.push({
        row: rowNum,
        field: 'summary',
        message: `Empty summary for "${title}" — defaulting to title.`,
        severity: 'warning',
      });
    }

    const id = String(rec.id ?? `upd-${slugify(title).slice(0, 32)}`).trim();
    const rawProviderId = String(rec.providerId ?? '').trim() as ProviderId;
    const providerId = VALID_PROVIDER_IDS.includes(rawProviderId)
      ? rawProviderId
      : inferProviderId(provider);

    const rawCats = toList(rec.categories);
    const categories = rawCats.filter((c): c is UpdateCategory =>
      VALID_CATEGORIES.includes(c as UpdateCategory)
    );
    if (categories.length === 0) {
      issues.push({
        row: rowNum,
        field: 'categories',
        message: `No matching category on "${title}"; assigned "Reasoning".`,
        severity: 'warning',
      });
    }

    const rawImpact = String(rec.impact ?? 'Standard');
    const impact: ChangelogUpdate['impact'] =
      rawImpact === 'Major' || rawImpact === 'Price Drop' ? rawImpact : 'Standard';

    const update: ChangelogUpdate = {
      id,
      title,
      provider,
      providerId,
      categories: categories.length > 0 ? categories : ['Reasoning'],
      date: String(rec.date ?? today).trim(),
      impact,
      summary: summary || title,
      affectedModels: toList(rec.affectedModels),
      metricBadge: rec.metricBadge ? String(rec.metricBadge).trim() : undefined,
      officialUrl: String(rec.officialUrl ?? 'https://example.com').trim(),
      sourceTag: String(rec.sourceTag ?? 'Manual Import').trim(),
    };

    if (existingIds.has(id)) updateCount++;
    else newCount++;
    items.push(update);
  });

  return { items, issues, newCount, updateCount };
}

function escapeCsvCell(value: unknown): string {
  const str = Array.isArray(value) ? value.join('|') : String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function modelsToCsv(models: AIModel[]): string {
  const headers: (keyof AIModel)[] = [
    'id',
    'name',
    'apiId',
    'provider',
    'providerId',
    'releaseDate',
    'intelligenceIndex',
    'arenaElo',
    'codingScore',
    'visionScore',
    'contextWindow',
    'ttftSeconds',
    'throughputTps',
    'pricingTier',
    'inputPricePer1M',
    'outputPricePer1M',
    'licenseType',
    'licenseName',
    'modalities',
    'sourceTag',
    'confidence',
    'lastVerified',
    'officialUrl',
  ];
  const lines = [headers.join(',')];
  models.forEach((m) => {
    lines.push(headers.map((h) => escapeCsvCell(m[h])).join(','));
  });
  return lines.join('\n');
}

export function updatesToCsv(updates: ChangelogUpdate[]): string {
  const headers: (keyof ChangelogUpdate)[] = [
    'id',
    'date',
    'provider',
    'impact',
    'title',
    'categories',
    'affectedModels',
    'metricBadge',
    'summary',
    'sourceTag',
    'officialUrl',
  ];
  const lines = [headers.join(',')];
  updates.forEach((u) => {
    lines.push(headers.map((h) => escapeCsvCell(u[h])).join(','));
  });
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAMPLE_MODEL_JSON = JSON.stringify(
  [
    {
      id: 'llama-4-scout-turbo',
      name: 'Llama 4 Scout Turbo',
      apiId: 'llama-4-scout-turbo',
      provider: 'Meta / Muse',
      providerId: 'meta',
      releaseDate: '2026-12-19',
      intelligenceIndex: 47,
      arenaElo: 1492,
      codingScore: 86,
      visionScore: 85,
      contextWindow: 1500000,
      maxOutputTokens: 65536,
      ttftSeconds: 0.24,
      throughputTps: 270,
      pricingTier: 'Ultra-Low',
      inputPricePer1M: 0.18,
      outputPricePer1M: 0.54,
      licenseType: 'Open',
      licenseName: 'Meta Community License',
      modalities: ['Text', 'Vision', 'Code'],
      bestFor: ['Ultra-Long Context', 'Fast Open Weights'],
      sourceTag: 'Sample Import',
      confidence: 'estimated',
      lastVerified: '2026-12-20',
      officialUrl: 'https://ai.meta.com/blog/',
    },
  ],
  null,
  2
);

export const SAMPLE_MODEL_CSV = `id,name,provider,releaseDate,intelligenceIndex,arenaElo,codingScore,visionScore,contextWindow,ttftSeconds,throughputTps,pricingTier,inputPricePer1M,outputPricePer1M,licenseType,licenseName,modalities,sourceTag,confidence,lastVerified,officialUrl
qwen4-max-preview,Qwen4 Max Preview,Alibaba Qwen,2026-12-18,56,1522,91,88,1000000,0.94,112,Budget,1.10,3.30,Proprietary,Commercial API,Text|Vision|Code,Sample CSV Import,estimated,2026-12-20,https://www.alibabacloud.com`;

export const SAMPLE_UPDATE_JSON = JSON.stringify(
  [
    {
      id: 'upd-sample-dec-20',
      title: 'DeepSeek introduces cached-input batch discount for V4.1-Flash',
      provider: 'DeepSeek',
      providerId: 'deepseek',
      categories: ['Pricing', 'Coding'],
      date: '2026-12-20',
      impact: 'Price Drop',
      summary: 'Sample imported update: batch API jobs using prompt caching receive reduced input rates for repository-scale code reviews.',
      affectedModels: ['DeepSeek-V4.1-Flash 1214'],
      metricBadge: 'Sample Import',
      officialUrl: 'https://api-docs.deepseek.com/changelog',
      sourceTag: 'Sample Import',
    },
  ],
  null,
  2
);

export const SAMPLE_UPDATE_CSV = `id,date,provider,impact,title,categories,affectedModels,metricBadge,summary,sourceTag,officialUrl
upd-sample-perplexity-csv,2026-12-19,Perplexity,Standard,"Perplexity adds CSV export connector to Deep Research",Search|Agents,Sonar Deep Research,CSV Connector,"Sample CSV changelog entry demonstrating multi-category import.",Sample CSV Import,https://docs.perplexity.ai/changelog`;
