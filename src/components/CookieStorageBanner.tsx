import { useState } from 'react';
import { Cookie } from 'lucide-react';

const STORAGE_NOTICE_KEY = 'ai_pulse_storage_notice_accepted_v1';

interface CookieStorageBannerProps {
  onOpenPrivacy: () => void;
}

export function CookieStorageBanner({ onOpenPrivacy }: CookieStorageBannerProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_NOTICE_KEY) !== '1';
    } catch {
      return false;
    }
  });

  if (!visible) return null;

  const handleAccept = () => {
    try {
      localStorage.setItem(STORAGE_NOTICE_KEY, '1');
    } catch {
      // Ignore
    }
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie and local storage notice"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto flex max-w-xl flex-col gap-2.5 rounded-2xl border border-white/15 bg-[#0b0d17]/95 px-4 py-3 text-xs text-slate-200 shadow-2xl backdrop-blur-xl sm:bottom-4 sm:flex-row sm:items-center sm:justify-between md:left-24"
    >
      <div className="flex items-start gap-2.5 sm:items-center">
        <Cookie className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA] sm:mt-0" />
        <p className="leading-snug">
          AI Pulse uses browser <strong className="text-white">localStorage</strong> for preferences,
          optional sign-in, and your BYOK API keys.{' '}
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="font-semibold text-[#00E5A0] hover:underline"
          >
            Privacy Policy
          </button>
        </p>
      </div>
      <button
        type="button"
        onClick={handleAccept}
        className="shrink-0 rounded-full bg-white px-4 py-1.5 text-[11.5px] font-bold text-[#050507] transition hover:bg-[#00E5A0]"
      >
        Accept
      </button>
    </div>
  );
}
