import seedDirectory from './aiDirectory.json';
import { PROVIDERS } from './providers';
import type { FreeTool } from '../types/aiPulse';

export type ThreatCategory =
  | 'Typosquat / Phishing'
  | 'Fake Mobile Apps'
  | 'Malicious Extensions'
  | 'Unofficial Installers'
  | 'Crypto / Wallet Drainers'
  | 'Cracked / Mod Scams';

export type ThreatSeverity = 'high' | 'caution';

export interface VerifiedOfficialEntry {
  id: string;
  brand: string;
  domain: string;
  officialUrl: string;
  category: string;
  providerId?: string;
  aliases: string[];
}

export interface TrustedPlatformEntry {
  id: string;
  brand: string;
  domain: string;
  officialUrl: string;
  category: string;
  aliases: string[];
  isMultiTenantHost?: boolean;
}

export const TRUSTED_MAJOR_PLATFORMS: TrustedPlatformEntry[] = [
  { id: 'plat-youtube', brand: 'YouTube', domain: 'youtube.com', officialUrl: 'https://www.youtube.com/', category: 'Video Platform', aliases: ['youtube', 'youtobe'] },
  { id: 'plat-google', brand: 'Google', domain: 'google.com', officialUrl: 'https://www.google.com/', category: 'Major Tech Platform', aliases: ['google', 'gogle'] },
  { id: 'plat-github', brand: 'GitHub', domain: 'github.com', officialUrl: 'https://github.com/', category: 'Developer Platform', aliases: ['github'] },
  { id: 'plat-microsoft', brand: 'Microsoft', domain: 'microsoft.com', officialUrl: 'https://www.microsoft.com/', category: 'Major Tech Platform', aliases: ['microsoft', 'microsft'] },
  { id: 'plat-apple', brand: 'Apple', domain: 'apple.com', officialUrl: 'https://www.apple.com/', category: 'Major Tech Platform', aliases: ['apple', 'icloud'] },
  { id: 'plat-amazon', brand: 'Amazon', domain: 'amazon.com', officialUrl: 'https://www.amazon.com/', category: 'Major Tech Platform', aliases: ['amazon'] },
  { id: 'plat-wikipedia', brand: 'Wikipedia', domain: 'wikipedia.org', officialUrl: 'https://www.wikipedia.org/', category: 'Knowledge Platform', aliases: ['wikipedia', 'wikimedia'] },
  { id: 'plat-instagram', brand: 'Instagram', domain: 'instagram.com', officialUrl: 'https://www.instagram.com/', category: 'Social Platform', aliases: ['instagram', 'instagarm'] },
  { id: 'plat-linkedin', brand: 'LinkedIn', domain: 'linkedin.com', officialUrl: 'https://www.linkedin.com/', category: 'Professional Network', aliases: ['linkedin'] },
  { id: 'plat-reddit', brand: 'Reddit', domain: 'reddit.com', officialUrl: 'https://www.reddit.com/', category: 'Community Platform', aliases: ['reddit'] },
  { id: 'plat-x', brand: 'X', domain: 'x.com', officialUrl: 'https://x.com/', category: 'Social Platform', aliases: [] },
  { id: 'plat-cloudflare', brand: 'Cloudflare', domain: 'cloudflare.com', officialUrl: 'https://www.cloudflare.com/', category: 'Web Infrastructure', aliases: ['cloudflare'] },
  { id: 'plat-netlify', brand: 'Netlify', domain: 'netlify.app', officialUrl: 'https://www.netlify.com/', category: 'Hosting Platform', aliases: ['netlify'], isMultiTenantHost: true },
  { id: 'plat-vercel', brand: 'Vercel', domain: 'vercel.app', officialUrl: 'https://vercel.com/', category: 'Hosting Platform', aliases: ['vercel'], isMultiTenantHost: true },
];

export interface ThreatPatternEntry {
  id: string;
  title: string;
  category: ThreatCategory;
  severity: ThreatSeverity;
  examplePattern: string;
  howItWorks: string;
  howToStaySafe: string;
  verifiedAlternativeLabel: string;
  verifiedAlternativeUrl: string;
  tags: string[];
}

export const THREAT_CATEGORIES: Array<'All' | ThreatCategory> = [
  'All',
  'Typosquat / Phishing',
  'Fake Mobile Apps',
  'Malicious Extensions',
  'Unofficial Installers',
  'Crypto / Wallet Drainers',
  'Cracked / Mod Scams',
];

export const DEMO_SCAN_SAMPLES: Array<{ label: string; value: string; hint: 'safe' | 'risk' | 'caution' }> = [
  { label: 'youtube.com', value: 'https://youtube.com', hint: 'safe' },
  { label: 'chatgpt.com', value: 'https://chatgpt.com', hint: 'safe' },
  { label: 'antigravity.google', value: 'https://antigravity.google/', hint: 'safe' },
  { label: 'youtobe.com', value: 'youtobe.com', hint: 'risk' },
  { label: 'chatgbt.com', value: 'chatgbt.com', hint: 'risk' },
  { label: 'openai-free-download.xyz', value: 'openai-free-download.xyz', hint: 'risk' },
  { label: 'midjourney-apk.net', value: 'midjourney-apk.net', hint: 'risk' },
  { label: 'http://claude-cracked.top/setup.exe', value: 'http://claude-cracked.top/setup.exe', hint: 'risk' },
  { label: 'my-new-ai-notes.com', value: 'https://my-new-ai-notes.com', hint: 'caution' },
];

export const SUSPICIOUS_EXTENSIONS = [
  'exe',
  'apk',
  'xapk',
  'msi',
  'bat',
  'cmd',
  'ps1',
  'vbs',
  'scr',
  'dmg',
  'pkg',
  'zip',
  'rar',
  '7z',
  'tar',
  'crx',
  'sh',
  'iso',
] as const;

export const RISKY_TLDS = new Set<string>([
  'xyz',
  'top',
  'click',
  'loan',
  'zip',
  'mov',
  'shop',
  'info',
  'gq',
  'tk',
  'ml',
  'cf',
  'ga',
  'buzz',
  'icu',
  'rest',
  'cam',
  'monster',
  'fit',
  'quest',
  'support',
  'cfd',
  'sbs',
  'live',
  'online',
  'site',
  'vip',
  'club',
  'fun',
  'space',
  'pw',
]);

export const URL_SHORTENERS = new Set<string>([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'is.gd',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  'ow.ly',
  'tiny.cc',
  'rebrand.ly',
]);

export const LURE_KEYWORDS: Array<{ term: string; pattern: RegExp; weight: number; reason: string }> = [
  { term: 'cracked', pattern: /\b(crack|cracked|keygen|nulled|pirat(ed|e)|warez|patcher)\b/i, weight: 32, reason: 'Piracy/crack lure terms are commonly bundled with trojans and info-stealers.' },
  { term: 'mod apk', pattern: /\b(mod[\s-]*apk|apk[\s-]*mod|modded|unlocked[\s-]*apk)\b/i, weight: 34, reason: 'Modified APK downloads bypass app-store signing and often contain spyware or adware.' },
  { term: 'free download', pattern: /\b(free[\s_-]*download|download[\s_-]*free|offline[\s_-]*installer|full[\s_-]*version[\s_-]*free)\b/i, weight: 24, reason: '"Free download / offline installer" phrasing is heavily abused by fake AI wrapper sites.' },
  { term: 'unlimited free', pattern: /\b(unlimited[\s_-]*free|free[\s_-]*pro|pro[\s_-]*free|free[\s_-]*plus|no[\s_-]*limit[\s_-]*free|free[\s_-]*credits?[\s_-]*hack)\b/i, weight: 26, reason: '"Unlimited free / free Pro" claims frequently disguise phishing pages or token stealers.' },
  { term: 'crypto drainer', pattern: /\b(airdrop|claim[\s_-]*token|connect[\s_-]*wallet|seed[\s_-]*phrase|wallet[\s_-]*drainer|presale|token[\s_-]*claim|free[\s_-]*coin|gpt[\s_-]*coin|openai[\s_-]*coin)\b/i, weight: 42, reason: 'Crypto/wallet lure language indicates high risk of wallet-drainer or phishing scams.' },
  { term: 'account phishing', pattern: /\b(login[\s_-]*verify|verify[\s_-]*account|update[\s_-]*billing|suspended|urgent[\s_-]*login|reset[\s_-]*access|gift[\s_-]*card|giveaway)\b/i, weight: 28, reason: 'Urgent verification or giveaway phrasing is a classic credential-phishing indicator.' },
  { term: 'api key lure', pattern: /\b(free[\s_-]*api[\s_-]*key|leaked[\s_-]*api|shared[\s_-]*keys?|api[\s_-]*generator)\b/i, weight: 24, reason: 'Unofficial "free/shared API key" offers often harvest user credentials or spread malware.' },
];

const EXTRA_CORE_DOMAINS: Array<{
  brand: string;
  domain: string;
  officialUrl: string;
  category: string;
  providerId?: string;
  aliases: string[];
}> = [
  { brand: 'OpenAI', domain: 'openai.com', officialUrl: 'https://openai.com/', category: 'Frontier Lab', providerId: 'openai', aliases: ['openai', 'open-ai', 'gpt', 'sora'] },
  { brand: 'ChatGPT', domain: 'chatgpt.com', officialUrl: 'https://chatgpt.com/', category: 'AI Assistant', providerId: 'openai', aliases: ['chatgpt', 'chat-gpt', 'chatgbt', 'gpt5', 'gpt6'] },
  { brand: 'Anthropic', domain: 'anthropic.com', officialUrl: 'https://anthropic.com/', category: 'Frontier Lab', providerId: 'anthropic', aliases: ['anthropic', 'claude'] },
  { brand: 'Claude', domain: 'claude.ai', officialUrl: 'https://claude.ai/', category: 'AI Assistant', providerId: 'anthropic', aliases: ['claude', 'claud', 'claudeai', 'claude-code'] },
  { brand: 'Google Gemini', domain: 'gemini.google.com', officialUrl: 'https://gemini.google.com/', category: 'AI Assistant', providerId: 'google', aliases: ['gemini', 'bard', 'google-gemini'] },
  { brand: 'Google AI Studio', domain: 'aistudio.google.com', officialUrl: 'https://aistudio.google.com/', category: 'Developer Platform', providerId: 'google', aliases: ['aistudio', 'google-ai-studio'] },
  { brand: 'Google Antigravity', domain: 'antigravity.google', officialUrl: 'https://antigravity.google/', category: 'AI Coding / Agentic IDE', providerId: 'google', aliases: ['antigravity', 'google-antigravity'] },
  { brand: 'Google DeepMind', domain: 'deepmind.google', officialUrl: 'https://deepmind.google/', category: 'Research Lab', providerId: 'google', aliases: ['deepmind', 'veo'] },
  { brand: 'NotebookLM', domain: 'notebooklm.google', officialUrl: 'https://notebooklm.google/', category: 'Research', providerId: 'google', aliases: ['notebooklm'] },
  { brand: 'Perplexity', domain: 'perplexity.ai', officialUrl: 'https://www.perplexity.ai/', category: 'AI Search', providerId: 'perplexity', aliases: ['perplexity', 'perplex', 'pplx'] },
  { brand: 'DeepSeek', domain: 'deepseek.com', officialUrl: 'https://www.deepseek.com/', category: 'Frontier Lab', providerId: 'deepseek', aliases: ['deepseek', 'deep-seek', 'deepseak'] },
  { brand: 'Meta AI', domain: 'meta.ai', officialUrl: 'https://www.meta.ai/', category: 'AI Assistant', providerId: 'meta', aliases: ['metaai', 'llama', 'muse'] },
  { brand: 'Grok / xAI', domain: 'grok.com', officialUrl: 'https://grok.com/', category: 'AI Assistant', providerId: 'xai', aliases: ['grok', 'xai'] },
  { brand: 'xAI', domain: 'x.ai', officialUrl: 'https://x.ai/', category: 'Frontier Lab', providerId: 'xai', aliases: ['xai'] },
  { brand: 'Mistral AI', domain: 'mistral.ai', officialUrl: 'https://mistral.ai/', category: 'Frontier Lab', providerId: 'mistral', aliases: ['mistral', 'lechat', 'codestral'] },
  { brand: 'Midjourney', domain: 'midjourney.com', officialUrl: 'https://www.midjourney.com/', category: 'Image Generation', providerId: 'midjourney', aliases: ['midjourney', 'midjorney', 'midjourny'] },
  { brand: 'Runway', domain: 'runwayml.com', officialUrl: 'https://runwayml.com/', category: 'Video Generation', providerId: 'runway', aliases: ['runway', 'runwayml'] },
  { brand: 'ElevenLabs', domain: 'elevenlabs.io', officialUrl: 'https://elevenlabs.io/', category: 'Voice & Audio', providerId: 'elevenlabs', aliases: ['elevenlabs', 'eleven-labs'] },
  { brand: 'Suno', domain: 'suno.com', officialUrl: 'https://suno.com/', category: 'Music AI', providerId: 'suno', aliases: ['suno', 'sunoai'] },
  { brand: 'Kling AI', domain: 'klingai.com', officialUrl: 'https://klingai.com/', category: 'Video Generation', providerId: 'kling', aliases: ['kling', 'klingai'] },
  { brand: 'Luma AI', domain: 'lumalabs.ai', officialUrl: 'https://lumalabs.ai/', category: 'Video Generation', providerId: 'luma', aliases: ['lumalabs', 'dreammachine'] },
  { brand: 'Black Forest Labs', domain: 'blackforestlabs.ai', officialUrl: 'https://blackforestlabs.ai/', category: 'Image Generation', providerId: 'bfl', aliases: ['blackforestlabs', 'flux'] },
  { brand: 'Hugging Face', domain: 'huggingface.co', officialUrl: 'https://huggingface.co/', category: 'Open Source Hub', aliases: ['huggingface', 'hugging-face'] },
  { brand: 'Ollama', domain: 'ollama.com', officialUrl: 'https://ollama.com/', category: 'Local Runner', aliases: ['ollama'] },
  { brand: 'OpenRouter', domain: 'openrouter.ai', officialUrl: 'https://openrouter.ai/', category: 'API Gateway', aliases: ['openrouter'] },
  { brand: 'Groq', domain: 'groq.com', officialUrl: 'https://groq.com/', category: 'Fast Inference', aliases: ['groq'] },
  { brand: 'Cursor', domain: 'cursor.com', officialUrl: 'https://cursor.com/', category: 'AI Coding IDE', aliases: ['cursor'] },
  { brand: 'GitHub', domain: 'github.com', officialUrl: 'https://github.com/features/copilot', category: 'Developer Platform', aliases: ['github-copilot', 'copilot'] },
  { brand: 'Qwen', domain: 'chat.qwen.ai', officialUrl: 'https://chat.qwen.ai/', category: 'AI Assistant', providerId: 'qwen', aliases: ['qwen', 'qwenlm'] },
  { brand: 'Kimi / Moonshot', domain: 'kimi.com', officialUrl: 'https://www.kimi.com/', category: 'AI Assistant', providerId: 'moonshot', aliases: ['kimi', 'moonshot'] },
  { brand: 'Canva', domain: 'canva.com', officialUrl: 'https://www.canva.com/', category: 'Design', aliases: ['canva'] },
  { brand: 'Adobe', domain: 'adobe.com', officialUrl: 'https://www.adobe.com/', category: 'Design & Media', aliases: ['adobe', 'firefly'] },
];

function extractCleanDomain(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

function buildVerifiedDomains(): VerifiedOfficialEntry[] {
  const byDomain = new Map<string, VerifiedOfficialEntry>();

  const register = (entry: Omit<VerifiedOfficialEntry, 'id'>) => {
    const clean = entry.domain.toLowerCase().replace(/^www\./, '');
    if (!clean || byDomain.has(clean)) return;
    byDomain.set(clean, {
      ...entry,
      domain: clean,
      id: `ver-${clean.replace(/[^a-z0-9]+/g, '-')}`,
    });
  };

  for (const core of EXTRA_CORE_DOMAINS) {
    register(core);
  }

  for (const p of Object.values(PROVIDERS)) {
    const domain = extractCleanDomain(p.website);
    if (!domain) continue;
    const baseToken = domain.split('.')[0];
    register({
      brand: p.name,
      domain,
      officialUrl: p.website,
      category: 'Verified Lab',
      providerId: p.id,
      aliases: Array.from(new Set([baseToken, p.shortName.toLowerCase().replace(/[^a-z0-9]/g, '')].filter((a) => a.length >= 3))),
    });
  }

  for (const tool of seedDirectory as FreeTool[]) {
    const domain = extractCleanDomain(tool.officialUrl);
    if (!domain) continue;
    const baseToken = domain.split('.')[0];
    const nameToken = tool.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const aliases = new Set<string>();
    if (baseToken.length >= 4) aliases.add(baseToken);
    if (nameToken.length >= 4 && nameToken.length <= 20) aliases.add(nameToken);
    register({
      brand: tool.name,
      domain,
      officialUrl: tool.officialUrl,
      category: tool.category,
      providerId: tool.providerId,
      aliases: Array.from(aliases),
    });
  }

  return Array.from(byDomain.values()).sort((a, b) => a.brand.localeCompare(b.brand));
}

export const VERIFIED_OFFICIAL_DOMAINS: VerifiedOfficialEntry[] = buildVerifiedDomains();

export const WARNING_PATTERNS: ThreatPatternEntry[] = [
  {
    id: 'threat-typosquat-chatgpt',
    title: 'Typosquatted ChatGPT & OpenAI Domains',
    category: 'Typosquat / Phishing',
    severity: 'high',
    examplePattern: 'chatgbt.com · open-ai-login.xyz · chatgpt-free-pro.top',
    howItWorks:
      'Single-letter swaps (b vs p), extra hyphens, or cheap TLDs imitate ChatGPT login screens to capture email/password pairs, payment cards, or API keys.',
    howToStaySafe:
      'Bookmark chatgpt.com and openai.com directly. Check spelling letter-by-letter before signing in or entering billing info.',
    verifiedAlternativeLabel: 'Open chatgpt.com',
    verifiedAlternativeUrl: 'https://chatgpt.com/',
    tags: ['chatgpt', 'openai', 'typosquat', 'phishing', 'lookalike', 'chatgbt', 'login', 'fake website'],
  },
  {
    id: 'threat-fake-midjourney-apk',
    title: 'Fake Midjourney / Sora Android APK Downloads',
    category: 'Fake Mobile Apps',
    severity: 'high',
    examplePattern: 'midjourney-apk.net · sora-video-mod.apk · ai-image-pro.xapk',
    howItWorks:
      'Third-party download sites distribute sideloaded APKs promising "unlimited free Midjourney or Sora on Android." These frequently bundle SMS fraudware, adware, or remote access trojans.',
    howToStaySafe:
      'Never install .apk or .xapk files from unofficial blogs or Telegram links. Only install verified publisher apps from official app stores.',
    verifiedAlternativeLabel: 'Open midjourney.com',
    verifiedAlternativeUrl: 'https://www.midjourney.com/',
    tags: ['midjourney', 'sora', 'apk', 'android', 'mobile app', 'fake app', 'sideload', 'malware'],
  },
  {
    id: 'threat-malicious-extension',
    title: 'Credential-Stealing AI Browser Extensions',
    category: 'Malicious Extensions',
    severity: 'high',
    examplePattern: '"ChatGPT Sidebar Pro Free" · "Claude Unlimited Exporter" (.crx)',
    howItWorks:
      'Cloned browser extensions use popular AI logos and ask for "Read and change all your data on all websites" permissions, silently harvesting session cookies, saved tokens, and social logins.',
    howToStaySafe:
      'Inspect the publisher name, review count, and permissions carefully. Never sideload loose .crx extension files from forums or ads.',
    verifiedAlternativeLabel: 'Open claude.ai',
    verifiedAlternativeUrl: 'https://claude.ai/',
    tags: ['extension', 'chrome', 'browser', 'crx', 'cookies', 'claude', 'chatgpt', 'sidebar', 'credential'],
  },
  {
    id: 'threat-crypto-drainer-bot',
    title: 'Fake AI Token Airdrop & Wallet-Drainer Sites',
    category: 'Crypto / Wallet Drainers',
    severity: 'high',
    examplePattern: 'openai-airdrop.click · deepseek-token-claim.xyz · ai-trading-bot.live',
    howItWorks:
      'Scammers hijack ads and social replies to announce fake "OpenAI / DeepSeek / Claude token claims" or guaranteed-return AI trading bots that prompt a malicious wallet signature.',
    howToStaySafe:
      'Major AI labs do not run random wallet-connect token airdrops. Never share a seed phrase or sign unfamiliar approvals.',
    verifiedAlternativeLabel: 'Open deepseek.com',
    verifiedAlternativeUrl: 'https://www.deepseek.com/',
    tags: ['crypto', 'wallet', 'drainer', 'airdrop', 'token', 'telegram', 'trading bot', 'scam'],
  },
  {
    id: 'threat-unofficial-desktop-exe',
    title: 'Unofficial Desktop AI Installers (.exe / .dmg)',
    category: 'Unofficial Installers',
    severity: 'high',
    examplePattern: 'openai-free-download.xyz · Claude-Setup-x64.exe · Gemini-Desktop.dmg',
    howItWorks:
      'Sponsored search ads clone official branding to serve Windows/Mac installers wrapped with password stealers that target browser vaults, Discord tokens, and crypto wallets.',
    howToStaySafe:
      'Verify the domain and code-signing certificate before launching any installer. Download desktop apps only from official vendor domains.',
    verifiedAlternativeLabel: 'Open openai.com',
    verifiedAlternativeUrl: 'https://openai.com/',
    tags: ['exe', 'dmg', 'msi', 'installer', 'desktop', 'windows', 'mac', 'download', 'trojan'],
  },
  {
    id: 'threat-cracked-ai-tools',
    title: 'Cracked / "Unlimited Free" Video & Voice Editors',
    category: 'Cracked / Mod Scams',
    severity: 'high',
    examplePattern: 'HeyGen-Pro-Crack.zip · ElevenLabs-Unlimited.rar · CapCut-Mod.exe',
    howItWorks:
      'Cloud AI tools process video and voice on vendor servers—a local "crack" cannot unlock paid server compute. Archives promising cracks typically contain ransomware or stealth miners.',
    howToStaySafe:
      'Cloud AI subscriptions cannot be genuinely cracked offline. Use verified free/open-source alternatives from the Free & Paid AI tab instead.',
    verifiedAlternativeLabel: 'Open elevenlabs.io',
    verifiedAlternativeUrl: 'https://elevenlabs.io/',
    tags: ['crack', 'cracked', 'zip', 'rar', 'heygen', 'elevenlabs', 'capcut', 'keygen', 'mod'],
  },
  {
    id: 'threat-fake-ide-antigravity',
    title: 'Cloned AI Coding IDE & Agent Installers',
    category: 'Unofficial Installers',
    severity: 'high',
    examplePattern: 'antigravity-crack.top · cursor-pro-keygen.zip · vscode-ai-patch.ps1',
    howItWorks:
      'Unofficial scripts and IDE clones target developers to steal GitHub tokens, SSH keys, `.env` secrets, and cloud credentials during installation or terminal execution.',
    howToStaySafe:
      'Download AI IDEs strictly from vendor domains (antigravity.google, cursor.com, code.visualstudio.com) and never pipe unknown scripts straight into PowerShell or bash.',
    verifiedAlternativeLabel: 'Open antigravity.google',
    verifiedAlternativeUrl: 'https://antigravity.google/',
    tags: ['antigravity', 'google', 'cursor', 'ide', 'coding', 'ps1', 'github', 'ssh', 'installer'],
  },
  {
    id: 'threat-http-phishing',
    title: 'Insecure HTTP (Non-HTTPS) AI Login Clones',
    category: 'Typosquat / Phishing',
    severity: 'high',
    examplePattern: 'http://gemini-login.info · http://perplexity-free.site',
    howItWorks:
      'Unencrypted HTTP sites expose passwords, API keys, and uploaded files in plaintext on the network and are almost never legitimate production AI platforms.',
    howToStaySafe:
      'Never submit credentials, prompts, or API keys on an HTTP (not-secure) page.',
    verifiedAlternativeLabel: 'Open perplexity.ai',
    verifiedAlternativeUrl: 'https://www.perplexity.ai/',
    tags: ['http', 'ssl', 'https', 'insecure', 'gemini', 'perplexity', 'phishing', 'login'],
  },
  {
    id: 'threat-shared-api-keys',
    title: '"Free Shared API Key" Generators & Proxies',
    category: 'Cracked / Mod Scams',
    severity: 'caution',
    examplePattern: 'free-gemini-api-key.xyz · unlimited-gpt-proxy.pw',
    howItWorks:
      'Shady proxy hubs advertise free unlimited API keys in exchange for routing all your prompts through their servers—exposing private code, documents, or your own rotated keys.',
    howToStaySafe:
      'Generate your own official free-tier API keys directly from Google AI Studio or GroqCloud Console and store them locally via BYOK.',
    verifiedAlternativeLabel: 'Open aistudio.google.com',
    verifiedAlternativeUrl: 'https://aistudio.google.com/app/apikey',
    tags: ['api', 'key', 'proxy', 'generator', 'gemini', 'groq', 'privacy', 'leak'],
  },
  {
    id: 'threat-punycode-homoglyphs',
    title: 'Lookalike Unicode / Punycode Spoof URLs',
    category: 'Typosquat / Phishing',
    severity: 'high',
    examplePattern: 'xn--claud-bsa.ai · xn--opnai-kqa.com',
    howItWorks:
      'Attackers substitute visually identical Cyrillic or accented characters (homoglyphs) so a link looks legitimate in chat messages while resolving to an attacker-controlled domain.',
    howToStaySafe:
      'Watch for `xn--` prefixes in browser address bars and navigate manually via trusted bookmarks instead of clicking DM links.',
    verifiedAlternativeLabel: 'Open anthropic.com',
    verifiedAlternativeUrl: 'https://anthropic.com/',
    tags: ['punycode', 'unicode', 'homoglyph', 'xn--', 'spoof', 'phishing', 'link'],
  },
  {
    id: 'threat-fake-runway-kling',
    title: 'Clone Video Generator Paid-Credit Traps',
    category: 'Typosquat / Phishing',
    severity: 'caution',
    examplePattern: 'runway-gen4-free.shop · kling-unlimited.online',
    howItWorks:
      'Lookalike sites mimic Runway, Kling, or Luma interfaces to collect recurring card subscriptions that are hard to cancel while outputting low-quality or stolen clips.',
    howToStaySafe:
      'Double-check exact billing domains (runwayml.com, klingai.com, lumalabs.ai) before linking a card or virtual debit.',
    verifiedAlternativeLabel: 'Open runwayml.com',
    verifiedAlternativeUrl: 'https://runwayml.com/',
    tags: ['runway', 'kling', 'luma', 'video', 'billing', 'subscription', 'clone', 'card'],
  },
  {
    id: 'threat-userinfo-at-trick',
    title: '"@" Subdomain Illusion Links in DMs',
    category: 'Typosquat / Phishing',
    severity: 'high',
    examplePattern: 'https://openai.com@verify-account.xyz/login',
    howItWorks:
      'Browsers ignore text before the `@` symbol in URLs when routing to a host, so the link actually opens `verify-account.xyz` while appearing to start with `openai.com`.',
    howToStaySafe:
      'Treat any web URL containing `@` before the first slash as suspicious and inspect only the text right before the first `/` path.',
    verifiedAlternativeLabel: 'Open openai.com',
    verifiedAlternativeUrl: 'https://openai.com/',
    tags: ['url', 'redirect', 'phishing', 'subdomain', 'trick', 'dm'],
  },
];
