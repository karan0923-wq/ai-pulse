import { useId } from 'react';
import { getProviderColor } from '../data/providers';
import { cn } from '../lib/format';
import type { ProviderId } from '../types/aiPulse';

interface ProviderLogoProps {
  providerId: ProviderId | (string & {});
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  withFrame?: boolean;
}

const SIZE_MAP = {
  xs: { box: 'h-4 w-4 rounded-[4px]', svg: 'h-3 w-3' },
  sm: { box: 'h-5 w-5 rounded-md', svg: 'h-3.5 w-3.5' },
  md: { box: 'h-6 w-6 rounded-lg', svg: 'h-4 w-4' },
  lg: { box: 'h-8 w-8 rounded-xl', svg: 'h-5 w-5' },
};

function BrandGlyph({ providerId, className }: { providerId: string; className: string }) {
  const uid = useId();
  switch (providerId) {
    case 'openai':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3.2c2.1 0 3.8 1.5 4.1 3.5l2.7 1.6a4.1 4.1 0 0 1 1.5 5.6 4.1 4.1 0 0 1-.8 1l.1 3.1a4.1 4.1 0 0 1-4.1 4.1c-1 0-2-.4-2.8-1l-2.7 1.6a4.1 4.1 0 0 1-5.6-1.5 4.1 4.1 0 0 1-.5-1.2l-2.7-1.6a4.1 4.1 0 0 1-1.5-5.6c.2-.4.5-.8.8-1l-.1-3.1A4.1 4.1 0 0 1 4.5 5.7c1 0 2 .3 2.8 1L10 5.1A4.1 4.1 0 0 1 12 3.2Z" />
            <polygon points="12,8.4 15.1,10.2 15.1,13.8 12,15.6 8.9,13.8 8.9,10.2" strokeWidth="1.6" />
          </g>
        </svg>
      );

    case 'anthropic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
            <line x1="12" y1="2.8" x2="12" y2="21.2" />
            <line x1="2.8" y1="12" x2="21.2" y2="12" />
            <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" />
            <line x1="18.5" y1="5.5" x2="5.5" y2="18.5" />
          </g>
          <circle cx="12" cy="12" r="2.6" fill="currentColor" />
        </svg>
      );

    case 'google':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-gemini`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="52%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          <path
            d="M12 2C12.4 7.8 16.2 11.6 22 12C16.2 12.4 12.4 16.2 12 22C11.6 16.2 7.8 12.4 2 12C7.8 11.6 11.6 7.8 12 2Z"
            fill={`url(#${uid}-gemini)`}
          />
        </svg>
      );

    case 'meta':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.8 16.2c-2.3 0-3.8-1.9-3.8-4.2 0-2.5 1.7-4.5 3.9-4.5 2 0 3.3 1.4 5.1 4.5 1.8 3.1 3.1 4.5 5.1 4.5 2.2 0 3.9-2 3.9-4.5 0-2.3-1.5-4.2-3.8-4.2-1.8 0-3.2 1.2-4.7 3.7"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'deepseek':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.2 13.8c1.2-3.9 4.5-6.4 8.7-6.4 2.7 0 4.8 1 6.3 2.7 1.1-.4 2.2-.3 3.1.4-.5 1.2-1.1 2.2-1.9 2.9-.9 3.6-4.1 6-8.4 6-3.9 0-6.8-2.2-7.8-5.6Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M8.5 7.7C8 5.9 6.6 4.7 4.8 4.4c.5 1.6 1.4 2.8 2.8 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14.9" cy="11.8" r="1.2" fill="currentColor" />
        </svg>
      );

    case 'perplexity':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="2.8" x2="12" y2="21.2" />
            <rect x="4.5" y="7.8" width="15" height="8.4" rx="1" />
            <path d="M6.6 7.8V3.6L12 8.2l5.4-4.6v4.2" />
            <path d="M6.6 16.2v4.2L12 15.8l5.4 4.6v-4.2" />
          </g>
        </svg>
      );

    case 'xai':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 19.5L19.5 4.5M6.2 4.5H10l9.5 15h-3.8L6.2 4.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'mistral':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="4" width="4" height="4" rx="0.6" fill="#facc15" />
          <rect x="17" y="4" width="4" height="4" rx="0.6" fill="#facc15" />
          <rect x="3" y="8" width="7.5" height="4" rx="0.6" fill="#fb923c" />
          <rect x="13.5" y="8" width="7.5" height="4" rx="0.6" fill="#fb923c" />
          <rect x="3" y="12" width="18" height="4" rx="0.6" fill="#f97316" />
          <rect x="3" y="16" width="4" height="4" rx="0.6" fill="#ef4444" />
          <rect x="10" y="16" width="4" height="4" rx="0.6" fill="#ef4444" />
          <rect x="17" y="16" width="4" height="4" rx="0.6" fill="#ef4444" />
        </svg>
      );

    case 'qwen':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon
            points="12,2.6 20,7.2 20,16.8 12,21.4 4,16.8 4,7.2"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M8.5 14.8l3.5-6.6 3.5 6.6-3.5-2.1-3.5 2.1Z" fill="currentColor" />
        </svg>
      );

    case 'moonshot':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M15.4 4.2a8 8 0 1 0 4.4 13.7A6.5 6.5 0 0 1 15.4 4.2Z" fill="currentColor" />
          <circle cx="17.8" cy="7.4" r="2.1" fill="currentColor" />
        </svg>
      );

    case 'zhipu':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 6h14L9.2 18H19M5 6l4.2 5M14.8 13L19 18"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'cohere':
      // Dual pill/sphere coral-emerald inspired Cohere node mark
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="4.5" width="13.5" height="6.8" rx="3.4" fill="currentColor" fillOpacity="0.88" />
          <circle cx="17.5" cy="14.2" r="3.4" fill="#d18ee2" />
          <path d="M6.4 14.2h4.2a3.2 3.2 0 1 1-3.2 3.2V14.2Z" fill="#ff7759" />
        </svg>
      );

    case 'amazon':
      // Nova spark + smile curve inspired mark
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3.5l1.6 4.4L18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6L12 3.5Z"
            fill="currentColor"
          />
          <path
            d="M5 17.5c4.2 2.9 9.8 2.9 14 0M16.5 16.8l2.7.5-.7 2.6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'microsoft':
      // Iconic 4-pane window grid
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="7.6" height="7.6" rx="1" fill="#f25022" />
          <rect x="12.9" y="3.5" width="7.6" height="7.6" rx="1" fill="#7fba00" />
          <rect x="3.5" y="12.9" width="7.6" height="7.6" rx="1" fill="#00a4ef" />
          <rect x="12.9" y="12.9" width="7.6" height="7.6" rx="1" fill="#ffb900" />
        </svg>
      );

    case 'nvidia':
      // Stylized geometric eye-spiral inspired mark
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.2 12.2C5.2 7.8 8.4 6 12 6c4.2 0 7.6 2.7 8.8 6-1.4 3.4-4.7 6-8.8 6-3.4 0-6.2-1.8-7.4-4.6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M8 12.2c1-1.9 2.6-2.9 4.5-2.9 2.1 0 3.7 1.3 4.3 2.9-.8 1.7-2.4 2.8-4.3 2.8-1.4 0-2.6-.7-3.2-1.9"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="12.5" cy="12.2" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'minimax':
      // Soundwave / dual-pulse M crest
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.2" y="10" width="2.6" height="7" rx="1.3" fill="currentColor" />
          <rect x="7.4" y="6" width="2.6" height="12.5" rx="1.3" fill="currentColor" />
          <rect x="11.6" y="8.5" width="2.6" height="9" rx="1.3" fill="currentColor" />
          <rect x="15.8" y="4.8" width="2.6" height="14" rx="1.3" fill="currentColor" />
          <rect x="20" y="9" width="2" height="6.5" rx="1" fill="currentColor" fillOpacity="0.6" />
        </svg>
      );

    case '01ai':
      // Binary 01 geometric monogram
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="5.8" width="8.5" height="12.4" rx="4.25" stroke="currentColor" strokeWidth="2.3" />
          <path d="M16.5 8.5l2.5-2.3v12" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'runway':
      // Runway stylized forward play / frame bar
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 6.5h6.2a4 4 0 0 1 0 8H7.2v3.5H4.5V6.5Zm3 2.7v2.7h2.9a1.35 1.35 0 0 0 0-2.7H7.5Z"
            fill="currentColor"
          />
          <path d="M14.5 17.8L19.5 6.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'midjourney':
      // Minimalist sailboat / wave crest
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 15.8c3.2-2.6 4.5-6.6 3.9-10.8 3.6 2.1 6.2 6.2 6.6 10.8H7Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.2"
          />
          <path
            d="M4 18.2c2.1-1.2 4.1 1.2 6.2 0s4.1 1.2 6.2 0 2.6.2 3.6.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'bfl':
      // Black Forest Labs angular twin-peak / prism mark
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.5 18.5L9.8 6l3.4 6.8L16.2 7.5 20.5 18.5H3.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.2"
          />
        </svg>
      );

    case 'elevenlabs':
      // Iconic dual parallel vertical bars ("11")
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="7" y="4.5" width="3.8" height="15" rx="1" fill="currentColor" />
          <rect x="13.2" y="4.5" width="3.8" height="15" rx="1" fill="currentColor" />
        </svg>
      );

    case 'suno':
      // Concentric vinyl/audio ripple disc
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-suno`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="8.2" stroke={`url(#${uid}-suno)`} strokeWidth="2.4" />
          <circle cx="12" cy="12" r="3.4" fill={`url(#${uid}-suno)`} />
        </svg>
      );

    case 'kling':
      // Dynamic prism K ribbon
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.5 4.8v14.4M17.5 5L8.2 12l9.5 7.2"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'luma':
      // Geometric isometric cube / diamond beam
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,3 20,7.6 12,12.2 4,7.6" fill="currentColor" fillOpacity="0.9" />
          <polygon points="4,7.6 12,12.2 12,21 4,16.4" fill="currentColor" fillOpacity="0.45" />
          <polygon points="20,7.6 12,12.2 12,21 20,16.4" fill="currentColor" fillOpacity="0.22" />
        </svg>
      );

    default:
      return (
        <span className="font-display text-[9px] font-extrabold leading-none">
          {providerId.slice(0, 2).toUpperCase()}
        </span>
      );
  }
}

export function ProviderLogo({
  providerId,
  size = 'sm',
  className,
  withFrame = true,
}: ProviderLogoProps) {
  const color = getProviderColor(providerId);
  const s = SIZE_MAP[size];

  // xAI adapts cleanly to both light & dark modes
  const resolvedColor = providerId === 'xai' ? undefined : color;

  if (!withFrame) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center',
          providerId === 'xai' && 'text-primary',
          className
        )}
        style={resolvedColor ? { color: resolvedColor } : undefined}
      >
        <BrandGlyph providerId={providerId} className={s.svg} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        s.box,
        providerId === 'xai'
          ? 'border-subtle bg-[color:var(--bg-elevated)] text-primary'
          : 'border-white/10 dark:border-white/10',
        className
      )}
      style={
        resolvedColor
          ? {
              color: resolvedColor,
              backgroundColor: `${resolvedColor}1c`,
              borderColor: `${resolvedColor}3d`,
            }
          : undefined
      }
    >
      <BrandGlyph providerId={providerId} className={s.svg} />
    </span>
  );
}
