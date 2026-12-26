import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Crown,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  MonitorCheck,
  MonitorOff,
  ShieldAlert,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import { askVoiceAssistantWithByok, loadByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import {
  ensureVoicesLoaded,
  isScreenShareSupported,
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
  hasUltra: boolean;
  prefs: VoiceAssistantPrefs;
  models: AIModel[];
  freeTools: FreeTool[];
  topModelSummary: string;
  screenSharing: boolean;
  screenAlert: string | null;
  onCaptureScreenFrame: () => string | null;
  onNavigate: (tab: ActiveTab) => void;
  onOpenUpgrade: () => void;
  onOpenApiSettings: () => void;
  onOpenInstall: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

export function FloatingVoiceOrb({
  visible,
  hasUltra,
  prefs,
  models,
  freeTools,
  topModelSummary,
  screenSharing,
  screenAlert,
  onCaptureScreenFrame,
  onNavigate,
  onOpenUpgrade,
  onOpenApiSettings,
  onOpenInstall,
  onStartScreenShare,
  onStopScreenShare,
}: FloatingVoiceOrbProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busyAi, setBusyAi] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [showConnectApi, setShowConnectApi] = useState(false);
  const [showUpgradeCta, setShowUpgradeCta] = useState(false);
  const [effectiveMode, setEffectiveMode] = useState<'basic' | 'ai'>('basic');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const userWantsListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isBusyRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const hasUltraRef = useRef(hasUltra);
  hasUltraRef.current = hasUltra;
  const modelsRef = useRef(models);
  modelsRef.current = models;
  const toolsRef = useRef(freeTools);
  toolsRef.current = freeTools;
  const topSummaryRef = useRef(topModelSummary);
  topSummaryRef.current = topModelSummary;
  const attachedImageRef = useRef<string | null>(attachedImage);
  attachedImageRef.current = attachedImage;
  const screenSharingRef = useRef(screenSharing);
  screenSharingRef.current = screenSharing;
  const captureFrameRef = useRef(onCaptureScreenFrame);
  captureFrameRef.current = onCaptureScreenFrame;

  const isInstalledPwa = isRunningAsInstalledPwa();
  const shareApiSupported = isScreenShareSupported();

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

  const speakReply = useCallback(
    (text: string, suggestApi = false, suggestUpgrade = false) => {
      teardownRecognition();
      clearResumeTimer();
      setReply(text);
      setShowConnectApi(suggestApi);
      setShowUpgradeCta(suggestUpgrade);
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

      teardownRecognition();
      clearResumeTimer();

      const activePrefs = prefsRef.current;
      const cfg = loadByokConfig();
      const hasByok = Boolean(cfg.apiKey.trim());

      // Capture live video frame OR attached screenshot for Gemini Vision
      const liveFrame = screenSharingRef.current ? captureFrameRef.current() : null;
      const frameToSend = liveFrame || attachedImageRef.current || null;

      // 1. Direct instant navigation / control command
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
        else if (directCmd.type === 'screen-share-on') {
          if (!hasUltraRef.current) {
            speakReply(
              activePrefs.language === 'hinglish'
                ? 'Live screen share aur Gemini Vision analysis Ultra plan mein unlock hota hai.'
                : 'Live screen sharing and Gemini Vision analysis are available on the Ultra plan.',
              false,
              true
            );
            return;
          }
          if (isRunningAsInstalledPwa() && isScreenShareSupported()) {
            onStartScreenShare();
          } else {
            speakReply('Install the app from Settings to unlock Screen Share, or attach a screenshot below.');
            return;
          }
        } else if (directCmd.type === 'screen-share-off') onStopScreenShare();
        speakReply(directCmd.reply);
        return;
      }

      // 2. API-Key + Ultra Gated Full AI Mode (with Gemini Vision frame if sharing/attached!)
      if (hasUltraRef.current && hasByok && (activePrefs.mode === 'ai' || Boolean(frameToSend))) {
        setEffectiveMode('ai');
        isBusyRef.current = true;
        setBusyAi(true);
        setShowConnectApi(false);
        setShowUpgradeCta(false);
        try {
          const res = await askVoiceAssistantWithByok(
            cfg,
            clean,
            activePrefs.language,
            topSummaryRef.current,
            activePrefs.gender,
            frameToSend
          );
          isBusyRef.current = false;
          setBusyAi(false);
          speakReply(res.reply);
          return;
        } catch {
          isBusyRef.current = false;
          setBusyAi(false);
        }
      }

      // If user attached a screenshot or is sharing without Ultra -> prompt to upgrade
      if (frameToSend && !hasUltraRef.current) {
        speakReply(
          activePrefs.language === 'hinglish'
            ? 'Gemini Vision se screen ya screenshot analyze karne ke liye Ultra plan unlock karein.'
            : 'Upgrade to Ultra to analyze your screen or screenshots with Gemini Vision.',
          false,
          true
        );
        return;
      }

      // If user has Ultra and attached a screenshot or is sharing without an API key -> prompt to connect key
      if (frameToSend && !hasByok) {
        speakReply(
          activePrefs.language === 'hinglish'
            ? activePrefs.gender === 'female'
              ? 'Screen dekhne aur jawab dene ke liye apni Gemini API key connect karein — main turant help karungi!'
              : 'Screen dekhne aur jawab dene ke liye apni Gemini API key connect karein — main turant help karunga!'
            : 'Please connect your Gemini API key so I can see your screen and answer accurately.',
          true
        );
        return;
      }

      // 3. Built-in In-App Knowledge Brain (No API Key)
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
        speakReply(
          knowledgeReply.reply,
          Boolean(knowledgeReply.type === 'reply' && knowledgeReply.suggestApi)
        );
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
    setPanelOpen(true);
    if (userWantsListeningRef.current) {
      stopAll();
      return;
    }
    setTranscript('');
    setMicHint(null);
    setShowConnectApi(false);
    setShowUpgradeCta(false);
    userWantsListeningRef.current = true;
    setHandsFreeActive(true);
    startRecognitionInstance();
  };

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
        setPanelOpen(true);
        setReply('Screenshot attached! Tap the mic and ask anything about it.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  useEffect(() => {
    ensureVoicesLoaded();
  }, []);

  useEffect(() => {
    stopSpeaking();
    isSpeakingRef.current = false;
    setSpeaking(false);
  }, [prefs.language, prefs.gender]);

  useEffect(() => {
    const cfg = loadByokConfig();
    setEffectiveMode(hasUltra && prefs.mode === 'ai' && cfg.apiKey.trim() ? 'ai' : 'basic');
  }, [hasUltra, prefs.mode, visible, panelOpen]);

  useEffect(() => {
    if (!visible) stopAll();
  }, [visible, stopAll]);

  if (!visible && !screenSharing) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-[60] flex flex-col items-end gap-2 md:bottom-5 md:right-5">
      {/* Hidden screenshot upload input (mobile fallback for Screen Share) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
        aria-label="Capture or upload screenshot"
      />

      {/* Screen-Share Active Status Pill */}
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

      {/* Live Scam Alert Chip */}
      {screenAlert && (
        <div className="animate-fade-up flex max-w-xs items-start gap-2 rounded-2xl border border-rose-500/50 bg-[#1a090e]/95 px-3.5 py-2.5 text-[11px] text-rose-200 shadow-xl backdrop-blur-xl">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{screenAlert}</span>
        </div>
      )}

      {/* Gemini-Live-Style Corner Assistant Panel */}
      {(panelOpen ||
        transcript ||
        reply ||
        micHint ||
        busyAi ||
        attachedImage ||
        showConnectApi ||
        showUpgradeCta) &&
        visible && (
          <div className="glass-panel-dark animate-fade-up w-[min(300px,calc(100vw-32px))] space-y-2.5 rounded-2xl p-3.5 text-[11.5px] text-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                <span className="font-display text-xs font-bold text-white">AI Pulse Live</span>
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-slate-300">
                  {effectiveMode === 'ai' ? 'AI Vision' : 'Local'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Collapse assistant panel"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {attachedImage && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#00E5A0]/35 bg-[#00E5A0]/10 p-2">
                <div className="flex min-w-0 items-center gap-2">
                  <img
                    src={attachedImage}
                    alt="Attached screenshot preview"
                    className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
                  />
                  <span className="truncate text-[10.5px] font-semibold text-[#00E5A0]">
                    Screenshot ready
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  aria-label="Remove attached screenshot"
                  className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {transcript && (
              <p className="truncate font-mono text-[10px] text-slate-400">“{transcript}”</p>
            )}

            {micHint ? (
              <p className="leading-snug text-amber-200">{micHint}</p>
            ) : busyAi ? (
              <p className="leading-snug text-[#C4B5FD]">Thinking...</p>
            ) : reply ? (
              <p className="leading-snug text-slate-100">{reply}</p>
            ) : (
              <p className="leading-snug text-slate-400">
                Tap the mic to speak, or share your screen / attach a screenshot.
              </p>
            )}

            {/* Screen Share (Ultra + Installed PWA Only) + Screenshot Vision Fallback */}
            <div className="space-y-1.5 border-t border-white/10 pt-2">
              {!hasUltra ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-3 py-1.5 text-[11px] font-bold text-[#DDD6FE] transition hover:bg-[#7C5CFC]/25"
                  >
                    <Crown className="h-3.5 w-3.5 text-[#C4B5FD]" />
                    Ultra · Share Entire Screen (₹99)
                  </button>
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[10.5px] font-semibold text-slate-300 transition hover:border-[#00E5A0]/45 hover:text-white"
                  >
                    <Lock className="h-3 w-3 text-[#00E5A0]" />
                    Ultra · Gemini Vision Screenshot
                  </button>
                </>
              ) : (
                <>
                  {isInstalledPwa ? (
                    shareApiSupported ? (
                      screenSharing ? (
                        <button
                          type="button"
                          onClick={onStopScreenShare}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-500"
                        >
                          <MonitorOff className="h-3.5 w-3.5" />
                          Stop Sharing
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onStartScreenShare}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-200 transition hover:bg-sky-500/25"
                        >
                          <MonitorCheck className="h-3.5 w-3.5" />
                          Share Entire Screen
                        </button>
                      )
                    ) : (
                      <p className="text-[10px] leading-snug text-amber-200">
                        Screen sharing is not supported on this mobile browser — use Capture / Upload Screenshot below.
                      </p>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenInstall}
                      className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-[#7C5CFC]/50 hover:text-white"
                    >
                      <Lock className="h-3 w-3 text-[#A78BFA]" />
                      <span>Install the app from Settings to unlock Screen Share.</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.12]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#00E5A0]" />
                    Capture / Upload Screenshot
                  </button>
                </>
              )}
            </div>

            {showUpgradeCta && !hasUltra && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="neon-pill-btn inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white"
              >
                <Crown className="h-3.5 w-3.5" />
                Upgrade to Ultra (₹99)
              </button>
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
              title={handsFreeActive ? 'Continuous mode ON — tap to stop' : 'Tap to start hands-free voice assistant'}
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
                'Local'
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
