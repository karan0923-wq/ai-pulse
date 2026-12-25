import { CURATED_MANUAL_INSIGHTS } from '../data/curatedManualInsights';
import type { AIModel, FreeTool } from '../types/aiPulse';

export type FrontierTierLevel = 0 | 1 | 2 | 3 | 4;

export interface FrontierTierInfo {
  level: FrontierTierLevel;
  shortLabel: string;
  label: string;
  fullLabel: string;
  reason: string;
}

export interface ManualCapabilityGuide {
  tier: FrontierTierInfo;
  isCurated: boolean;
  coreCapabilities: string[];
  hiddenUses: string[];
  limitations: string[];
  bestFor: string[];
  pricingReality: string;
}

export const FRONTIER_TIERS: Array<{
  level: FrontierTierLevel;
  shortLabel: string;
  label: string;
  desc: string;
}> = [
  {
    level: 0,
    shortLabel: 'T0',
    label: 'Everyday Helper',
    desc: 'Quick lookups, simple edits, templates, or lightweight single-purpose utilities.',
  },
  {
    level: 1,
    shortLabel: 'T1',
    label: 'Smart Copilot',
    desc: 'Fast daily assistant for writing, code autocomplete, or focused creative tasks.',
  },
  {
    level: 2,
    shortLabel: 'T2',
    label: 'Deep Reasoning / Pro',
    desc: 'Strong multi-step analysis, complex coding, long context, or pro-grade media.',
  },
  {
    level: 3,
    shortLabel: 'T3',
    label: 'Autonomous Agent',
    desc: 'Plans, uses tools/browsers/files, and executes multi-step workflows with minimal guidance.',
  },
  {
    level: 4,
    shortLabel: 'T4',
    label: 'Frontier / Beyond Expectations',
    desc: 'Top-tier global intelligence, research-grade reasoning, or breakthrough multimodal output.',
  },
];

function makeTier(level: FrontierTierLevel, reason: string): FrontierTierInfo {
  const meta = FRONTIER_TIERS[level];
  return {
    level,
    shortLabel: meta.shortLabel,
    label: meta.label,
    fullLabel: `Tier ${level}: ${meta.label}`,
    reason,
  };
}

export function getModelFrontierTier(model: AIModel): FrontierTierInfo {
  const aa = model.intelligenceIndex ?? 0;
  const elo = model.arenaElo ?? 0;
  const coding = model.codingScore ?? 0;
  const tags = `${model.name} ${model.bestFor.join(' ')} ${model.strengths.join(' ')}`.toLowerCase();
  const isAgentic = /\b(agent|agentic|autonomous|computer use|tool use|deep research|swe|terminal)\b/.test(tags);

  if (aa >= 56 || elo >= 1500) {
    return makeTier(
      4,
      `Ranks at the global frontier (${aa ? `AA v5.1: ${aa}` : `Arena Elo: ${elo}`}) for hard reasoning, research, and complex real-world execution.`
    );
  }
  if (aa >= 46 || elo >= 1410 || (isAgentic && coding >= 60)) {
    return makeTier(
      3,
      isAgentic
        ? 'Built for multi-step autonomous tasks, tool calling, and end-to-end engineering workflows.'
        : `High-capability model (${aa ? `AA v5.1: ${aa}` : `Coding: ${coding}`}) strong enough for agentic workflows and heavy synthesis.`
    );
  }
  if (
    aa >= 36 ||
    coding >= 45 ||
    model.modalities.includes('Video') ||
    (model.modalities.includes('Audio') && !model.intelligenceIndex)
  ) {
    return makeTier(
      2,
      model.modalities.includes('Video')
        ? 'Delivers pro-level generative video quality beyond basic template editors.'
        : `Strong reasoning and production performance (${aa ? `AA v5.1: ${aa}` : 'specialist media model'}) for serious daily work.`
    );
  }
  if (model.ttftSeconds <= 0.5 || aa >= 26 || model.throughputTps >= 140) {
    return makeTier(
      1,
      `Fast, cost-efficient copilot (~${model.throughputTps} tok/s) ideal for high-volume assistance and rapid iteration.`
    );
  }
  return makeTier(
    0,
    'Lightweight everyday helper suited for simple summaries, drafts, and low-cost utility tasks.'
  );
}

const TOOL_TIER_OVERRIDES: Array<{ match: RegExp; level: FrontierTierLevel; reason: string }> = [
  { match: /\b(chatgpt pro|claude|google gemini|perplexity|deepseek)\b/i, level: 4, reason: 'Leading global assistant platform combining frontier reasoning, research, multimodal input, and massive ecosystem reach.' },
  { match: /\b(chatgpt)\b/i, level: 4, reason: 'All-in-one frontier assistant handling reasoning, voice, coding, web search, files, and media generation.' },
  { match: /\b(google antigravity|cursor|windsurf|claude code|cline|lovable|bolt\.new|replit|devin)\b/i, level: 3, reason: 'Agentic coding environment that plans, edits multi-file projects, runs commands, and ships apps autonomously.' },
  { match: /\b(n8n|zapier|make\.com|manus|operator)\b/i, level: 3, reason: 'Automates multi-step workflows across external apps, webhooks, APIs, and browsers with minimal manual steps.' },
  { match: /\b(sora|veo|runway|kling|hailuo|midjourney|flux|elevenlabs|suno|udio|notebooklm)\b/i, level: 2, reason: 'Category-leading specialist delivering studio-grade creative or research outputs well above basic templates.' },
  { match: /\b(github copilot|v0|framer|gamma|descript|opusclip|vizard|quso|canva|adobe firefly|ideogram|leonardo|recraft|grammarly|deepl|notion ai)\b/i, level: 1, reason: 'High-leverage smart copilot that speeds up focused daily creation, editing, or coding workflows.' },
  { match: /\b(ollama|lm studio|comfyui|open webui|hugging face)\b/i, level: 2, reason: 'Powerful local/open-source infrastructure letting you run and customize serious AI models privately on your own hardware.' },
];

export function getToolFrontierTier(tool: FreeTool): FrontierTierInfo {
  const override = TOOL_TIER_OVERRIDES.find((o) => o.match.test(tool.name));
  if (override) return makeTier(override.level, override.reason);

  const blob = `${tool.name} ${tool.description} ${tool.tags.join(' ')} ${tool.categories.join(' ')}`.toLowerCase();
  if (/\b(autonomous|agent|agentic|ide|workflow|automation)\b/.test(blob)) {
    return makeTier(3, 'Executes multi-step tasks, code edits, or cross-app automations beyond single-turn chat.');
  }
  if (/\b(reasoning|deep research|video generation|voice clone|music|3d|local llm|open source)\b/.test(blob)) {
    return makeTier(2, 'Handles complex specialist workflows like research synthesis, rich media generation, or local model execution.');
  }
  if (/\b(copilot|editing|writing|seo|design|presentation|clipping|shorts|transcription|translation|summary)\b/.test(blob)) {
    return makeTier(1, 'Focused productivity copilot built to accelerate specific everyday creator, student, or work tasks.');
  }
  return makeTier(0, 'Lightweight helper utility for quick, focused tasks with minimal setup.');
}

function findCuratedEntry(haystack: string) {
  return CURATED_MANUAL_INSIGHTS.find((entry) => entry.match.test(haystack)) ?? null;
}

function deriveBestForFromModel(model: AIModel): string[] {
  const out = new Set<string>();
  const blob = `${model.name} ${model.bestFor.join(' ')} ${model.strengths.join(' ')}`.toLowerCase();
  if ((model.codingScore !== null && model.codingScore >= 45) || /code|swe|terminal|dev/.test(blob)) {
    out.add('Developers');
  }
  if (model.modalities.includes('Video') || model.modalities.includes('Audio') || /image|video|music|creative|writing/.test(blob)) {
    out.add('Content Creators');
  }
  if (model.pricingTier === 'Free' || model.pricingTier === 'Ultra-Low' || model.pricingTier === 'Budget') {
    out.add('Students');
  }
  if ((model.intelligenceIndex ?? 0) >= 44 || model.contextWindow >= 500_000 || /research|enterprise|analysis|agent/.test(blob)) {
    out.add('Businesses & Founders');
  }
  if (model.modalities.includes('Search') || /research|science|math|reasoning/.test(blob)) {
    out.add('Researchers');
  }
  if (out.size === 0) {
    out.add('AI Enthusiasts');
    out.add('Everyday Users');
  }
  return Array.from(out);
}

/**
 * Honest metadata-only fallback for brand-new auto-discovered API models
 * (zero repeated generic boilerplate).
 */
function buildAutoDerivedModelGuide(model: AIModel, tier: FrontierTierInfo, pricingReality: string): ManualCapabilityGuide {
  const coreCapabilities: string[] = [];
  if (model.strengths.length > 0) {
    coreCapabilities.push(...model.strengths);
  } else {
    coreCapabilities.push(
      `Supports ${model.modalities.join(', ')} with up to ${model.contextWindow.toLocaleString()} context tokens (${model.maxOutputTokens.toLocaleString()} max output).`
    );
    if (model.bestFor.length > 0) {
      coreCapabilities.push(`Tagged in live metadata for: ${model.bestFor.join(', ')}.`);
    }
    if (model.parameters) {
      coreCapabilities.push(`Listed architecture/size: ${model.parameters} (${model.licenseName}).`);
    }
  }

  const hiddenUses: string[] = [
    `No curated deep notes yet for ${model.name} — click "Ask AI for Deep Breakdown" below (using your BYOK key) to generate model-specific real-world workflows on demand.`,
  ];

  if (model.contextWindow >= 128_000) {
    hiddenUses.push(
      `Listed ${Math.round(model.contextWindow / 1000)}K context window fits multi-document comparisons or long repository files in a single call.`
    );
  }
  if (model.licenseType === 'Open') {
    hiddenUses.push(
      `Published as ${model.licenseType} (${model.licenseName}), allowing inspection or self-hosted testing subject to license terms.`
    );
  }

  return {
    tier,
    isCurated: false,
    coreCapabilities,
    hiddenUses,
    limitations:
      model.limitations.length > 0
        ? model.limitations
        : [
            `Auto-discovered from ${model.sourceTag}; independent benchmark scores and real-world caveats are not yet verified.`,
          ],
    bestFor: deriveBestForFromModel(model),
    pricingReality,
  };
}

export function buildModelManualGuide(model: AIModel): ManualCapabilityGuide {
  const tier = getModelFrontierTier(model);
  const pricingReality =
    model.pricingTier === 'Free'
      ? 'Free / Open-Weights ($0 token API cost on listed tier). Self-hosting still requires your own hardware or cloud GPU.'
      : model.inputPricePer1M === 0 && model.outputPricePer1M === 0
      ? model.pricingNote || 'Listed at $0 token cost (check official provider limits for ongoing usage quotas).'
      : `Paid API pricing: $${model.inputPricePer1M.toFixed(2)}/1M input · $${model.outputPricePer1M.toFixed(2)}/1M output (${model.pricingTier} tier).${model.pricingNote ? ` ${model.pricingNote}` : ''}`;

  const curated = findCuratedEntry(`${model.name} ${model.provider} ${model.apiId}`);
  if (curated) {
    // Prefer model-specific strengths when present alongside curated highlights, keeping lists concise & unique
    const mergedCore =
      model.strengths.length > 0 && !model.autoDiscovered
        ? Array.from(new Set([...model.strengths, ...curated.coreCapabilities])).slice(0, 5)
        : curated.coreCapabilities;

    const mergedLimits =
      model.limitations.length > 0 && !model.autoDiscovered
        ? Array.from(new Set([...model.limitations, ...curated.limitations])).slice(0, 3)
        : curated.limitations;

    return {
      tier,
      isCurated: true,
      coreCapabilities: mergedCore,
      hiddenUses: curated.hiddenUses,
      limitations: mergedLimits,
      bestFor: curated.bestFor ?? deriveBestForFromModel(model),
      pricingReality: curated.pricingReality ?? pricingReality,
    };
  }

  return buildAutoDerivedModelGuide(model, tier, pricingReality);
}

export function buildToolManualGuide(tool: FreeTool): ManualCapabilityGuide {
  const tier = getToolFrontierTier(tool);
  const desc = (tool.description || tool.summary || '').trim();

  let pricingReality: string;
  if (tool.pricingType === 'free') {
    pricingReality = `${tool.pricingLabel || '100% Free'} — genuinely free with no required subscription payment (open-source self-hosting may still need your own GPU/CPU).`;
  } else if (tool.pricingType === 'freemium') {
    pricingReality = `${tool.pricingLabel || 'Freemium'} — usable on an ongoing free tier with recurring daily/monthly limits; heavier quotas require upgrading.`;
  } else {
    pricingReality = tool.trialBadge
      ? `Paid (${tool.trialBadge}) — strictly a limited trial/one-time credit demo, not permanently free.`
      : 'Paid — requires a subscription or pay-as-you-go API credits.';
  }

  const curated = findCuratedEntry(`${tool.name} ${tool.provider} ${tool.officialUrl}`);
  if (curated) {
    const core = Array.from(new Set([desc, ...curated.coreCapabilities].filter(Boolean))).slice(0, 5);
    return {
      tier,
      isCurated: true,
      coreCapabilities: core,
      hiddenUses: curated.hiddenUses,
      limitations: curated.limitations,
      bestFor: curated.bestFor ?? ['AI Enthusiasts', 'Everyday Users'],
      pricingReality: curated.pricingReality ?? pricingReality,
    };
  }

  // Honest metadata-derived fallback for custom/uncurated directory tools (no repetitive tag-dump boilerplate)
  const coreCapabilities: string[] = [];
  if (desc) coreCapabilities.push(desc);
  if (tool.categories.length > 0) {
    coreCapabilities.push(`Primary focus area${tool.categories.length > 1 ? 's' : ''}: ${tool.categories.join(', ')}.`);
  }

  const bestForSet = new Set<string>();
  const cats = tool.categories.join(' ').toLowerCase();
  if (cats.includes('coding')) bestForSet.add('Developers');
  if (cats.includes('image') || cats.includes('video') || cats.includes('audio')) bestForSet.add('Content Creators');
  if (cats.includes('research') || tool.pricingType !== 'paid') bestForSet.add('Students');
  if (cats.includes('productivity')) bestForSet.add('Businesses & Founders');
  if (bestForSet.size === 0) bestForSet.add('AI Enthusiasts');

  return {
    tier,
    isCurated: false,
    coreCapabilities,
    hiddenUses: [
      `No curated deep tips recorded yet for ${tool.name} — click "Ask AI for Deep Breakdown" below (requires your BYOK key) for live tool-specific ideas.`,
    ],
    limitations: [
      tool.pricingType === 'paid'
        ? tool.trialBadge
          ? `Limited to ${tool.trialBadge} before paid billing is required.`
          : 'Requires a paid subscription or API billing.'
        : tool.pricingType === 'freemium'
        ? 'Free plan includes recurring quota, speed, or export caps.'
        : 'Review privacy settings and verify outputs before relying on results for critical work.',
    ],
    bestFor: Array.from(bestForSet),
    pricingReality,
  };
}
