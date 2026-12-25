import type { ReactNode } from 'react';
import { Crown, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { getPricingForUser } from '../lib/pricing';

interface ProGateOverlayProps {
  title: string;
  description: string;
  highlights: string[];
  onUnlock: () => void;
  children: ReactNode;
}

export function ProGateOverlay({
  title,
  description,
  highlights,
  onUnlock,
  children,
}: ProGateOverlayProps) {
  const pricing = getPricingForUser();

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {/* Blurred Preview of the real tab underneath */}
      <div
        className="pointer-events-none max-h-[680px] select-none overflow-hidden opacity-45 blur-[6px]"
        aria-hidden="true"
      >
        {children}
      </div>

      {/* Gradient Scrim + Glassmorphic Unlock Card */}
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[2px]">
        <div className="animate-fade-up w-full max-w-md space-y-5 rounded-3xl border border-violet-500/40 bg-[color:var(--bg-surface)]/95 p-6 text-center shadow-2xl shadow-violet-500/15 sm:p-7">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 via-sky-500/20 to-emerald-500/20 text-violet-500 ring-1 ring-inset ring-violet-500/40 dark:text-violet-300">
            <Lock className="h-6 w-6" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Crown className="h-3 w-3" />
              AI Pulse Pro
            </span>
            <h2 className="font-display text-xl font-extrabold text-primary sm:text-2xl">
              {title}
            </h2>
            <p className="text-xs leading-relaxed text-secondary">{description}</p>
          </div>

          <ul className="space-y-1.5 rounded-2xl border border-subtle bg-[color:var(--bg-elevated)]/70 p-3.5 text-left text-xs text-primary">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onUnlock}
              className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-extrabold text-white"
            >
              <Crown className="h-4 w-4" />
              Upgrade Now ({pricing.label})
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Instant access after payment · Cancel anytime
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
