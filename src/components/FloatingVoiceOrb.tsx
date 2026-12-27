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
  RotateCcw,
  ShieldAlert,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import {
  askVoiceAssistantWithByok,
  loadByokConfig,
  type VoiceChatMessage,
} from '../lib/byokClient';
import { cn } from '../lib/format';
import {
  ensureVoicesLoaded,
  isScreenShareSupported,
  isSpeechRecognitionSupported,
  parseDirectNavigationCommand,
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
  onNavigateBack?: () => void;
  onSearch?: (query: string) => void;
  onOpenUpgrade: () => void;
  onOpenApiSettings: () => void;
  onOpenSettings?: () => void;
  onOpenInstall: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

type SttLanguage = 'en-IN' | 'hi-IN';
const STT_LANG_STORAGE_KEY = 'ai_pulse_voice_stt_lang';
const SILENCE_AUTO_SEND_MS = 1100;

function loadSttLang(): SttLanguage {
  try {
    return localStorage.getItem(STT_LANG_STORAGE_KEY) === 'hi-IN' ? 'hi-IN' : 'en-IN';
  } catch {
    return 'en-IN';
  }
}

function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

const KEY_REQUIRED_MESSAGE =
  'Connect your Gemini or Grok API key in Settings to activate AI Voice Assistant';

export function FloatingVoiceOrb({
  visible,
  hasUltra,
  prefs,
  topModelSummary,
  screenSharing,
  screenAlert,
  onCaptureScreenFrame,
  onNavigate,
  onNavigateBack,
  onSearch,
  onOpenUpgrade,
  onOpenApiSettings,
  onOpenSettings,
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
  const [hasApiKey, setHasApiKey] = useState(() => Boolean(loadByokConfig().apiKey.trim()));
  const [providerLabel, setProviderLabel] = useState<string>('AI');
  const [historyCount, setHistoryCount] = useState(0);
  const [sttLang, setSttLang] = useState<SttLanguage>(loadSttLang);
  const [pipActive, setPipActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const pipStatusElRef = useRef<HTMLElement | null>(null);
  const pipMicBtnRef = useRef<HTMLButtonElement | null>(null);
  const toggleHandsFreeRef = useRef<() => void>(() => {});
  const onStopScreenShareRef = useRef(onStopScreenShare);
  onStopScreenShareRef.current = onStopScreenShare;
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const historyRef = useRef<VoiceChatMessage[]>([]);
  const userWantsListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isBusyRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const pendingUtteranceRef = useRef('');
  const dispatchedUtteranceRef = useRef(false);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const sttLangRef = useRef<SttLanguage>(sttLang);
  sttLangRef.current = sttLang;
  const hasUltraRef = useRef(hasUltra);
  hasUltraRef.current = hasUltra;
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

  const changeSttLang = (next: SttLanguage) => {
    setSttLang(next);
    sttLangRef.current = next;
    try {
      localStorage.setItem(STT_LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage limits
    }
  };

  const refreshKeyState = useCallback(() => {
    const cfg = loadByokConfig();
    const ok = Boolean(cfg.apiKey.trim());
    setHasApiKey(ok);
    if (cfg.provider === 'gemini') setProviderLabel('Gemini');
    else if (cfg.provider === 'groq') setProviderLabel('Groq');
    else setProviderLabel('AI');
    return cfg;
  }, []);

  const clearTimers = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const teardownRecognition = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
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
    pendingUtteranceRef.current = '';
    dispatchedUtteranceRef.current = false;
    clearTimers();
    teardownRecognition();
    stopSpeaking();
    isSpeakingRef.current = false;
    isBusyRef.current = false;
    setSpeaking(false);
    setBusyAi(false);
  }, [clearTimers, teardownRecognition]);

  const closePanel = useCallback(
    (e?: { stopPropagation?: () => void }) => {
      e?.stopPropagation?.();
      stopAll();
      setPanelOpen(false);
      setTranscript('');
      setReply(null);
      setMicHint(null);
      setShowConnectApi(false);
      setShowUpgradeCta(false);
    },
    [stopAll]
  );

  const closePipWindow = useCallback(() => {
    const win = pipWindowRef.current;
    pipWindowRef.current = null;
    pipStatusElRef.current = null;
    pipMicBtnRef.current = null;
    setPipActive(false);
    if (win && !win.closed) {
      try {
        win.close();
      } catch {
        // Ignore close errors
      }
    }
  }, []);

  const isDocPipSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { documentPictureInPicture?: { requestWindow?: unknown } })
        .documentPictureInPicture?.requestWindow
    );

  const openMiniMicPip = useCallback(async () => {
    const docPip = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;
    if (!docPip?.requestWindow) return;

    try {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.focus();
        return;
      }
      const pipWin = await docPip.requestWindow({ width: 280, height: 112 });
      pipWindowRef.current = pipWin;
      setPipActive(true);

      const doc = pipWin.document;
      doc.title = 'AI Pulse Mini-Mic';
      doc.body.style.margin = '0';
      doc.body.style.padding = '12px';
      doc.body.style.background = '#090b14';
      doc.body.style.color = '#f8fafc';
      doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      doc.body.style.display = 'flex';
      doc.body.style.flexDirection = 'column';
      doc.body.style.justifyContent = 'space-between';
      doc.body.style.height = '100vh';
      doc.body.style.boxSizing = 'border-box';
      doc.body.style.userSelect = 'none';

      const statusRow = doc.createElement('div');
      statusRow.style.display = 'flex';
      statusRow.style.alignItems = 'center';
      statusRow.style.gap = '6px';
      statusRow.style.fontSize = '11px';
      statusRow.style.fontWeight = '700';

      const dot = doc.createElement('span');
      dot.style.width = '8px';
      dot.style.height = '8px';
      dot.style.borderRadius = '999px';
      dot.style.background = '#00E5A0';

      const statusText = doc.createElement('span');
      statusText.textContent = 'AI Pulse · Ready';
      pipStatusElRef.current = statusText;
      statusRow.appendChild(dot);
      statusRow.appendChild(statusText);

      const btnRow = doc.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '8px';

      const micBtn = doc.createElement('button');
      micBtn.type = 'button';
      micBtn.textContent = 'Start Mic';
      micBtn.style.flex = '1';
      micBtn.style.height = '38px';
      micBtn.style.border = 'none';
      micBtn.style.borderRadius = '10px';
      micBtn.style.fontWeight = '700';
      micBtn.style.fontSize = '12px';
      micBtn.style.cursor = 'pointer';
      micBtn.style.color = '#050507';
      micBtn.style.background = '#00E5A0';
      micBtn.onclick = () => toggleHandsFreeRef.current();
      pipMicBtnRef.current = micBtn;

      const stopBtn = doc.createElement('button');
      stopBtn.type = 'button';
      stopBtn.textContent = 'Stop Share';
      stopBtn.style.flex = '1';
      stopBtn.style.height = '38px';
      stopBtn.style.border = '1px solid rgba(251,113,133,0.45)';
      stopBtn.style.borderRadius = '10px';
      stopBtn.style.fontWeight = '700';
      stopBtn.style.fontSize = '12px';
      stopBtn.style.cursor = 'pointer';
      stopBtn.style.color = '#fecdd3';
      stopBtn.style.background = 'rgba(225,29,72,0.22)';
      stopBtn.onclick = () => {
        onStopScreenShareRef.current();
        closePipWindow();
      };

      btnRow.appendChild(micBtn);
      btnRow.appendChild(stopBtn);
      doc.body.appendChild(statusRow);
      doc.body.appendChild(btnRow);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        pipStatusElRef.current = null;
        pipMicBtnRef.current = null;
        setPipActive(false);
      });
    } catch {
      closePipWindow();
    }
  }, [closePipWindow]);

  const startRecognitionInstanceRef = useRef<() => void>(() => {});

  const scheduleResume = useCallback(
    (delayMs = 220) => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (!userWantsListeningRef.current || isSpeakingRef.current || isBusyRef.current) return;
      resumeTimerRef.current = window.setTimeout(() => {
        if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
          startRecognitionInstanceRef.current();
        }
      }, delayMs);
    },
    []
  );

  const speakReply = useCallback(
    (text: string, suggestApi = false, suggestUpgrade = false) => {
      teardownRecognition();
      clearTimers();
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
            scheduleResume(250);
          }
        },
      });
    },
    [teardownRecognition, clearTimers, scheduleResume]
  );

  // Smooth barge-in: immediately interrupt TTS and start listening again
  const interruptAndListen = useCallback(() => {
    stopSpeaking();
    isSpeakingRef.current = false;
    setSpeaking(false);
    if (!userWantsListeningRef.current) {
      userWantsListeningRef.current = true;
      setHandsFreeActive(true);
    }
    scheduleResume(120);
  }, [scheduleResume]);

  const handleUtterance = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || isBusyRef.current) return;

      if (isSpeakingRef.current) {
        stopSpeaking();
        isSpeakingRef.current = false;
        setSpeaking(false);
      }

      teardownRecognition();
      clearTimers();

      const cfg = refreshKeyState();
      if (!cfg.apiKey.trim()) {
        stopAll();
        setReply(KEY_REQUIRED_MESSAGE);
        setShowConnectApi(true);
        return;
      }

      const activePrefs = prefsRef.current;

      // 1. Instant App Commands (zero LLM latency) before calling Gemini/Grok API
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
        if (directCmd.type === 'close-assistant') {
          closePanel();
          return;
        }
        if (directCmd.type === 'back') {
          if (onNavigateBack) onNavigateBack();
          else onNavigate('overview');
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'search') {
          if (onSearch) onSearch(directCmd.query);
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'scroll') {
          window.scrollBy({
            top: directCmd.direction === 'down' ? 420 : -420,
            behavior: 'smooth',
          });
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'settings') {
          if (onOpenSettings) onOpenSettings();
          else onOpenApiSettings();
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'navigate') {
          onNavigate(directCmd.tab);
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'upgrade') {
          onOpenUpgrade();
          speakReply(directCmd.reply);
          return;
        }
        if (directCmd.type === 'screen-share-on') {
          if (!hasUltraRef.current) {
            speakReply(
              activePrefs.language === 'hinglish'
                ? 'Live screen share Ultra plan mein unlock hota hai.'
                : 'Live screen sharing is available on the Ultra plan.',
              false,
              true
            );
            return;
          }
          if (isRunningAsInstalledPwa() && isScreenShareSupported()) {
            onStartScreenShare();
            speakReply(directCmd.reply);
          } else {
            speakReply('Install the app from Settings to unlock Screen Share, or attach a screenshot below.');
          }
          return;
        }
        if (directCmd.type === 'screen-share-off') {
          onStopScreenShare();
          speakReply(directCmd.reply);
          return;
        }
      }

      // 2. Direct Fast Gemini / Groq / OpenAI-compatible API call (with conversation history)
      const liveFrame = screenSharingRef.current ? captureFrameRef.current() : null;
      const frameToSend = liveFrame || attachedImageRef.current || null;

      if (frameToSend && !hasUltraRef.current) {
        speakReply(
          activePrefs.language === 'hinglish'
            ? 'Screen ya screenshot analyze karne ke liye Ultra plan unlock karein.'
            : 'Upgrade to Ultra to analyze your screen or screenshots with vision.',
          false,
          true
        );
        return;
      }

      isBusyRef.current = true;
      setBusyAi(true);
      setReply(null);
      setShowConnectApi(false);
      setShowUpgradeCta(false);

      try {
        const res = await askVoiceAssistantWithByok(
          cfg,
          clean,
          activePrefs.language,
          topSummaryRef.current,
          activePrefs.gender,
          frameToSend,
          historyRef.current
        );
        isBusyRef.current = false;
        setBusyAi(false);

        const nextHistory: VoiceChatMessage[] = [
          ...historyRef.current,
          { role: 'user' as const, content: clean },
          { role: 'assistant' as const, content: res.reply },
        ].slice(-10);
        historyRef.current = nextHistory;
        setHistoryCount(Math.floor(nextHistory.length / 2));

        speakReply(res.reply);
      } catch (err) {
        isBusyRef.current = false;
        setBusyAi(false);
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not reach your AI model right now. Please check your API key and try again.';
        const isAuthError = /401|403|invalid|unauthorized|api key/i.test(msg);
        speakReply(msg, isAuthError);
      }
    },
    [
      refreshKeyState,
      teardownRecognition,
      clearTimers,
      stopAll,
      closePanel,
      speakReply,
      onNavigate,
      onNavigateBack,
      onSearch,
      onOpenSettings,
      onOpenApiSettings,
      onOpenUpgrade,
      onStartScreenShare,
      onStopScreenShare,
    ]
  );

  const flushPendingUtterance = useCallback(() => {
    if (dispatchedUtteranceRef.current) return;
    const text = pendingUtteranceRef.current.trim();
    if (!text) return;
    dispatchedUtteranceRef.current = true;
    pendingUtteranceRef.current = '';
    teardownRecognition();
    void handleUtterance(text);
  }, [teardownRecognition, handleUtterance]);

  const startRecognitionInstance = useCallback(() => {
    if (!userWantsListeningRef.current || isSpeakingRef.current || isBusyRef.current) return;
    if (!isSpeechRecognitionSupported()) {
      userWantsListeningRef.current = false;
      setHandsFreeActive(false);
      setMicHint('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    teardownRecognition();
    pendingUtteranceRef.current = '';
    dispatchedUtteranceRef.current = false;

    const recog = new Ctor();
    // Default en-IN (clean Latin script for both Indian English & Hinglish); user can switch to hi-IN via toggle
    recog.lang = sttLangRef.current;
    recog.interimResults = true;
    recog.continuous = false;

    recog.onresult = (event) => {
      if (isSpeakingRef.current || isBusyRef.current || dispatchedUtteranceRef.current) return;
      let combined = '';
      let gotFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        combined += (res[0]?.transcript || '') + ' ';
        if (res.isFinal) gotFinal = true;
      }
      const clean = combined.trim();
      if (!clean) return;
      pendingUtteranceRef.current = clean;
      setTranscript(clean);

      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      if (gotFinal) {
        flushPendingUtterance();
      } else {
        // Short 1.1s silence timer so we auto-stop & send immediately instead of waiting for browser timeout
        silenceTimerRef.current = window.setTimeout(() => {
          flushPendingUtterance();
        }, SILENCE_AUTO_SEND_MS);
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
      if (!dispatchedUtteranceRef.current && pendingUtteranceRef.current.trim()) {
        flushPendingUtterance();
        return;
      }
      if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
        scheduleResume(350);
      }
    };

    recog.onend = () => {
      recogRef.current = null;
      setListening(false);
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (!dispatchedUtteranceRef.current && pendingUtteranceRef.current.trim()) {
        flushPendingUtterance();
        return;
      }
      if (userWantsListeningRef.current && !isSpeakingRef.current && !isBusyRef.current) {
        scheduleResume(250);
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
  }, [teardownRecognition, flushPendingUtterance, scheduleResume]);

  startRecognitionInstanceRef.current = startRecognitionInstance;

  const toggleHandsFree = () => {
    setPanelOpen(true);
    const cfg = refreshKeyState();

    // Strict API-key gate: never activate mic without a key
    if (!cfg.apiKey.trim()) {
      stopAll();
      setReply(KEY_REQUIRED_MESSAGE);
      setShowConnectApi(true);
      return;
    }

    // Smooth barge-in if speaking: tap interrupts TTS and immediately resumes listening
    if (speaking) {
      interruptAndListen();
      return;
    }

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

  toggleHandsFreeRef.current = toggleHandsFree;

  const resetConversation = () => {
    historyRef.current = [];
    setHistoryCount(0);
    setTranscript('');
    setReply('Fresh chat started. Ask me anything!');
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
    refreshKeyState();
  }, [refreshKeyState, visible, panelOpen]);

  useEffect(() => {
    const onFocus = () => {
      refreshKeyState();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onFocus);
    };
  }, [refreshKeyState]);

  useEffect(() => {
    if (!visible) stopAll();
  }, [visible, stopAll]);

  // Keep optional Document PiP mini-mic window synced & close when screen share stops
  useEffect(() => {
    if (!screenSharing) {
      closePipWindow();
      return;
    }
    if (pipStatusElRef.current) {
      pipStatusElRef.current.textContent = !hasApiKey
        ? 'API Key Required'
        : busyAi
        ? 'AI Pulse · Thinking...'
        : speaking
        ? 'AI Pulse · Speaking'
        : handsFreeActive
        ? 'AI Pulse · Live Mic'
        : 'AI Pulse · Sharing Screen';
    }
    if (pipMicBtnRef.current) {
      pipMicBtnRef.current.textContent = speaking
        ? 'Tap to Ask'
        : handsFreeActive
        ? 'Stop Mic'
        : 'Start Mic';
      pipMicBtnRef.current.style.background = handsFreeActive ? '#fb7185' : '#00E5A0';
      pipMicBtnRef.current.style.color = '#050507';
    }
  }, [screenSharing, handsFreeActive, speaking, busyAi, hasApiKey, closePipWindow]);

  useEffect(() => {
    return () => {
      closePipWindow();
    };
  }, [closePipWindow]);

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

      {/* Screen-Share Active Status Pill (+ optional Document PiP mini-mic on Desktop Chrome/Edge) */}
      {screenSharing && (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {isDocPipSupported && !pipActive && (
            <button
              type="button"
              onClick={() => void openMiniMicPip()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#7C5CFC]/55 bg-[#120e24]/95 px-3 py-1 text-[11px] font-bold text-[#DDD6FE] shadow-lg backdrop-blur-xl transition hover:bg-[#7C5CFC] hover:text-white"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>Mini-Mic</span>
            </button>
          )}
          <button
            type="button"
            onClick={onStopScreenShare}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-rose-400/55 bg-[#1a0b12]/92 px-3.5 py-1.5 text-[11px] font-bold text-rose-200 shadow-lg shadow-rose-950/50 backdrop-blur-xl transition hover:bg-rose-600 hover:text-white"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
            <span>Watching Screen — Stop Sharing</span>
            <MonitorOff className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Live Scam Alert Chip */}
      {screenAlert && (
        <div className="animate-fade-up flex max-w-xs items-start gap-2 rounded-2xl border border-rose-500/50 bg-[#1a090e]/95 px-3.5 py-2.5 text-[11px] text-rose-200 shadow-xl backdrop-blur-xl">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{screenAlert}</span>
        </div>
      )}

      {/* Gemini-Live-Style Corner Assistant Panel */}
      {panelOpen && visible && (
          <div className="glass-panel-dark animate-fade-up w-[min(316px,calc(100vw-32px))] space-y-2.5 rounded-2xl p-3.5 text-[11.5px] text-white shadow-2xl">
            <div className="relative flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {hasApiKey ? (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                )}
                <span className="truncate font-display text-xs font-bold text-white">
                  AI Pulse Voice
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase',
                    hasApiKey
                      ? 'bg-[#7C5CFC]/25 text-[#DDD6FE]'
                      : 'bg-amber-500/15 text-amber-300'
                  )}
                >
                  {hasApiKey ? providerLabel : 'Key Required'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {hasApiKey && (
                  <div
                    className="inline-flex rounded-md border border-white/12 bg-white/[0.04] p-0.5 font-mono text-[9px] font-bold"
                    title="Speech recognition language (EN = English/Hinglish Latin script, HI = pure Hindi Devanagari)"
                  >
                    <button
                      type="button"
                      onClick={() => changeSttLang('en-IN')}
                      className={cn(
                        'rounded px-1.5 py-0.5 transition',
                        sttLang === 'en-IN'
                          ? 'bg-[#00E5A0] text-[#050507]'
                          : 'text-slate-400 hover:text-white'
                      )}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => changeSttLang('hi-IN')}
                      className={cn(
                        'rounded px-1.5 py-0.5 transition',
                        sttLang === 'hi-IN'
                          ? 'bg-[#7C5CFC] text-white'
                          : 'text-slate-400 hover:text-white'
                      )}
                    >
                      HI
                    </button>
                  </div>
                )}
                {hasApiKey && historyCount > 0 && (
                  <button
                    type="button"
                    onClick={resetConversation}
                    aria-label="Start new voice conversation"
                    title="New conversation"
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePanel}
                  aria-label="Close AI Pulse Voice panel"
                  className="relative z-10 rounded-lg p-1 text-slate-400 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {!hasApiKey ? (
              <div className="space-y-3 py-1">
                <p className="leading-relaxed text-slate-200">{KEY_REQUIRED_MESSAGE}</p>
                <button
                  type="button"
                  onClick={onOpenApiSettings}
                  className="neon-pill-btn inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold text-white"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Open API Key Settings
                </button>
              </div>
            ) : (
              <>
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
                  <p className="inline-flex items-center gap-1.5 leading-snug text-[#C4B5FD]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C4B5FD]" />
                    Thinking...
                  </p>
                ) : reply ? (
                  <p className="leading-snug text-slate-100">{reply}</p>
                ) : (
                  <p className="leading-snug text-slate-400">
                    Tap the mic — ask anything or say &ldquo;open rankings&rdquo;.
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
                    Open API Key Settings
                  </button>
                )}
              </>
            )}
          </div>
        )}

      {/* Orb Row */}
      {visible && (
        <div className="flex items-center gap-2">
          {speaking && (
            <button
              type="button"
              onClick={interruptAndListen}
              aria-label="Stop speaking and ask next question"
              title="Stop speaking & listen"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0b0d18]/90 text-slate-200 backdrop-blur-xl transition hover:border-rose-400/50 hover:text-rose-300"
            >
              <VolumeX className="h-4 w-4" />
            </button>
          )}

          <div className="relative flex flex-col items-center">
            <button
              type="button"
              onClick={toggleHandsFree}
              aria-label={
                !hasApiKey
                  ? 'API key required to activate AI Voice Assistant'
                  : speaking
                  ? 'Interrupt speaking and ask next question'
                  : handsFreeActive
                  ? 'Stop AI Voice Assistant'
                  : 'Start AI Voice Assistant'
              }
              title={
                !hasApiKey
                  ? KEY_REQUIRED_MESSAGE
                  : speaking
                  ? 'Tap to interrupt & speak'
                  : handsFreeActive
                  ? 'Live conversation ON — tap to stop'
                  : 'Tap to start AI Voice Assistant'
              }
              className={cn(
                'relative flex h-14 w-14 touch-manipulation select-none items-center justify-center rounded-full border text-white backdrop-blur-xl transition active:scale-95 hover:scale-105',
                !hasApiKey
                  ? 'border-amber-400/40 bg-gradient-to-br from-[#1b1829]/95 to-[#0b0d16]/95 text-amber-200 shadow-lg shadow-black/40 hover:border-amber-300/70'
                  : handsFreeActive || speaking || listening
                  ? 'mic-orb-listening border-[#00E5A0]/75 bg-gradient-to-br from-[#7C5CFC] to-[#00E5A0]'
                  : 'border-white/20 bg-gradient-to-br from-[#1b1736]/95 to-[#0b1020]/95 shadow-xl shadow-[#7C5CFC]/30 hover:border-[#7C5CFC]/70'
              )}
            >
              {!hasApiKey ? (
                <Lock className="h-5 w-5 text-amber-300" />
              ) : handsFreeActive ? (
                <Mic className="h-6 w-6" />
              ) : (
                <MicOff className="h-5 w-5 opacity-90" />
              )}
            </button>
            <span className="mt-1 inline-flex items-center gap-0.5 rounded-full border border-white/12 bg-[#090b14]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-200">
              {!hasApiKey ? (
                'Locked'
              ) : handsFreeActive ? (
                speaking ? (
                  'Tap to Ask'
                ) : busyAi ? (
                  'Thinking'
                ) : (
                  'Live'
                )
              ) : (
                <>
                  <Sparkles className="h-2.5 w-2.5 text-[#C4B5FD]" /> {providerLabel}
                </>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
