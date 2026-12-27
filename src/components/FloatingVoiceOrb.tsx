import { MonitorOff, ShieldAlert } from 'lucide-react';
import type { VoiceAssistantPrefs } from '../lib/voiceAssistant';
import type { AIModel, FreeTool } from '../types/aiPulse';
import type { ActiveTab } from './Header';

interface FloatingVoiceOrbProps {
  visible: boolean;
  hasUltra: boolean;
  prefs: VoiceAssistantPrefs;
  models: AIModel[];
  freeTools: FreeTool[];
  topModelSummary: string;
  screenSharing: boolean;
  screenAlert: string | null;
  onCaptureScreenFrame: () => string | null;
  onNavigate: (tab: ActiveTab) => void;
  onNavigateBack?: () => void;
  onSearch?: (query: string) => void;
  onOpenUpgrade: () => void;
  onOpenApiSettings: () => void;
  onOpenSettings?: () => void;
  onOpenInstall: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

/**
 * Unified Assistant Mode:
 * The duplicate floating bottom-right web mic orb has been intentionally removed
 * so users see only ONE unified system assistant (AI Pulse Desktop Agent).
 * Only the active Screen-Share stop pill / live scam alert renders when sharing.
 */
export function FloatingVoiceOrb({
  screenSharing,
  screenAlert,
  onStopScreenShare,
}: FloatingVoiceOrbProps) {
  if (!screenSharing && !screenAlert) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-[60] flex flex-col items-end gap-2 md:bottom-5 md:right-5">
      {screenSharing && (
        <button
          type="button"
          onClick={onStopScreenShare}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-rose-400/55 bg-[#1a0b12]/92 px-3.5 py-1.5 text-[11px] font-bold text-rose-200 shadow-lg shadow-rose-950/50 backdrop-blur-xl transition hover:bg-rose-600 hover:text-white"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
          <span>Watching Screen — Stop Sharing</span>
          <MonitorOff className="h-3.5 w-3.5" />
        </button>
      )}
      {screenAlert && (
        <div className="animate-fade-up flex max-w-xs items-start gap-2 rounded-2xl border border-rose-500/50 bg-[#1a090e]/95 px-3.5 py-2.5 text-[11px] text-rose-200 shadow-xl backdrop-blur-xl">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{screenAlert}</span>
        </div>
      )}
    </div>
  );
}
