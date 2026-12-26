import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  Mic,
  MicOff,
  MonitorOff,
  ShieldAlert,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import { askVoiceAssistantWithByok, loadByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import {
  ensureVoicesLoaded,
  isSpeechRecognitionSupported,
  parseDirectNavigationCommand,
  queryInAppKnowledge,
  speakText,
  stopSpeaking,
  type VoiceAssistantPrefs,
} from '../lib/voiceAssistant';
import type { AIModel, FreeTool } from '../types/aiPulse';
import type { ActiveTab } from './Header';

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
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface FloatingVoiceOrbProps {
  visible: boolean;
  prefs: VoiceAssistantPrefs;
  models: AIModel[];
  freeTools: FreeTool[];
  topModelSummary: string;
  screenSharing: boolean;
  screenAlert: string | null;
  onNavigate: (tab: ActiveTab) => void;
  onOpenUpgrade: () => void;
  onOpenApiSettings: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

export function FloatingVoiceOrb({
  visible,
  prefs,
  models,
  freeTools,
  topModelSummary,
  screenSharing,
  screenAlert,
  onNavigate,
  onOpenUpgrade,
  onOpenApiSettings,
  onStartScreenShare,
  onStopScreenShare,
}: FloatingVoiceOrbProps) {
  const [listening, setListening] = useState(false);
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busyAi, setBusyAi] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [showConnectApi, setShowConnectApi] = useState(false);
  const [effectiveMode, setEffectiveMode] = useState<'basic' | 'ai'>('basic');

  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const userWantsListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isBusyRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const modelsRef = useRef(models);
  modelsRef.current = models;
  const toolsRef = useRef(freeTools);
  toolsRef.current = freeTools;
  const topSummaryRef = useRef(topModelSummary);
  topSummaryRef.current = topModelSummary;

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const teardownRecognition = useCallback(() => {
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
      try {
        r.abort?.();
      } catch {
        // Ignore
      }
    }
    setListening(false);
  }, []);

  const stopAll = useCallback(() => {
    userWantsListeningRef.current = false;
    setHandsFreeActive(false);
    clearResumeTimer();
    teardownRecognition();
    stopSpeaking();
    isSpeakingRef.current = false;
    isBusyRef.current = false;
    setSpeaking(false);
    setBusyAi(false);
  }, [clearResumeTimer, teardownRecognition]);

  const startRecognitionInstanceRef = useRef<() => void>(() => {});

  const scheduleResume = useCallback(
    (delayMs = 350) => {
      clearResumeTimer();
      if (!userWantsListeningRef.current || isSpeakingRef.current || isBusyRef.current) return;
      resumeTimerRef.current = window.setTimeout(() => {
        if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
          startRecognitionInstanceRef.current();
        }
      }, delayMs);
    },
    [clearResumeTimer]
  );

  // Speaks reply with mic strictly paused during TTS, then resumes 350ms after onend
  const speakReply = useCallback(
    (text: string, suggestApi = false) => {
      teardownRecognition();
      clearResumeTimer();
      setReply(text);
      setShowConnectApi(suggestApi);
      isSpeakingRef.current = true;
      setSpeaking(true);

      speakText(text, {
        language: prefsRef.current.language,
        gender: prefsRef.current.gender,
        onEnd: () => {
          isSpeakingRef.current = false;
          setSpeaking(false);
          if (userWantsListeningRef.current) {
            scheduleResume(350);
          }
        },
      });
    },
    [teardownRecognition, clearResumeTimer, scheduleResume]
  );

  const handleUtterance = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || isSpeakingRef.current || isBusyRef.current) return;

      // Immediately pause mic so assistant NEVER listens to itself
      teardownRecognition();
      clearResumeTimer();

      const activePrefs = prefsRef.current;
      const cfg = loadByokConfig();
      const hasByok = Boolean(cfg.apiKey.trim());

      // 1. Direct instant navigation / control command (works in English, Hinglish, Hindi)
      const directCmd = parseDirectNavigationCommand(
        clean,
        activePrefs.language,
        activePrefs.gender
      );
      if (directCmd) {
        if (directCmd.type === 'stop') {
          userWantsListeningRef.current = false;
          setHandsFreeActive(false);
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'navigate') onNavigate(directCmd.tab);
        else if (directCmd.type === 'upgrade') onOpenUpgrade();
        else if (directCmd.type === 'screen-share-on') onStartScreenShare();
        else if (directCmd.type === 'screen-share-off') onStopScreenShare();
        speakReply(directCmd.reply);
        return;
      }

      // 2. Smart AI Mode (with BYOK API Key) -> Full Gemini-like conversation
      if (activePrefs.mode === 'ai' && hasByok) {
        setEffectiveMode('ai');
        isBusyRef.current = true;
        setBusyAi(true);
        setShowConnectApi(false);
        try {
          const res = await askVoiceAssistantWithByok(
            cfg,
            clean,
            activePrefs.language,
            topSummaryRef.current,
            activePrefs.gender
          );
          isBusyRef.current = false;
          setBusyAi(false);
          speakReply(res.reply);
          return;
        } catch {
          isBusyRef.current = false;
          setBusyAi(false);
          // Graceful fallback to in-app knowledge brain
        }
      }

      // 3. In-App Knowledge Brain (searches ALL live models + Free/Paid AI tools)
      setEffectiveMode('basic');
      const knowledgeReply = queryInAppKnowledge(
        clean,
        activePrefs.language,
        {
          models: modelsRef.current,
          freeTools: toolsRef.current,
          topModelSummary: topSummaryRef.current,
        },
        activePrefs.gender
      );

      if (knowledgeReply) {
        if (knowledgeReply.type === 'navigate') onNavigate(knowledgeReply.tab);
        else if (knowledgeReply.type === 'upgrade') onOpenUpgrade();
        else if (knowledgeReply.type === 'screen-share-on') onStartScreenShare();
        else if (knowledgeReply.type === 'screen-share-off') onStopScreenShare();
        speakReply(knowledgeReply.reply, Boolean(knowledgeReply.type === 'reply' && knowledgeReply.suggestApi));
        return;
      }

      scheduleResume(350);
    },
    [
      teardownRecognition,
      clearResumeTimer,
      onNavigate,
      onOpenUpgrade,
      onStartScreenShare,
      onStopScreenShare,
      speakReply,
      scheduleResume,
    ]
  );

  const startRecognitionInstance = useCallback(() => {
    if (!userWantsListeningRef.current || isSpeakingRef.current || isBusyRef.current) return;
    if (!isSpeechRecognitionSupported()) {
      userWantsListeningRef.current = false;
      setHandsFreeActive(false);
      speakReply(
        prefsRef.current.language === 'hinglish'
          ? 'Is browser mein voice recognition support nahi hai. Chrome ya Edge use karein.'
          : 'Speech recognition is not supported here. Please use Chrome or Edge.'
      );
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    teardownRecognition();
    const recog = new Ctor();
    // Always use hi-IN when Hinglish is chosen; en-IN understands English + Indian phrasing cleanly
    recog.lang = prefsRef.current.language === 'hinglish' ? 'hi-IN' : 'en-IN';
    recog.interimResults = true;
    recog.continuous = true;

    let lastFinalChunk = '';

    recog.onresult = (event) => {
      if (isSpeakingRef.current || isBusyRef.current) return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalChunk += res[0].transcript;
        else interim += res[0].transcript;
      }
      const display = (finalChunk || interim).trim();
      if (display) setTranscript(display);
      if (finalChunk.trim() && finalChunk.trim() !== lastFinalChunk) {
        lastFinalChunk = finalChunk.trim();
        void handleUtterance(lastFinalChunk);
      }
    };

    recog.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        userWantsListeningRef.current = false;
        setHandsFreeActive(false);
        setMicHint(
          'Microphone permission denied. Allow mic access in your browser/app Settings (Lock icon → Permissions → Microphone), then tap the orb again.'
        );
        teardownRecognition();
        return;
      }
      teardownRecognition();
      if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
        scheduleResume(500);
      }
    };

    recog.onend = () => {
      recogRef.current = null;
      setListening(false);
      // Auto-restart smoothly ONLY while user keeps continuous mode ON
      if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
        scheduleResume(350);
      }
    };

    try {
      recogRef.current = recog;
      setListening(true);
      recog.start();
    } catch {
      recogRef.current = null;
      setListening(false);
    }
  }, [teardownRecognition, handleUtterance, speakReply, scheduleResume]);

  startRecognitionInstanceRef.current = startRecognitionInstance;

  const toggleHandsFree = () => {
    if (userWantsListeningRef.current) {
      stopAll();
      return;
    }
    setTranscript('');
    setMicHint(null);
    setShowConnectApi(false);
    userWantsListeningRef.current = true;
    setHandsFreeActive(true);
    startRecognitionInstance();
  };

  useEffect(() => {
    ensureVoicesLoaded();
  }, []);

  // Immediately cancel ongoing TTS if user changes Language, Gender, or disables orb
  useEffect(() => {
    stopSpeaking();
    isSpeakingRef.current = false;
    setSpeaking(false);
    if (!prefs.enabled) stopAll();
  }, [prefs.language, prefs.gender, prefs.enabled, stopAll]);

  useEffect(() => {
    const cfg = loadByokConfig();
    setEffectiveMode(prefs.mode === 'ai' && cfg.apiKey.trim() ? 'ai' : 'basic');
  }, [prefs.mode, visible]);

  useEffect(() => {
    if (!visible) {
      stopAll();
    }
  }, [visible, stopAll]);

  if (!visible && !screenSharing) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-[60] flex flex-col items-end gap-2 md:bottom-5 md:right-5">
      {/* Screen-Share Active Status Pill */}
      {screenSharing && (
        <button
          type="button"
          onClick={onStopScreenShare}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-rose-400/55 bg-[#1a0b12]/90 px-3.5 py-1.5 text-[11px] font-bold text-rose-200 shadow-lg shadow-rose-950/50 backdrop-blur-xl transition hover:bg-rose-600 hover:text-white"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
          <span>Watching Screen — Stop Anytime</span>
          <MonitorOff className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Live Scam Alert Chip */}
      {screenAlert && (
        <div className="animate-fade-up flex max-w-xs items-start gap-2 rounded-2xl border border-rose-500/50 bg-[#1a090e]/95 px-3.5 py-2.5 text-[11px] text-rose-200 shadow-xl backdrop-blur-xl">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{screenAlert}</span>
        </div>
      )}

      {/* Live Transcript / Reply Popover */}
      {(transcript || reply || micHint || busyAi || showConnectApi) && visible && (
        <div className="glass-panel-dark animate-fade-up max-w-[280px] space-y-2 rounded-2xl px-3.5 py-3 text-[11.5px] text-white shadow-2xl">
          {transcript && (
            <p className="truncate font-mono text-[10px] text-slate-400">“{transcript}”</p>
          )}
          {micHint ? (
            <p className="leading-snug text-amber-200">{micHint}</p>
          ) : (
            <p className="leading-snug text-slate-100">{busyAi ? 'Thinking...' : reply}</p>
          )}
          {showConnectApi && (
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="neon-pill-btn inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Connect API Key
            </button>
          )}
        </div>
      )}

      {/* Orb Row */}
      {visible && (
        <div className="flex items-center gap-2">
          {speaking && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                isSpeakingRef.current = false;
                setSpeaking(false);
                if (userWantsListeningRef.current) scheduleResume(350);
              }}
              aria-label="Stop speaking"
              title="Stop speaking"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0b0d18]/90 text-slate-200 backdrop-blur-xl transition hover:border-rose-400/50 hover:text-rose-300"
            >
              <VolumeX className="h-4 w-4" />
            </button>
          )}

          <div className="relative flex flex-col items-center">
            <button
              type="button"
              onClick={toggleHandsFree}
              aria-label={handsFreeActive ? 'Stop continuous voice assistant' : 'Start continuous voice assistant'}
              title={handsFreeActive ? 'Continuous mode ON — tap to stop' : 'Tap to start hands-free continuous mode'}
              className={cn(
                'relative flex h-14 w-14 touch-manipulation select-none items-center justify-center rounded-full border text-white backdrop-blur-xl transition active:scale-95 hover:scale-105',
                handsFreeActive || speaking || listening
                  ? 'mic-orb-listening border-[#00E5A0]/75 bg-gradient-to-br from-[#7C5CFC] to-[#00E5A0]'
                  : 'border-white/20 bg-gradient-to-br from-[#1b1736]/95 to-[#0b1020]/95 shadow-xl shadow-[#7C5CFC]/30 hover:border-[#7C5CFC]/70'
              )}
            >
              {handsFreeActive ? <Mic className="h-6 w-6" /> : <MicOff className="h-5 w-5 opacity-90" />}
            </button>
            <span className="mt-1 inline-flex items-center gap-0.5 rounded-full border border-white/12 bg-[#090b14]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-200">
              {handsFreeActive ? (
                speaking ? (
                  'Speaking'
                ) : (
                  'Live'
                )
              ) : effectiveMode === 'ai' ? (
                <>
                  <Sparkles className="h-2.5 w-2.5 text-[#C4B5FD]" /> AI
                </>
              ) : (
                'Basic'
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
