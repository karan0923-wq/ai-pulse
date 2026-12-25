import { ArrowRight, Sparkles, X } from 'lucide-react';

interface AnnouncementBannerProps {
  visible: boolean;
  onUpgrade: () => void;
  onDismiss: () => void;
}

export function AnnouncementBanner({
  visible,
  onUpgrade,
  onDismiss,
}: AnnouncementBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Upgrade announcement"
      className="announcement-bar-bg relative z-50 overflow-hidden border-b border-white/10 text-white"
    >
      <div className="mx-auto flex min-h-[36px] max-w-[1600px] items-center justify-between gap-2 pl-3 pr-9 py-1 text-[11px] sm:justify-center sm:gap-3 sm:px-10 sm:py-1.5 sm:text-xs">
        <span className="hidden shrink-0 items-center gap-1 rounded-full border border-lime-300/40 bg-lime-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime-200 sm:inline-flex">
          <Sparkles className="h-3 w-3" />
          Live
        </span>
        <p className="min-w-0 flex-1 truncate font-medium text-white/95 sm:flex-none">
          <strong className="font-bold text-white">Pro ₹49</strong> /{' '}
          <strong className="font-bold text-[#00E5A0]">Ultra ₹99</strong>
          <span className="hidden sm:inline"> — Voice Assistant &amp; Screen Scam Guard</span>
        </p>
        <button
          type="button"
          onClick={onUpgrade}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-slate-950 shadow-sm transition hover:bg-lime-200 sm:px-3 sm:text-[11px]"
        >
          <span>Upgrade Now</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss announcement"
        title="Dismiss banner"
        className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
