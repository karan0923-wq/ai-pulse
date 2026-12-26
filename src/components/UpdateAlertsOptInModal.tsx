import { BellRing, MapPin, X } from 'lucide-react';

interface UpdateAlertsOptInModalProps {
  open: boolean;
  onAllow: () => void;
  onAllowLocation?: () => void;
  locationBusy?: boolean;
  onLater: () => void;
}

export function UpdateAlertsOptInModal({
  open,
  onAllow,
  onAllowLocation,
  locationBusy = false,
  onLater,
}: UpdateAlertsOptInModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-alerts-title"
    >
      <div className="glass-panel-dark animate-fade-up relative w-full max-w-sm space-y-4 rounded-2xl border border-white/15 p-5 text-white shadow-2xl">
        <button
          type="button"
          onClick={onLater}
          aria-label="Dismiss notification prompt"
          className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#00E5A0]/15 text-[#00E5A0] ring-1 ring-inset ring-[#00E5A0]/35">
          <BellRing className="h-5 w-5" />
        </div>

        <div className="space-y-1.5">
          <h3 id="update-alerts-title" className="font-display text-base font-bold text-white">
            Stay Updated with AI Pulse
          </h3>
          <p className="text-xs leading-relaxed text-slate-300">
            Allow notifications to get instant alerts whenever new AI models or major updates
            launch. You can also optionally share your exact city/region for account security logs.
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onAllow}
            className="neon-pill-btn inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white"
          >
            <BellRing className="h-3.5 w-3.5" />
            Allow Notifications
          </button>

          {onAllowLocation && (
            <button
              type="button"
              disabled={locationBusy}
              onClick={onAllowLocation}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-[#00E5A0]/45 bg-[#00E5A0]/12 px-4 py-2 text-xs font-bold text-[#00E5A0] transition hover:bg-[#00E5A0]/20 disabled:opacity-60"
            >
              <MapPin className="h-3.5 w-3.5" />
              {locationBusy ? 'Detecting location…' : 'Allow Location (Optional)'}
            </button>
          )}

          <button
            type="button"
            onClick={onLater}
            className="inline-flex min-h-[38px] w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.1] hover:text-white"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
