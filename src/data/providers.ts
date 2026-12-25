import type { ProviderId } from '../types/aiPulse';

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  shortName: string;
  color: string;
  bgClass: string;
  website: string;
  changelogUrl: string;
}

export const PROVIDERS: Record<ProviderId, ProviderMeta> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    color: '#10b981',
    bgClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    website: 'https://openai.com',
    changelogUrl: 'https://openai.com/api/changelog/',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    shortName: 'Claude',
    color: '#f59e0b',
    bgClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    website: 'https://anthropic.com',
    changelogUrl: 'https://platform.claude.com/docs/release-notes',
  },
  google: {
    id: 'google',
    name: 'Google DeepMind',
    shortName: 'Gemini',
    color: '#3b82f6',
    bgClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    website: 'https://ai.google.dev',
    changelogUrl: 'https://ai.google.dev/gemini-api/docs/release-notes',
  },
  meta: {
    id: 'meta',
    name: 'Meta / Muse',
    shortName: 'Meta/Llama',
    color: '#06b6d4',
    bgClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    website: 'https://ai.meta.com',
    changelogUrl: 'https://ai.meta.com/blog/',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    color: '#6366f1',
    bgClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    website: 'https://www.deepseek.com',
    changelogUrl: 'https://api-docs.deepseek.com/changelog',
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    shortName: 'Perplexity',
    color: '#14b8a6',
    bgClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    website: 'https://www.perplexity.ai',
    changelogUrl: 'https://www.perplexity.ai/changelog',
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    shortName: 'xAI',
    color: '#a1a1aa',
    bgClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
    website: 'https://x.ai',
    changelogUrl: 'https://x.ai',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    color: '#f97316',
    bgClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    website: 'https://mistral.ai',
    changelogUrl: 'https://docs.mistral.ai/res/release-notes/',
  },
  qwen: {
    id: 'qwen',
    name: 'Alibaba Qwen',
    shortName: 'Qwen',
    color: '#a855f7',
    bgClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    website: 'https://qwenlm.github.io',
    changelogUrl: 'https://www.alibabacloud.com',
  },
  moonshot: {
    id: 'moonshot',
    name: 'Moonshot AI',
    shortName: 'Kimi',
    color: '#ec4899',
    bgClass: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
    website: 'https://platform.moonshot.ai',
    changelogUrl: 'https://platform.moonshot.ai',
  },
  zhipu: {
    id: 'zhipu',
    name: 'Zhipu AI',
    shortName: 'GLM',
    color: '#84cc16',
    bgClass: 'bg-lime-500/15 text-lime-400 border-lime-500/30',
    website: 'https://bigmodel.cn',
    changelogUrl: 'https://bigmodel.cn',
  },
  cohere: {
    id: 'cohere',
    name: 'Cohere',
    shortName: 'Cohere',
    color: '#5eead4',
    bgClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    website: 'https://cohere.com',
    changelogUrl: 'https://docs.cohere.com/changelog',
  },
  amazon: {
    id: 'amazon',
    name: 'Amazon',
    shortName: 'Nova',
    color: '#f59e0b',
    bgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    website: 'https://aws.amazon.com/bedrock/nova/',
    changelogUrl: 'https://aws.amazon.com/bedrock/nova/',
  },
  microsoft: {
    id: 'microsoft',
    name: 'Microsoft',
    shortName: 'Phi',
    color: '#0ea5e9',
    bgClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    website: 'https://azure.microsoft.com/en-us/products/phi',
    changelogUrl: 'https://azure.microsoft.com/en-us/products/phi',
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA',
    shortName: 'Nemotron',
    color: '#76b900',
    bgClass: 'bg-lime-500/15 text-lime-400 border-lime-500/30',
    website: 'https://developer.nvidia.com/nemotron',
    changelogUrl: 'https://build.nvidia.com',
  },
  minimax: {
    id: 'minimax',
    name: 'MiniMax',
    shortName: 'MiniMax',
    color: '#f43f5e',
    bgClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    website: 'https://www.minimax.io',
    changelogUrl: 'https://www.minimax.io',
  },
  '01ai': {
    id: '01ai',
    name: '01.AI',
    shortName: 'Yi',
    color: '#2dd4bf',
    bgClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    website: 'https://www.lingyiwanwu.com',
    changelogUrl: 'https://platform.lingyiwanwu.com',
  },
  runway: {
    id: 'runway',
    name: 'Runway',
    shortName: 'Runway',
    color: '#c084fc',
    bgClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    website: 'https://runwayml.com',
    changelogUrl: 'https://runwayml.com/research',
  },
  midjourney: {
    id: 'midjourney',
    name: 'Midjourney',
    shortName: 'Midjourney',
    color: '#818cf8',
    bgClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    website: 'https://www.midjourney.com',
    changelogUrl: 'https://docs.midjourney.com',
  },
  bfl: {
    id: 'bfl',
    name: 'Black Forest Labs',
    shortName: 'FLUX',
    color: '#e879f9',
    bgClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    website: 'https://blackforestlabs.ai',
    changelogUrl: 'https://blackforestlabs.ai',
  },
  elevenlabs: {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    shortName: 'ElevenLabs',
    color: '#22d3ee',
    bgClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    website: 'https://elevenlabs.io',
    changelogUrl: 'https://elevenlabs.io/docs/changelog',
  },
  suno: {
    id: 'suno',
    name: 'Suno',
    shortName: 'Suno',
    color: '#fb7185',
    bgClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    website: 'https://suno.com',
    changelogUrl: 'https://suno.com',
  },
  kling: {
    id: 'kling',
    name: 'Kling AI',
    shortName: 'Kling',
    color: '#34d399',
    bgClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    website: 'https://klingai.com',
    changelogUrl: 'https://klingai.com',
  },
  luma: {
    id: 'luma',
    name: 'Luma AI',
    shortName: 'Luma',
    color: '#60a5fa',
    bgClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    website: 'https://lumalabs.ai',
    changelogUrl: 'https://lumalabs.ai/dream-machine',
  },
};

export const PROVIDER_LIST = Object.values(PROVIDERS);

export function getProviderColor(providerId: string): string {
  const known = (PROVIDERS as Record<string, ProviderMeta | undefined>)[providerId];
  if (known) return known.color;
  let hash = 0;
  for (let i = 0; i < providerId.length; i++) {
    hash = (hash * 31 + providerId.charCodeAt(i)) % 360;
  }
  return `hsl(${hash}, 68%, 58%)`;
}
