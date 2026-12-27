import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, MonitorOff, ShieldAlert, Volume2, VolumeX, X } from 'lucide-react';
import { cn } from '../lib/format';
import {
  isSpeechRecognitionSupported,
  parseDirectNavigationCommand,
  speakText,
  stopSpeaking,
  type VoiceAssistantPrefs,
} from '../lib/voiceAssistant';
import type { AIModel, FreeTool } from '../types/aiPulse';
import type { ActiveTab } from './Header';

export const VOICE_OUTPUT_STORAGE_KEY = 'ai_pulse_voice_output_on_v1';
const LOCAL_BRIDGE_STATUS_URL = 'http://127.0.0.1:8765/status';

function loadVoiceOutputEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_OUTPUT_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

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
 * Unified Floating Voice Assistant:
 * - Always appears immediately when "Enable System Voice Assistant" is toggled ON.
 * - Uses browser Web Speech API automatically when the local PC Desktop Agent (127.0.0.1:8765) is offline.
 * - Shows a clear "PC Connected" vs "In-App Mode" badge instead of getting stuck on STANDBY.
 * - Honors "Voice Output (Spoken vs Silent Toast)" via window.speechSynthesis.
 */
export function FloatingVoiceOrb({
  visible,
  prefs,
  screenSharing,
  screenAlert,
  onNavigate,
  onNavigateBack,
  onSearch,
  onOpenUpgrade,
  onOpenSettings,
  onStopScreenShare,
}: FloatingVoiceOrbProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [pcConnected, setPcConnected] = useState(false);
  const [voiceOutputOn, setVoiceOutputOn] = useState<boolean>(loadVoiceOutputEnabled);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [toastTimer, setToastTimer] = useState<number | null>(null);

  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const voiceOutRef = useRef(voiceOutputOn);
  voiceOutRef.current = voiceOutputOn;

  // Detect optional local Desktop Agent bridge (never blocks browser mode!)
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const probe = () => {
      fetch(LOCAL_BRIDGE_STATUS_URL)
        .then((r) => (r.ok ? setPcConnected(true) : setPcConnected(false)))
        .catch(() => {
          if (active) setPcConnected(false);
        });
    };
    probe();
    const id = window.setInterval(probe, 15_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [visible]);

  // Keep Spoken vs Silent Toast toggle synced with VoiceSettingsPanel
  useEffect(() => {
    const onVoiceOutChanged = () => setVoiceOutputOn(loadVoiceOutputEnabled());
    window.addEventListener('ai-pulse-voice-output-changed', onVoiceOutChanged);
    window.addEventListener('storage', onVoiceOutChanged);
    return () => {
      window.removeEventListener('ai-pulse-voice-output-changed', onVoiceOutChanged);
      window.removeEventListener('storage', onVoiceOutChanged);
    };
  }, []);

  const stopListening = useCallback(() => {
    const r = recogRef.current;
    recogRef.current = null;
    if (r) {
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      try {
        r.stop();
      } catch {
        // Ignore
      }
    }
    setListening(false);
  }, []);

  useEffect(() => {
    if (!visible) {
      stopListening();
      stopSpeaking();
      setPanelOpen(false);
    }
  }, [visible, stopListening]);

  const showFeedback = useCallback(
    (msg: string) => {
      setReply(msg);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      const id = window.setTimeout(() => {
        setReply((prev) => (prev === msg ? null : prev));
      }, 6500);
      setToastTimer(id);

      if (voiceOutRef.current) {
        speakText(msg, {
          language: prefsRef.current.language,
          gender: prefsRef.current.gender,
        });
      }
    },
    [toastTimer]
  );

  const handleRecognizedSpeech = useCallback(
    (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      setTranscript(clean);

      const cmd = parseDirectNavigationCommand(
        clean,
        prefsRef.current.language,
        prefsRef.current.gender
      );
      if (!cmd) {
        showFeedback(
          pcConnected
            ? 'Sent to your connected assistant mode. Try "open rankings", "search Claude", or "scroll down".'
            : 'In-App Mode heard you! Try saying "open rankings", "open prompt studio", "ideas vault", "search Gemini", "go back", or "scroll down".'
        );
        return;
      }

      if (cmd.type === 'close-assistant') {
        stopListening();
        stopSpeaking();
        setPanelOpen(false);
        setReply(null);
        return;
      }
      if (cmd.type === 'stop') {
        stopListening();
        stopSpeaking();
        setReply(cmd.reply);
        return;
      }
      if (cmd.type === 'scroll') {
        window.scrollBy({
          top: cmd.direction === 'down' ? 480 : -480,
          behavior: 'smooth',
        });
        showFeedback(cmd.reply);
        return;
      }
      if (cmd.type === 'back') {
        if (onNavigateBack) onNavigateBack();
        else onNavigate('overview');
        showFeedback(cmd.reply);
        return;
      }
      if (cmd.type === 'search') {
        if (onSearch) onSearch(cmd.query);
        showFeedback(cmd.reply);
        return;
      }
      if (cmd.type === 'settings') {
        onOpenSettings?.();
        showFeedback(cmd.reply);
        return;
      }
      if (cmd.type === 'upgrade') {
        onOpenUpgrade();
        showFeedback(cmd.reply);
        return;
      }
      if (cmd.type === 'navigate') {
        onNavigate(cmd.tab);
        showFeedback(cmd.reply);
        return;
      }
      showFeedback(cmd.reply);
    },
    [pcConnected, onNavigate, onNavigateBack, onSearch, onOpenSettings, onOpenUpgrade, showFeedback, stopListening]
  );

  const toggleListening = () => {
    setPanelOpen(true);
    if (listening) {
      stopListening();
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      showFeedback('Browser voice recognition works best in Chrome or Edge.');
      return;
    }

    stopSpeaking();
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    const recog = new Ctor();
    recog.lang = prefsRef.current.language === 'hinglish' ? 'en-IN' : 'en-IN';
    recog.interimResults = false;
    recog.continuous = false;

    recog.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const text = last?.[0]?.transcript || '';
      if (text.trim()) handleRecognizedSpeech(text);
    };
    recog.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        showFeedback('Allow Microphone permission in your browser to use Voice Assistant.');
      }
    };
    recog.onend = () => {
      recogRef.current = null;
      setListening(false);
    };

    try {
      recogRef.current = recog;
      setListening(true);
      setTranscript('');
      recog.start();
    } catch {
      recogRef.current = null;
      setListening(false);
    }
  };

  if (!visible && !screenSharing && !screenAlert) return null;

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

      {/* Compact In-App / PC-Synced Status & Reply Popover */}
      {visible && (panelOpen || reply) && (
        <div className="glass-panel-dark animate-fade-up w-[min(290px,calc(100vw-32px))] space-y-2 rounded-2xl p-3 text-[11.5px] text-white shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  pcConnected ? 'bg-[#00E5A0]' : 'bg-sky-400'
                )}
              />
              <span className="font-display text-[11px] font-bold text-white">AI Pulse Voice</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
                  pcConnected
                    ? 'bg-[#00E5A0]/18 text-[#00E5A0]'
                    : 'bg-sky-500/18 text-sky-300'
                )}
              >
                {pcConnected ? 'PC Connected' : 'In-App Mode'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceOutputOn;
                  setVoiceOutputOn(next);
                  try {
                    localStorage.setItem(VOICE_OUTPUT_STORAGE_KEY, String(next));
                  } catch {
                    // Ignore
                  }
                  if (!next) stopSpeaking();
                  window.dispatchEvent(new Event('ai-pulse-voice-output-changed'));
                }}
                aria-label={voiceOutputOn ? 'Mute voice output' : 'Unmute voice output'}
                title={voiceOutputOn ? 'Voice Output: ON' : 'Silent Toast Mode'}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                {voiceOutputOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-amber-300" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  stopSpeaking();
                  setPanelOpen(false);
                  setReply(null);
                }}
                aria-label="Close voice panel"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/15 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {transcript && (
            <p className="truncate font-mono text-[10px] text-slate-400">“{transcript}”</p>
          )}
          <p className="leading-snug text-slate-100">
            {listening
              ? 'Listening... say "open rankings", "search Gemini", or "scroll down".'
              : reply || 'Tap the mic to navigate AI Pulse hands-free.'}
          </p>
        </div>
      )}

      {/* Sleek Floating Mic Orb — Always visible immediately when enabled */}
      {visible && (
        <button
          type="button"
          onClick={toggleListening}
          aria-label={listening ? 'Stop voice listening' : 'Start voice listening'}
          title={pcConnected ? 'PC Connected · Tap to speak' : 'In-App Voice Mode · Tap to speak'}
          className={cn(
            'relative flex h-13 w-13 h-[52px] w-[52px] touch-manipulation select-none items-center justify-center rounded-full border text-white shadow-xl backdrop-blur-xl transition active:scale-95 hover:scale-105',
            listening
              ? 'mic-orb-listening border-[#00E5A0]/80 bg-gradient-to-br from-[#00E5A0] to-sky-500 text-[#050810]'
              : pcConnected
              ? 'border-[#00E5A0]/55 bg-gradient-to-br from-[#0d1d26]/95 to-[#0b1020]/95 shadow-[#00E5A0]/25'
              : 'border-sky-400/55 bg-gradient-to-br from-[#131a35]/95 to-[#0b1020]/95 shadow-[#7C5CFC]/30'
          )}
        >
          {listening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5 opacity-95" />}
        </button>
      )}
    </div>
  );
}
