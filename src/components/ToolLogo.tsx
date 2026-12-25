import { useEffect, useMemo, useState } from 'react';
import { cn } from '../lib/format';
import type { ProviderId } from '../types/aiPulse';
import { ProviderLogo } from './ProviderLogo';

export const KNOWN_SVG_LABS = new Set<string>([
  'openai',
  'anthropic',
  'google',
  'meta',
  'deepseek',
  'perplexity',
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
]);

export interface ToolLogoProps {
  name: string;
  provider?: string;
  providerId?: string;
  officialUrl?: string;
  domain?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  withFrame?: boolean;
}

const SIZE_MAP = {
  xs: { box: 'h-4 w-4 rounded-[4px]', img: 'h-3 w-3', text: 'text-[8px]' },
  sm: { box: 'h-5 w-5 rounded-md', img: 'h-3.5 w-3.5', text: 'text-[9px]' },
  md: { box: 'h-6 w-6 rounded-lg', img: 'h-4 w-4', text: 'text-[10px]' },
  lg: { box: 'h-8 w-8 rounded-xl', img: 'h-5 w-5', text: 'text-xs' },
};

// Verified Simple Icons CDN slugs for popular AI tools (Layer 1 when no inline lab SVG exists)
const SIMPLE_ICON_MAP: Array<{ match: RegExp; slug: string; color: string }> = [
  { match: /githubcopilot|github\.com\/features\/copilot/i, slug: 'githubcopilot', color: 'a5b4fc' },
  { match: /ollama\.com|\bollama\b/i, slug: 'ollama', color: 'e2e8f0' },
  { match: /huggingface\.co|hugging\s*face/i, slug: 'huggingface', color: 'ffd21e' },
  { match: /canva\.com|\bcanva\b/i, slug: 'canva', color: '00c4cc' },
  { match: /adobe\.com|\badobe\b/i, slug: 'adobe', color: 'ff4d4d' },
  { match: /notion\.com|notion\.so|\bnotion\b/i, slug: 'notion', color: 'e2e8f0' },
  { match: /zapier\.com|\bzapier\b/i, slug: 'zapier', color: 'ff6a00' },
  { match: /\bn8n\.io\b|\bn8n\b/i, slug: 'n8n', color: 'ea4b71' },
  { match: /\bmake\.com\b/i, slug: 'make', color: 'b366ff' },
  { match: /vercel|v0\.dev/i, slug: 'vercel', color: 'e2e8f0' },
  { match: /replit\.com|\breplit\b/i, slug: 'replit', color: 'f26207' },
  { match: /framer\.com|\bframer\b/i, slug: 'framer', color: '38bdf8' },
  { match: /webflow\.com|\bwebflow\b/i, slug: 'webflow', color: '60a5fa' },
  { match: /supabase\.com|\bsupabase\b/i, slug: 'supabase', color: '3ecf8e' },
  { match: /grammarly\.com|\bgrammarly\b/i, slug: 'grammarly', color: '15c39a' },
  { match: /deepl\.com|\bdeepl\b/i, slug: 'deepl', color: '38bdf8' },
  { match: /wolframalpha\.com|\bwolfram\b/i, slug: 'wolfram', color: 'f97316' },
  { match: /sourcegraph\.com|\bsourcegraph\b/i, slug: 'sourcegraph', color: 'f97316' },
  { match: /firebase\.studio|\bfirebase\b/i, slug: 'firebase', color: 'ffca28' },
  { match: /semrush\.com|\bsemrush\b/i, slug: 'semrush', color: 'ff642d' },
  { match: /cursor\.com|\bcursor\b/i, slug: 'cursor', color: 'cbd5e1' },
  { match: /poe\.com|\bpoe\b/i, slug: 'poe', color: 'a78bfa' },
  { match: /freepik\.com|\bfreepik\b/i, slug: 'freepik', color: '3b82f6' },
  { match: /spline\.design|\bspline\b/i, slug: 'spline', color: 'f472b6' },
  { match: /descript\.com|\bdescript\b/i, slug: 'descript', color: '38bdf8' },
];

function extractDomain(officialUrl?: string, explicitDomain?: string): string | null {
  if (explicitDomain) {
    return explicitDomain.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0] || null;
  }
  if (!officialUrl) return null;
  try {
    return new URL(officialUrl).hostname.replace(/^www\./i, '') || null;
  } catch {
    return null;
  }
}

function getInitials(name: string, provider?: string): string {
  const source = name.trim() || provider?.trim() || 'AI';
  const cleaned = source.replace(/[^a-zA-Z0-9\s.-]/g, ' ').trim();
  const words = cleaned.split(/[\s.-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase() || 'AI';
}

function buildGradientPalette(seed: string): { from: string; to: string; border: string; text: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  const h1 = hash;
  const h2 = (hash + 42) % 360;
  return {
    from: `hsl(${h1}, 75%, 52%)`,
    to: `hsl(${h2}, 70%, 42%)`,
    border: `hsla(${h1}, 78%, 65%, 0.42)`,
    text: `hsl(${h1}, 90%, 82%)`,
  };
}

/**
 * 3-Layer Reliable Logo Component:
 * - Layer 1: Crisp inline official lab SVG (24 labs, 100% offline-safe) OR Simple Icons CDN / Google S2 Favicon
 * - Layer 2: Automatic onError fallback to secondary official domain favicon (Google S2 -> DuckDuckGo ip3)
 * - Layer 3: Branded dark-glass monogram badge (1-2 letter initials + deterministic gradient) — NEVER broken/blank
 */
export function ToolLogo({
  name,
  provider,
  providerId,
  officialUrl,
  domain,
  size = 'lg',
  className,
  withFrame = true,
}: ToolLogoProps) {
  const s = SIZE_MAP[size];
  const resolvedDomain = useMemo(() => extractDomain(officialUrl, domain), [officialUrl, domain]);

  const { layer1Url, layer2Url } = useMemo(() => {
    const matchTarget = `${officialUrl ?? ''} ${name} ${provider ?? ''}`;
    const simpleIcon = SIMPLE_ICON_MAP.find((entry) => entry.match.test(matchTarget));
    const googleFavicon = resolvedDomain
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(resolvedDomain)}&sz=128`
      : null;
    const ddgFavicon = resolvedDomain
      ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(resolvedDomain)}.ico`
      : null;

    if (simpleIcon) {
      return {
        layer1Url: `https://cdn.simpleicons.org/${simpleIcon.slug}/${simpleIcon.color}`,
        layer2Url: googleFavicon,
      };
    }
    return {
      layer1Url: googleFavicon,
      layer2Url: ddgFavicon,
    };
  }, [officialUrl, name, provider, resolvedDomain]);

  // 0 = Layer 1, 1 = Layer 2, 2 = Layer 3 (Monogram)
  const [layer, setLayer] = useState<0 | 1 | 2>(layer1Url ? 0 : layer2Url ? 1 : 2);

  useEffect(() => {
    setLayer(layer1Url ? 0 : layer2Url ? 1 : 2);
  }, [layer1Url, layer2Url]);

  // Fast path: 24 major AI labs use crisp inline vector SVGs (instant, zero network needed, 100% offline-safe)
  if (providerId && KNOWN_SVG_LABS.has(providerId)) {
    return (
      <ProviderLogo
        providerId={providerId as ProviderId}
        size={size}
        withFrame={withFrame}
        className={className}
      />
    );
  }

  const activeSrc = layer === 0 ? layer1Url : layer === 1 ? layer2Url : null;
  const advanceLayer = () => {
    setLayer((prev) => {
      if (prev === 0 && layer2Url) return 1;
      return 2;
    });
  };

  if (activeSrc && layer < 2) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden border border-subtle bg-slate-900/75 dark:bg-slate-900/80',
          s.box,
          className
        )}
        aria-hidden="true"
      >
        <img
          src={activeSrc}
          alt={`${name} logo`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn('object-contain', s.img)}
          onError={advanceLayer}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) advanceLayer();
          }}
        />
      </span>
    );
  }

  // Layer 3: Branded dark-glass monogram badge fallback
  const initials = getInitials(name, provider);
  const grad = buildGradientPalette(`${provider ?? ''} ${name}`);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border font-display font-extrabold tracking-tight shadow-sm backdrop-blur-sm',
        s.box,
        s.text,
        className
      )}
      style={{
        background: `linear-gradient(135deg, ${grad.from}33, ${grad.to}28), rgba(15, 23, 42, 0.72)`,
        borderColor: grad.border,
        color: grad.text,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
