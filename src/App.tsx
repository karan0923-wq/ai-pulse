import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  formatDateShort,
  getTodayUtcIso,
  isValidVerifiedReleaseDate,
} from './lib/format';
import {
  clearGrantedProCache,
  checkCurrentUserProGrant,
  getCachedProGrantExpiry,
} from './lib/proGrants';
import {
  loadLastSeenUpdateId,
  loadUpdateAlertsEnabled,
  markUpdateOptInDismissed,
  requestUpdateNotificationPermission,
  saveLastSeenUpdateId,
  saveUpdateAlertsEnabled,
  shouldShowUpdateOptInModal,
  showNativeUpdateNotification,
} from './lib/updateAlerts';
import { AccountSettingsModal } from './components/AccountSettingsModal';
import { AdminImportDrawer } from './components/AdminImportDrawer';
import { AppSettingsModal } from './components/AppSettingsModal';
import {
  applyAppPreferencesToDom,
  loadAppPreferences,
  resolveEffectiveTheme,
  saveAppPreferences,
  type AppPreferences,
} from './lib/appPreferences';
import { AiIqQuiz } from './components/AiIqQuiz';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { AuthSignInModal } from './components/AuthSignInModal';
import { CapabilityMatrix } from './components/CapabilityMatrix';
import { CinematicSplashLoader } from './components/CinematicSplashLoader';
import { CompareModal } from './components/CompareModal';
import { CookieStorageBanner } from './components/CookieStorageBanner';
import { EntryLandingScreen } from './components/EntryLandingScreen';
import { FloatingVoiceOrb } from './components/FloatingVoiceOrb';
import { FreeAITools } from './components/FreeAITools';
import { Header, type ActiveTab } from './components/Header';
import { HeroOverviewHeader } from './components/HeroOverviewHeader';
import { IdeasVault } from './components/IdeasVault';
import { InstallAppModal, type BeforeInstallPromptEvent } from './components/InstallAppModal';
import { KpiStrip } from './components/KpiStrip';
import { LocationOptInModal } from './components/LocationOptInModal';
import { ModelDetailDrawer } from './components/ModelDetailDrawer';
import { NotFoundView } from './components/NotFoundView';
import { ProfileOnboardingModal } from './components/ProfileOnboardingModal';
import { ProGateOverlay } from './components/ProGateOverlay';
import { PromptStudio } from './components/PromptStudio';
import { RankingsTable } from './components/RankingsTable';
import { SafetyThreatRadar } from './components/SafetyThreatRadar';
import { SchemaPipelineView } from './components/SchemaPipelineView';
import { SecurityPrivacyView } from './components/SecurityPrivacyView';
import { SidebarNav } from './components/SidebarNav';
import { TermsOfServiceModal } from './components/TermsOfServiceModal';
import { ThemePickerModal } from './components/ThemePickerModal';
import { UpdateAlertsOptInModal } from './components/UpdateAlertsOptInModal';
import { UpdatesFeed } from './components/UpdatesFeed';
import { UpgradeProModal } from './components/UpgradeProModal';
import { WorldNowRadar } from './components/WorldNowRadar';
import {
  canAccessAdminControls,
  hasUltraAccess,
  isOwnerAccount,
  loadCurrentUser,
  setOwnerPreviewPlan,
  signInWithGoogleProfile,
  signOutCurrentUser,
  updateUserProfile,
  type AiFocusArea,
  type SignInResult,
  type UserPlan,
  type UserProfile,
  type UserUseCase,
} from './lib/authService';
import { inspectScreenFrameForScamWithByok, loadByokConfig, type ByokConfig } from './lib/byokClient';
import {
  isScreenShareSupported,
  loadVoicePrefsForUser,
  saveVoicePrefsForUser,
  speakText,
  type VoiceAssistantPrefs,
} from './lib/voiceAssistant';
import { clearAllAiPulseLocalData } from './lib/localDataManager';
import {
  hasLocalGpsLocationForCurrentDevice,
  isLocationPromptDismissed,
  markLocationPromptDismissed,
  recordUserSignInDevice,
  requestAndSaveGpsLocation,
  saveSupabaseAccessToken,
} from './lib/deviceTracker';
import {
  approvePaymentRequest,
  loadPaymentRequests,
  rejectPaymentRequest,
  type PaymentRequestRecord,
} from './lib/paymentRequests';
import {
  canAccessProTabs,
  isIndiaRegionActive,
  loadRegionOverride,
  saveRegionOverride,
  type PaidTierId,
  type RegionOverride,
} from './lib/pricing';
import {
  clearDiscoveredModels,
  loadCachedClientSync,
  loadClientSyncConfig,
  mergeLiveModels,
  mergeLiveUpdates,
  runClientLiveSync,
  saveClientSyncConfig,
  shouldAutoSyncOnLoad,
} from './lib/liveSync';
import {
  clearPersistedDataset,
  getSeedFreeTools,
  getSeedModels,
  getSeedUpdates,
  loadInitialDataset,
  loadInitialTheme,
  mergeById,
  saveDataset,
  saveTheme,
} from './lib/store';
import {
  consumeSupabaseOAuthCallback,
  fetchModelsFromSupabase,
  fetchUpdatesFromSupabase,
  isSupabaseConfigured,
} from './lib/supabase';
import type {
  AIModel,
  ChangelogUpdate,
  DatasetState,
  FreeTool,
  LiveSyncPayload,
} from './types/aiPulse';

export default function App() {
  const [dataset, setDataset] = useState<DatasetState>(() => loadInitialDataset());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadInitialTheme());
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [globalQuery, setGlobalQuery] = useState('');
  const [inspectedModelId, setInspectedModelId] = useState<string | null>(null);
  const [inspectedTool, setInspectedTool] = useState<FreeTool | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminSection, setAdminSection] = useState<'import' | 'export' | 'pipeline'>('import');
  const [installOpen, setInstallOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [supabaseError, setSupabaseError] = useState<string | null>(null);

  // Account, Profile Onboarding, Plan & Owner Role state (localStorage, Supabase profiles-ready)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => loadCurrentUser());
  const [signInOpen, setSignInOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeInitialTier, setUpgradeInitialTier] = useState<PaidTierId>('ultra');
  const [termsOpen, setTermsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => loadByokConfig());
  const [voicePrefs, setVoicePrefs] = useState<VoiceAssistantPrefs>(() =>
    loadVoicePrefsForUser(loadCurrentUser()?.email)
  );
  const [screenSharing, setScreenSharing] = useState(false);
  const [screenStatus, setScreenStatus] = useState<string | null>(null);
  const [screenAlert, setScreenAlert] = useState<string | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenTimerRef = useRef<number | null>(null);
  const screenBusyRef = useRef(false);
  const openUpgradeModal = useCallback((tier: PaidTierId = 'ultra') => {
    setUpgradeInitialTier(tier);
    setUpgradeOpen(true);
  }, []);
  const [splashState, setSplashState] = useState<{ visible: boolean; mode: 'boot' | 'auth' }>({
    visible: true,
    mode: 'boot',
  });
  const [showEntryScreen, setShowEntryScreen] = useState<boolean>(() => !loadCurrentUser());
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('ai_pulse_banner_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [regionOverride, setRegionOverride] = useState<RegionOverride>(() => loadRegionOverride());
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>(() =>
    loadPaymentRequests()
  );
  const isOwner = isOwnerAccount(currentUser);
  const canUseAdmin = canAccessAdminControls(currentUser);
  const isIndiaRegion = isIndiaRegionActive(regionOverride);
  const userHasPro = canAccessProTabs(currentUser, regionOverride);
  const userHasUltra = hasUltraAccess(currentUser);

  // Sync voice prefs whenever active user changes (always OFF by default per user)
  useEffect(() => {
    setVoicePrefs(loadVoicePrefsForUser(currentUser?.email));
  }, [currentUser?.email]);

  const handleUpdateVoicePrefs = useCallback(
    (next: VoiceAssistantPrefs) => {
      setVoicePrefs(next);
      saveVoicePrefsForUser(currentUser?.email, next);
    },
    [currentUser?.email]
  );

  const stopScreenShareGuard = useCallback(() => {
    if (screenTimerRef.current !== null) {
      window.clearInterval(screenTimerRef.current);
      screenTimerRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
      screenVideoRef.current = null;
    }
    setScreenSharing(false);
    setScreenStatus('Screen Share Guard stopped. No frames were stored.');
    setScreenAlert(null);
  }, []);

  const captureCurrentScreenFrame = useCallback((): string | null => {
    const video = screenVideoRef.current;
    if (!screenStreamRef.current || !video || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    try {
      const canvas = document.createElement('canvas');
      const targetW = Math.min(960, video.videoWidth);
      const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      return canvas.toDataURL('image/jpeg', 0.68);
    } catch {
      return null;
    }
  }, []);

  const startScreenShareGuard = useCallback(async () => {
    if (!hasUltraAccess(currentUser)) {
      openUpgradeModal('ultra');
      return;
    }
    if (!isScreenShareSupported()) {
      setScreenStatus('Screen sharing is not supported on this browser. Use desktop Chrome or Edge.');
      return;
    }
    const cfg = loadByokConfig();
    if (!cfg.apiKey.trim() || cfg.provider === 'groq') {
      setScreenStatus('Connect a vision-capable Gemini or OpenAI-compatible BYOK key first (Settings / API Keys).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      setScreenAlert(null);
      setScreenStatus('Watching screen every 4.5 seconds in memory — nothing is saved.');

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play().catch(() => {});
      screenVideoRef.current = video;

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => stopScreenShareGuard();
      }

      const scanFrame = async () => {
        if (!screenStreamRef.current || screenBusyRef.current || !ctx) return;
        if (video.videoWidth === 0 || video.videoHeight === 0) return;
        screenBusyRef.current = true;
        try {
          const targetW = Math.min(960, video.videoWidth);
          const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
          const liveCfg = loadByokConfig();
          const result = await inspectScreenFrameForScamWithByok(
            liveCfg,
            dataUrl,
            voicePrefs.language
          );
          if (result.threatDetected) {
            const msg = result.spokenWarning || result.reason;
            setScreenAlert(msg);
            setScreenStatus(`Alert (${result.severity.toUpperCase()}): ${result.reason}`);
            if (voicePrefs.spokenSafetyAlerts) {
              speakText(msg, {
                language: voicePrefs.language,
                gender: voicePrefs.gender,
              });
            }
          } else {
            setScreenAlert(null);
            setScreenStatus(`Last frame safe · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`);
          }
        } catch {
          setScreenStatus('Skipped one frame (temporary API limit or network hiccup).');
        } finally {
          screenBusyRef.current = false;
        }
      };

      void scanFrame();
      screenTimerRef.current = window.setInterval(() => {
        void scanFrame();
      }, 4500);
    } catch {
      setScreenSharing(false);
      setScreenStatus('Screen share permission cancelled.');
    }
  }, [currentUser, openUpgradeModal, stopScreenShareGuard, voicePrefs.language, voicePrefs.gender, voicePrefs.spokenSafetyAlerts]);

  useEffect(() => {
    if (!userHasUltra && screenSharing) {
      stopScreenShareGuard();
    }
  }, [userHasUltra, screenSharing, stopScreenShareGuard]);

  useEffect(() => {
    return () => {
      stopScreenShareGuard();
    };
  }, [stopScreenShareGuard]);

  const topModelSummary = useMemo(() => {
    const topAa = [...dataset.models]
      .filter((m) => m.intelligenceIndex !== null)
      .sort((a, b) => (b.intelligenceIndex ?? 0) - (a.intelligenceIndex ?? 0))[0];
    if (!topAa) return 'Dashboard ready.';
    return voicePrefs.language === 'hinglish'
      ? `Abhi number one reasoning model ${topAa.name} hai by ${topAa.provider}, AA score ${topAa.intelligenceIndex}.`
      : `The current number one reasoning model is ${topAa.name} by ${topAa.provider} with an AA score of ${topAa.intelligenceIndex}.`;
  }, [dataset.models, voicePrefs.language]);

  // Strict Auth Gate: keep unauthenticated users on Entry/Sign-In experience
  useEffect(() => {
    if (!currentUser) {
      setShowEntryScreen(true);
    }
  }, [currentUser]);

  // Complete live Supabase Google OAuth callback redirect if `#access_token=...` is present
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const oauthUser = await consumeSupabaseOAuthCallback();
      if (cancelled || !oauthUser) return;
      const result = signInWithGoogleProfile(
        oauthUser.email,
        oauthUser.fullName,
        oauthUser.avatarUrl,
        oauthUser.userId
      );
      if (oauthUser.accessToken) {
        saveSupabaseAccessToken(oauthUser.accessToken);
      }
      void recordUserSignInDevice({
        id: oauthUser.userId || result.user.id,
        email: result.user.email,
        fullName: result.user.fullName,
      });
      setCurrentUser(result.user);
      setShowEntryScreen(false);
      setSignInOpen(false);
      setSplashState({ visible: true, mode: 'auth' });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissEntryScreen = useCallback(() => {
    if (!currentUser) {
      setSignInOpen(true);
      return;
    }
    setShowEntryScreen(false);
    try {
      sessionStorage.setItem('ai_pulse_entry_dismissed_v1', '1');
    } catch {
      // Ignore storage errors
    }
  }, [currentUser]);

  const replayEntryScreen = useCallback(() => {
    setShowEntryScreen(true);
    try {
      sessionStorage.removeItem('ai_pulse_entry_dismissed_v1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem('ai_pulse_banner_dismissed_v1', '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const tabHistoryRef = useRef<ActiveTab[]>([]);

  const handleTabChange = useCallback(
    (tab: ActiveTab) => {
      if (!currentUser && tab !== 'privacy') {
        setSignInOpen(true);
        return;
      }
      if (tab === 'schema' && !isOwnerAccount(currentUser)) {
        setActiveTab('overview');
        return;
      }
      setActiveTab((prev) => {
        if (prev !== tab) {
          tabHistoryRef.current = [...tabHistoryRef.current.slice(-14), prev];
        }
        return tab;
      });
    },
    [currentUser]
  );

  const handleNavigateBack = useCallback(() => {
    const prevTab = tabHistoryRef.current.pop();
    setActiveTab(prevTab ?? 'overview');
  }, []);

  // Redirect away from owner-only Schema tab if signed out or non-owner
  useEffect(() => {
    if (activeTab === 'schema' && !isOwner) {
      setActiveTab('overview');
    }
  }, [activeTab, isOwner]);

  // Dynamic per-section SEO title and meta description for Google discoverability
  useEffect(() => {
    const SEO_BY_TAB: Record<ActiveTab, { title: string; description: string }> = {
      overview: {
        title: 'AI Pulse (aipulseweb.in) – Frontier AI Tracker, Live Rankings & Prompt Studio',
        description:
          'Track frontier AI models, live rankings, Gemini vs ChatGPT vs Claude benchmarks, verified release dates, Prompt Studio, and real-world AI money ideas on AI Pulse.',
      },
      rankings: {
        title: 'Live AI Rankings & Benchmarks (Gemini vs ChatGPT vs Claude) – AI Pulse',
        description:
          'Compare top frontier AI models by Intelligence Index, Arena Elo, coding, vision, context window, speed, latency, and API pricing at aipulseweb.in.',
      },
      updates: {
        title: 'Latest AI Model Releases & Live Updates Feed – AI Pulse',
        description:
          'Real-time AI model launches, verified official release dates and timestamps, feature updates, and pricing changes across OpenAI, Google, Anthropic, Meta, and more.',
      },
      'world-now': {
        title: 'Where the World Is Now – AI Breakthroughs & Future Radar | AI Pulse',
        description:
          'See how far AI has actually come across Autonomous Agents, Video & Voice AI, Coding, Robotics, and Automation—explained simply for everyone.',
      },
      'free-tools': {
        title: 'Free & Paid AI Tools Directory – Best AI Apps | AI Pulse',
        description:
          'Discover the best free, freemium, open-source, and paid AI tools for coding, video, image generation, writing, and productivity.',
      },
      'prompt-studio': {
        title: 'AI Prompt Studio – Expert Master Prompt Generator | AI Pulse',
        description:
          'Generate structured, production-grade Master Prompts and image-to-prompt breakdowns using your own Gemini or Groq API key directly in your browser.',
      },
      'ai-iq': {
        title: 'AI IQ Quiz & Reality Check – Test Your AI Knowledge | AI Pulse',
        description:
          'Take a fresh 10-question interactive AI quiz spanning beginner to frontier breakthroughs and see how updated you really are.',
      },
      'ideas-vault': {
        title: 'Ideas Vault – Real-World AI Money & Skill Ideas (₹ INR) | AI Pulse',
        description:
          'Explore 50 beginner-friendly, real-world money-making and skill-building ideas with realistic Indian earning ranges in ₹ and simple 3-step quick starts.',
      },
      safety: {
        title: 'Safety & Threat Radar – AI Link Scanner & Scam Guard | AI Pulse',
        description:
          'Check suspicious AI websites and GitHub repos safely without opening them directly, with trusted platform detection, typosquat warnings, and URLScan.io support.',
      },
      capabilities: {
        title: 'Which AI for What – Compare Gemini, ChatGPT, Claude & More | AI Pulse',
        description:
          'Side-by-side capability guide helping you pick the best AI model for coding, reasoning, writing, research, vision, audio, and everyday tasks.',
      },
      analytics: {
        title: 'AI Model Analytics – Price, Speed & Intelligence Charts | AI Pulse',
        description:
          'Interactive charts comparing frontier AI models across reasoning intelligence, token cost, throughput speed, latency, and release trends.',
      },
      privacy: {
        title: 'Security & Privacy Policy – AI Pulse (aipulseweb.in)',
        description:
          'Learn how AI Pulse keeps your BYOK API keys and prompt history strictly in your browser while collecting only minimal account details for optional sign-in.',
      },
      schema: {
        title: 'Schema & Live Sync Pipeline – AI Pulse',
        description:
          'Owner console for inspecting AI Pulse dataset schema, CSV/JSON imports, and live synchronization status.',
      },
    };

    const meta = SEO_BY_TAB[activeTab] ?? SEO_BY_TAB.overview;
    document.title = meta.title;

    let descTag = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!descTag) {
      descTag = document.createElement('meta');
      descTag.setAttribute('name', 'description');
      document.head.appendChild(descTag);
    }
    descTag.setAttribute('content', meta.description);
  }, [activeTab]);

  // 100% client-side live auto-update state (cached in localStorage)
  const [syncState, setSyncState] = useState<LiveSyncPayload>(() => loadCachedClientSync());
  const [syncing, setSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => loadUpdateAlertsEnabled());
  const [, setProGrantTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let expiryTimer: number | null = null;
    let pollTimer: number | null = null;

    const scheduleAutoExpiry = (expiresAt: string | null) => {
      if (expiryTimer !== null) window.clearTimeout(expiryTimer);
      if (!expiresAt) return;
      const remainingMs = Date.parse(expiresAt) - Date.now();
      if (Number.isNaN(remainingMs)) return;
      if (remainingMs <= 0) {
        clearGrantedProCache();
        setProGrantTick((n) => n + 1);
        return;
      }
      if (remainingMs <= 24 * 60 * 60 * 1000) {
        expiryTimer = window.setTimeout(() => {
          if (cancelled) return;
          clearGrantedProCache();
          setProGrantTick((n) => n + 1);
        }, remainingMs + 250);
      }
    };

    const cachedExp = getCachedProGrantExpiry(currentUser?.email);
    if (cachedExp) scheduleAutoExpiry(cachedExp);

    void checkCurrentUserProGrant(currentUser?.email).then((res) => {
      if (cancelled) return;
      setProGrantTick((n) => n + 1);
      scheduleAutoExpiry(res.expiresAt);
    });

    if (currentUser?.email) {
      pollTimer = window.setInterval(() => {
        const exp = getCachedProGrantExpiry(currentUser.email);
        if (exp && Date.parse(exp) <= Date.now()) {
          clearGrantedProCache();
          setProGrantTick((n) => n + 1);
        }
      }, 30_000);
    }

    return () => {
      cancelled = true;
      if (expiryTimer !== null) window.clearTimeout(expiryTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [currentUser?.email]);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(() => loadAppPreferences());

  useEffect(() => {
    applyAppPreferencesToDom(appPrefs);
  }, [appPrefs]);

  const handleUpdateAppPrefs = useCallback((next: AppPreferences) => {
    setAppPrefs(next);
    saveAppPreferences(next);
    applyAppPreferencesToDom(next);
    if (next.themeMode !== undefined) {
      setTheme(resolveEffectiveTheme(next.themeMode));
    }
  }, []);
  const [optInAlertsOpen, setOptInAlertsOpen] = useState(false);
  const [optInLocationOpen, setOptInLocationOpen] = useState(false);
  const [optInLocationBusy, setOptInLocationBusy] = useState(false);
  const promptedAlertsForSessionRef = useRef(false);
  const promptedLocationForSessionRef = useRef(false);
  const syncStateRef = useRef<LiveSyncPayload>(syncState);
  syncStateRef.current = syncState;
  const datasetRef = useRef<DatasetState>(dataset);
  datasetRef.current = dataset;
  const alertsEnabledRef = useRef<boolean>(alertsEnabled);
  alertsEnabledRef.current = alertsEnabled;
  const skipNextDatasetPersistRef = useRef(false);
  const skipNextThemePersistRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setSyncToast(msg);
    setTimeout(() => setSyncToast(null), 5200);
  }, []);

  const handleToggleUpdateAlerts = useCallback(async () => {
    if (alertsEnabledRef.current) {
      setAlertsEnabled(false);
      saveUpdateAlertsEnabled(false);
      showToast('Update alerts turned off.');
      return;
    }
    const perm = await requestUpdateNotificationPermission();
    setAlertsEnabled(true);
    saveUpdateAlertsEnabled(true);
    if (perm === 'granted') {
      showToast('Update alerts enabled! You will get browser & in-app alerts for new AI drops.');
    } else if (perm === 'denied') {
      showToast('In-app update alerts enabled (browser notifications blocked in site settings).');
    } else {
      showToast('In-app update alerts enabled for new AI models & releases.');
    }
  }, [showToast]);

  const handleAllowOptInAlerts = useCallback(async () => {
    setOptInAlertsOpen(false);
    const perm = await requestUpdateNotificationPermission();
    setAlertsEnabled(true);
    saveUpdateAlertsEnabled(true);
    if (perm === 'granted') {
      showToast('Update alerts enabled! You will get instant notifications for new AI launches.');
    } else {
      showToast('In-app update alerts enabled for new AI launches.');
    }
  }, [showToast]);

  const handleDismissOptInAlerts = useCallback(() => {
    setOptInAlertsOpen(false);
    markUpdateOptInDismissed();
    markLocationPromptDismissed();
  }, []);

  const handleAllowOptInLocation = useCallback(async () => {
    if (!currentUser) return;
    setOptInLocationBusy(true);
    const res = await requestAndSaveGpsLocation({
      id: currentUser.id,
      email: currentUser.email,
      fullName: currentUser.fullName,
    });
    setOptInLocationBusy(false);
    setOptInLocationOpen(false);
    if (res.ok && res.location) {
      showToast(`Location updated (GPS): ${res.location}`);
    } else {
      showToast(res.error || 'Location skipped — using approximate IP region.');
    }
  }, [currentUser, showToast]);

  const handleDismissOptInLocation = useCallback(() => {
    setOptInLocationOpen(false);
    markLocationPromptDismissed();
  }, []);

  // Clean up stale OAuth error params from the URL bar (?error=... / error_code=bad_oauth_state)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('error');
    const oauthCode = params.get('error_code');
    if (oauthErr || oauthCode) {
      const desc = params.get('error_description');
      if (oauthCode === 'bad_oauth_state') {
        showToast('Sign-in link expired — please try signing in again.');
      } else if (desc) {
        showToast(desc.replace(/\+/g, ' ').slice(0, 120));
      }
      params.delete('error');
      params.delete('error_code');
      params.delete('error_description');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash
      );
    }
  }, [showToast]);

  // Listen for Service Worker notification click -> open Updates tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'updates') {
      setActiveTab('updates');
      setShowEntryScreen(false);
    }
    if (!('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'AI_PULSE_OPEN_UPDATES') {
        setActiveTab('updates');
        setShowEntryScreen(false);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  // Apply live payload cleanly while preserving curated scores + user manual imports
  const applyLivePayload = useCallback(
    (payload: LiveSyncPayload, announce = false) => {
      setSyncState(payload);
      let newModelsCount = 0;
      let latestModelDateLabel = '—';
      let newestUpdateEntry: { id: string; provider: string; label: string; date: string } | null = null;

      if (payload.lastSyncAt || (payload.updates && payload.updates.length > 0) || (payload.newModels && payload.newModels.length > 0)) {
        const prevDataset = datasetRef.current;
        const prevIds = new Set(prevDataset.models.map((m) => m.id));
        const prevNames = new Set(prevDataset.models.map((m) => m.name.trim().toLowerCase()));

        const userImportedModels = prevDataset.models.filter((m) =>
          prevDataset.importedModelIds.includes(m.id)
        );
        const userImportedUpdates = prevDataset.updates.filter((u) =>
          prevDataset.importedUpdateIds.includes(u.id)
        );

        const mergedModels = mergeLiveModels(getSeedModels(), userImportedModels, payload);
        const mergedUpdates = mergeLiveUpdates(getSeedUpdates(), userImportedUpdates, payload);

        const newlyDetected = mergedModels.filter(
          (m) => !prevIds.has(m.id) && !prevNames.has(m.name.trim().toLowerCase())
        );
        newModelsCount = newlyDetected.length;

        const todayUtc = getTodayUtcIso();
        const latestModel = mergedModels
          .filter((m) => isValidVerifiedReleaseDate(m.releaseDate, todayUtc))
          .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))[0];
        if (latestModel) {
          latestModelDateLabel = formatDateShort(latestModel.releaseDate);
        }

        const topUpdate = mergedUpdates[0];
        if (topUpdate) {
          newestUpdateEntry = {
            id: topUpdate.id,
            provider: topUpdate.provider,
            label: topUpdate.affectedModels[0] ?? topUpdate.title,
            date: topUpdate.date,
          };
        }

        setDataset((prev) => ({
          ...prev,
          models: mergedModels,
          updates: mergedUpdates,
          lastUpdatedAt: payload.lastSyncAt ?? prev.lastUpdatedAt,
        }));
      }

      // Check last_seen_update_id for ChatGPT / Gemini-style update alerts
      if (newestUpdateEntry) {
        const lastSeenId = loadLastSeenUpdateId();
        if (!lastSeenId) {
          // Seed silently on first load so we don't spam the user
          saveLastSeenUpdateId(newestUpdateEntry.id);
        } else if (newestUpdateEntry.id !== lastSeenId) {
          saveLastSeenUpdateId(newestUpdateEntry.id);
          const dateShort = formatDateShort(newestUpdateEntry.date).replace(/,\s*\d{4}$/, '');
          const alertBody = `${newestUpdateEntry.provider} · ${newestUpdateEntry.label} (${dateShort})`;
          showToast(`New AI Update: ${alertBody}`);
          if (alertsEnabledRef.current) {
            void showNativeUpdateNotification('New AI Update · AI Pulse', alertBody, newestUpdateEntry.id);
          }
          return;
        }
      }

      if (newModelsCount > 0 || announce) {
        if (payload.serverMode === 'offline') {
          showToast(payload.lastError ?? 'Offline — showing cached data.');
        } else if (payload.summary && payload.summary.sourcesOk === 0) {
          showToast(payload.lastError ?? 'Could not reach live feeds — showing cached data.');
        } else {
          showToast(
            `Synced · ${newModelsCount} new model${newModelsCount === 1 ? '' : 's'} found · Latest: ${latestModelDateLabel}`
          );
        }
      }
    },
    [showToast]
  );

  const performClientSync = useCallback(
    async (announce = false, configOverride?: { enabled: boolean; intervalMinutes: number }) => {
      setSyncing(true);
      try {
        const result = await runClientLiveSync(
          getSeedModels(),
          syncStateRef.current,
          configOverride
        );
        applyLivePayload(result, announce);
      } finally {
        setSyncing(false);
      }
    },
    [applyLivePayload]
  );

  // Apply theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    if (skipNextThemePersistRef.current) {
      skipNextThemePersistRef.current = false;
      return;
    }
    saveTheme(theme);
  }, [theme]);

  // Listen for native browser PWA install prompt & installed state
  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (standalone) setIsInstalled(true);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      showToast('AI Pulse installed on this device!');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showToast]);

  const handleTriggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallOpen(false);
    }
  };

  // Persist manual imports/bookmarks/theme only — keep live data fresh from server on next load
  useEffect(() => {
    if (skipNextDatasetPersistRef.current) {
      skipNextDatasetPersistRef.current = false;
      return;
    }
    saveDataset({
      ...dataset,
      models: dataset.models.filter((m) => !m.liveSynced || dataset.importedModelIds.includes(m.id)),
      updates: dataset.updates.filter((u) => !u.liveSynced || dataset.importedUpdateIds.includes(u.id)),
    });
  }, [dataset]);

  // Hydrate cached live snapshot on load + smart auto-sync when online & stale
  useEffect(() => {
    const cached = loadCachedClientSync();
    const config = loadClientSyncConfig();
    if (cached.lastSyncAt || (cached.newModels?.length ?? 0) > 0 || (cached.updates?.length ?? 0) > 0) {
      applyLivePayload(cached, false);
    }
    if (shouldAutoSyncOnLoad(cached, config)) {
      void performClientSync(false, config);
    }
  }, [applyLivePayload, performClientSync]);

  // Scheduled client-side background refresh (sensible 10–15+ min minimum; no aggressive polling)
  useEffect(() => {
    if (!syncState.enabled) return;
    const intervalMs = Math.max(10, syncState.intervalMinutes) * 60_000;
    const timer = window.setInterval(() => {
      if (navigator.onLine !== false) {
        void performClientSync(false);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [syncState.enabled, syncState.intervalMinutes, performClientSync]);

  // Automatically sync immediately when internet reconnects; reflect offline cleanly when disconnected
  useEffect(() => {
    const handleOnline = () => {
      showToast('Back online — syncing latest AI updates…');
      void performClientSync(true);
    };
    const handleOffline = () => {
      setSyncState((prev) => {
        const lastTime = prev.lastSyncAt
          ? new Date(prev.lastSyncAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          : null;
        return {
          ...prev,
          serverMode: 'offline',
          nextSyncAt: null,
          lastError: lastTime
            ? `Offline — showing cached data from ${lastTime}`
            : 'Offline — showing built-in catalog until internet reconnects',
        };
      });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [performClientSync, showToast]);

  // Optional Supabase hydration when env vars are set
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    (async () => {
      try {
        const [remoteModels, remoteUpdates] = await Promise.all([
          fetchModelsFromSupabase(),
          fetchUpdatesFromSupabase(),
        ]);
        if (cancelled) return;
        if (remoteModels?.length || remoteUpdates?.length) {
          setDataset((prev) => ({
            ...prev,
            models: remoteModels?.length ? remoteModels : prev.models,
            updates: remoteUpdates?.length ? remoteUpdates : prev.updates,
            storageMode: 'supabase',
            lastUpdatedAt: new Date().toISOString(),
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setSupabaseError((err as Error).message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSyncNow = async () => {
    await performClientSync(true);
  };

  const handleUpdateSyncConfig = (enabled: boolean, intervalMinutes: number) => {
    const saved = saveClientSyncConfig({ enabled, intervalMinutes });
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    setSyncState((prev) => ({
      ...prev,
      enabled: saved.enabled,
      intervalMinutes: saved.intervalMinutes,
      serverMode: online ? 'client-live' : 'offline',
      nextSyncAt:
        saved.enabled && online
          ? new Date(Date.now() + saved.intervalMinutes * 60_000).toISOString()
          : null,
    }));
    showToast(
      saved.enabled
        ? `Auto-update enabled (every ${saved.intervalMinutes} min)`
        : 'Auto-update paused'
    );
  };

  const inspectedModel = useMemo(
    () => dataset.models.find((m) => m.id === inspectedModelId) ?? null,
    [dataset.models, inspectedModelId]
  );

  const comparedModels = useMemo(
    () =>
      compareIds
        .map((id) => dataset.models.find((m) => m.id === id))
        .filter((m): m is AIModel => Boolean(m)),
    [compareIds, dataset.models]
  );

  const bookmarkedSet = useMemo(
    () => new Set(dataset.bookmarkedUpdateIds),
    [dataset.bookmarkedUpdateIds]
  );
  const importedModelSet = useMemo(
    () => new Set(dataset.importedModelIds),
    [dataset.importedModelIds]
  );
  const importedUpdateSet = useMemo(
    () => new Set(dataset.importedUpdateIds),
    [dataset.importedUpdateIds]
  );
  const customFreeToolSet = useMemo(
    () => new Set(dataset.customFreeToolIds),
    [dataset.customFreeToolIds]
  );

  const handleToggleCompare = (modelId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.filter((id) => id !== modelId);
      if (prev.length >= 4) return prev;
      return [...prev, modelId];
    });
  };

  const handleToggleBookmark = (updateId: string) => {
    setDataset((prev) => {
      const exists = prev.bookmarkedUpdateIds.includes(updateId);
      return {
        ...prev,
        bookmarkedUpdateIds: exists
          ? prev.bookmarkedUpdateIds.filter((id) => id !== updateId)
          : [...prev.bookmarkedUpdateIds, updateId],
      };
    });
  };

  const handleImportModels = (incoming: AIModel[]) => {
    setDataset((prev) => ({
      ...prev,
      models: mergeById(prev.models, incoming),
      importedModelIds: Array.from(
        new Set([...prev.importedModelIds, ...incoming.map((m) => m.id)])
      ),
      lastUpdatedAt: new Date().toISOString(),
    }));
  };

  const handleImportUpdates = (incoming: ChangelogUpdate[]) => {
    setDataset((prev) => ({
      ...prev,
      updates: mergeById(prev.updates, incoming),
      importedUpdateIds: Array.from(
        new Set([...prev.importedUpdateIds, ...incoming.map((u) => u.id)])
      ),
      lastUpdatedAt: new Date().toISOString(),
    }));
  };

  const handleAddFreeTool = (tool: FreeTool) => {
    setDataset((prev) => ({
      ...prev,
      freeTools: [tool, ...prev.freeTools],
      customFreeToolIds: Array.from(new Set([tool.id, ...prev.customFreeToolIds])),
      lastUpdatedAt: new Date().toISOString(),
    }));
    showToast(`Added "${tool.name}" to Free & Paid AI.`);
  };

  const handleDeleteFreeTool = (toolId: string) => {
    setDataset((prev) => ({
      ...prev,
      freeTools: prev.freeTools.filter((t) => t.id !== toolId),
      customFreeToolIds: prev.customFreeToolIds.filter((id) => id !== toolId),
      lastUpdatedAt: new Date().toISOString(),
    }));
  };

  const handleResetDefaults = () => {
    clearPersistedDataset();
    clearDiscoveredModels();
    setCompareIds([]);
    setInspectedModelId(null);
    const baseState: DatasetState = {
      models: getSeedModels(),
      updates: getSeedUpdates(),
      freeTools: getSeedFreeTools(),
      bookmarkedUpdateIds: [],
      importedModelIds: [],
      importedUpdateIds: [],
      customFreeToolIds: [],
      lastUpdatedAt: new Date().toISOString(),
      storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
    };
    setSyncState((prev) => ({
      ...prev,
      newModels: [],
      summary: prev.summary
        ? { ...prev.summary, discoveredNewModels: 0, newlyAddedModels: 0, newlyAddedNames: [] }
        : null,
    }));
    setDataset(baseState);
  };

  const handleClearAllLocalData = (): number => {
    const removedCount = clearAllAiPulseLocalData();
    skipNextDatasetPersistRef.current = true;
    if (theme !== 'dark') {
      skipNextThemePersistRef.current = true;
    }
    setCompareIds([]);
    setInspectedModelId(null);
    setCurrentUser(null);
    setOnboardingOpen(false);
    setAccountOpen(false);
    setAdminOpen(false);
    setRegionOverride('auto');
    setPaymentRequests([]);
    setTheme('dark');
    setSyncState({
      serverMode:
        typeof navigator === 'undefined' || navigator.onLine !== false ? 'client-live' : 'offline',
      enabled: true,
      intervalMinutes: 15,
      syncing: false,
      lastError: null,
      lastSyncAt: null,
      nextSyncAt: null,
      summary: null,
      sourceStatuses: [],
      pricePatches: [],
      newModels: [],
      updates: [],
    });
    setDataset({
      models: getSeedModels(),
      updates: getSeedUpdates(),
      freeTools: getSeedFreeTools(),
      bookmarkedUpdateIds: [],
      importedModelIds: [],
      importedUpdateIds: [],
      customFreeToolIds: [],
      lastUpdatedAt: new Date().toISOString(),
      storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
    });
    showToast(
      removedCount > 0
        ? `Cleared ${removedCount} local storage item${removedCount === 1 ? '' : 's'}.`
        : 'All local storage data is already cleared.'
    );
    return removedCount;
  };

  const openAdmin = (section: 'import' | 'export' | 'pipeline' = 'import') => {
    if (!canAccessAdminControls(currentUser)) {
      showToast('Admin / Import controls are restricted to Owner accounts.');
      return;
    }
    setAdminSection(section);
    setAdminOpen(true);
  };

  // Record restored session device on mount (silent best-effort upsert)
  useEffect(() => {
    if (!currentUser) return;
    void recordUserSignInDevice({
      id: currentUser.id,
      email: currentUser.email,
      fullName: currentUser.fullName,
    });
  }, [currentUser?.id]);

  const handleSignedIn = (result: SignInResult) => {
    setCurrentUser(result.user);
    void recordUserSignInDevice({
      id: result.user.id,
      email: result.user.email,
      fullName: result.user.fullName,
    });
    setSignInOpen(false);
    setShowEntryScreen(false);
    try {
      sessionStorage.setItem('ai_pulse_entry_dismissed_v1', '1');
    } catch {
      // Ignore
    }
    setSplashState({ visible: true, mode: 'auth' });
    if (result.isFirstSignIn) {
      setOnboardingOpen(true);
    } else {
      const displayName = isOwnerAccount(result.user)
        ? 'MR.KARAN'
        : result.user.fullName || result.user.username || result.user.email.split('@')[0];
      showToast(`Welcome back, ${displayName}!`);
    }
  };

  const handleCompleteOnboarding = (patch: {
    fullName: string;
    useCase: UserUseCase | '';
    focusAreas: AiFocusArea[];
    onboardingCompleted: boolean;
  }) => {
    if (!currentUser) return;
    const updated = updateUserProfile(currentUser.email, patch);
    if (updated) setCurrentUser(updated);
    setOnboardingOpen(false);
    showToast(`Profile saved — welcome to AI Pulse, ${patch.fullName}!`);
  };

  const handleSkipOnboarding = () => {
    if (currentUser) {
      const updated = updateUserProfile(currentUser.email, { onboardingCompleted: true });
      if (updated) setCurrentUser(updated);
    }
    setOnboardingOpen(false);
  };

  const handleSaveProfile = (patch: {
    fullName: string;
    useCase: UserUseCase | '';
    focusAreas: AiFocusArea[];
  }) => {
    if (!currentUser) return;
    const updated = updateUserProfile(currentUser.email, patch);
    if (updated) setCurrentUser(updated);
    showToast('Account profile updated.');
  };

  const handleChangeOwnerPreviewPlan = (plan: UserPlan) => {
    if (!currentUser) return;
    const updated = setOwnerPreviewPlan(currentUser.email, plan);
    if (updated) {
      setCurrentUser(updated);
      showToast(`Previewing ${plan.toUpperCase()} view mode.`);
    }
  };

  const handleChangeRegionOverride = (mode: RegionOverride) => {
    saveRegionOverride(mode);
    setRegionOverride(mode);
    showToast(
      mode === 'auto'
        ? 'Region set to Auto-Detect.'
        : mode === 'india'
        ? 'Region preview: India (₹49 Pro gating active).'
        : 'Region preview: Global (Free access active).'
    );
  };

  const handleApproveRequest = (requestId: string) => {
    const { requests, approvedEmail, approvedPlan, daysGranted } = approvePaymentRequest(requestId);
    setPaymentRequests(requests);
    if (approvedEmail && currentUser?.email.toLowerCase() === approvedEmail.toLowerCase()) {
      setCurrentUser(loadCurrentUser());
    }
    showToast(
      approvedEmail
        ? `Approved +${daysGranted} Days ${approvedPlan.toUpperCase()} for ${approvedEmail}!`
        : 'Payment request approved.'
    );
  };

  const handleRejectRequest = (requestId: string) => {
    const next = rejectPaymentRequest(requestId);
    setPaymentRequests(next);
    showToast('Payment request rejected.');
  };

  const handleSignOut = () => {
    saveSupabaseAccessToken(null);
    signOutCurrentUser();
    setCurrentUser(null);
    setOnboardingOpen(false);
    setAccountOpen(false);
    setActiveTab('overview');
    setShowEntryScreen(true);
    showToast('Signed out.');
  };

  const importedTotal =
    dataset.importedModelIds.length +
    dataset.importedUpdateIds.length +
    dataset.customFreeToolIds.length;

  const [missingPath, setMissingPath] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname;
    if (p === '/' || p === '/index.html' || p === '') return null;
    return p;
  });

  // Never mount the Home dashboard behind the loader for unauthenticated or Landing visitors
  const showingLanding = showEntryScreen || !currentUser;

  // First-time login Theme Picker popup (Porcelain Light vs Obsidian Dark)
  useEffect(() => {
    if (!currentUser || showingLanding || signInOpen || onboardingOpen) return;
    try {
      if (localStorage.getItem('theme_chosen') === 'true') return;
    } catch {
      return;
    }
    setThemePickerOpen(true);
  }, [currentUser, showingLanding, signInOpen, onboardingOpen]);

  const handleSelectInitialTheme = useCallback((picked: 'light' | 'dark') => {
    setTheme(picked);
    try {
      localStorage.setItem('theme_chosen', 'true');
    } catch {
      // Ignore storage limits
    }
    setThemePickerOpen(false);
  }, []);

  // Automatically show lightweight notification opt-in popup after login / sign-up (after theme picker)
  useEffect(() => {
    if (!currentUser || showingLanding || signInOpen || onboardingOpen || themePickerOpen) return;
    if (promptedAlertsForSessionRef.current) return;
    if (shouldShowUpdateOptInModal()) {
      promptedAlertsForSessionRef.current = true;
      const t = window.setTimeout(() => setOptInAlertsOpen(true), 800);
      return () => window.clearTimeout(t);
    }
  }, [currentUser, showingLanding, signInOpen, onboardingOpen, themePickerOpen]);

  // Decoupled Location Opt-In: show even if Notifications were already allowed or dismissed!
  useEffect(() => {
    if (
      !currentUser ||
      showingLanding ||
      signInOpen ||
      onboardingOpen ||
      themePickerOpen ||
      optInAlertsOpen
    ) {
      return;
    }
    if (promptedLocationForSessionRef.current) return;
    if (isLocationPromptDismissed()) return;
    if (hasLocalGpsLocationForCurrentDevice(currentUser.email)) return;
    promptedLocationForSessionRef.current = true;
    const t = window.setTimeout(() => setOptInLocationOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, [currentUser, showingLanding, signInOpen, onboardingOpen, themePickerOpen, optInAlertsOpen]);

  if (missingPath) {
    return (
      <NotFoundView
        missingPath={missingPath}
        onBackHome={() => {
          window.history.replaceState(null, '', '/');
          setMissingPath(null);
        }}
      />
    );
  }

  return (
    <div
      className={
        showingLanding
          ? 'flex min-h-screen flex-col bg-[#050507]'
          : 'flex min-h-screen flex-col bg-transparent text-primary'
      }
    >
      {/* While the 3D WebGL intro plays, do not mount heavy blurred dashboard/charts behind it */}
      {splashState.visible ? (
        <CinematicSplashLoader
          visible
          durationMs={splashState.mode === 'auth' ? 3200 : 4600}
          onComplete={() => setSplashState((prev) => ({ ...prev, visible: false }))}
        />
      ) : showingLanding ? (
        <EntryLandingScreen
          modelCount={dataset.models.length}
          updateCount={dataset.updates.length}
          onEnter={dismissEntryScreen}
          onSignIn={() => setSignInOpen(true)}
          onExplorePricing={() => openUpgradeModal('ultra')}
        />
      ) : (
        <>
          {/* Kling AI-inspired Top Announcement Banner (hidden for Pro/Owner & silently hidden outside India) */}
          <AnnouncementBanner
            visible={!userHasPro && isIndiaRegion && !bannerDismissed}
            onUpgrade={() => setUpgradeOpen(true)}
            onDismiss={dismissBanner}
          />

          <div className="flex min-h-0 flex-1">
        {/* Slim Left Vertical Sidebar Navigation */}
        <SidebarNav
          activeTab={activeTab}
          onTabChange={handleTabChange}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          currentUser={currentUser}
          isIndiaRegion={isIndiaRegion}
          canAccessProTabs={userHasPro}
          canAccessAdmin={canUseAdmin}
          importedCount={importedTotal}
          onOpenSignIn={() => setSignInOpen(true)}
          onOpenAccount={() => setAccountOpen(true)}
          onOpenUpgrade={() => setUpgradeOpen(true)}
          onOpenAdmin={() => openAdmin('import')}
          onOpenTerms={() => setTermsOpen(true)}
          onOpenApiSettings={() => {
            setByokConfig(loadByokConfig());
            setApiSettingsOpen(true);
          }}
          onReplayEntry={replayEntryScreen}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenInstall={() => setInstallOpen(true)}
          onSyncNow={() => void handleSyncNow()}
        />

        {/* Right Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            activeTab={activeTab}
            onOpenMobileMenu={() => setMobileNavOpen(true)}
            globalQuery={globalQuery}
            onGlobalQueryChange={setGlobalQuery}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onOpenInstall={() => setInstallOpen(true)}
            currentUser={currentUser}
            isIndiaRegion={isIndiaRegion}
            onOpenSignIn={() => setSignInOpen(true)}
            onOpenAccount={() => setAccountOpen(true)}
            onOpenAppSettings={() => setAppSettingsOpen(true)}
            onReplayIntro={replayEntryScreen}
            onSignOut={handleSignOut}
            onOpenUpgrade={() => setUpgradeOpen(true)}
            modelCount={dataset.models.length}
            updateCount={dataset.updates.length}
            syncState={syncState}
            syncing={syncing}
            onSyncNow={handleSyncNow}
            onUpdateSyncConfig={handleUpdateSyncConfig}
          />

          <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 pb-24 pt-6 sm:px-6 md:pb-8 lg:px-8">
            {supabaseError && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 backdrop-blur-md dark:text-amber-300">
                Network Error: Unable to connect. Showing cached offline data.
              </div>
            )}

            {/* OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="animate-fade-up space-y-6">
                <HeroOverviewHeader
                  globalQuery={globalQuery}
                  onGlobalQueryChange={setGlobalQuery}
                  modelCount={dataset.models.length}
                  updateCount={dataset.updates.length}
                  models={dataset.models}
                  updates={dataset.updates}
                  onSelectModel={(m) => {
                    setInspectedTool(null);
                    setInspectedModelId(m.id);
                  }}
                  onNavigate={handleTabChange}
                  canAccessProTabs={userHasPro}
                />

                <KpiStrip
              models={dataset.models}
              updates={dataset.updates}
              lastSyncedAt={dataset.lastUpdatedAt}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
              onJumpToUpdates={() => setActiveTab('updates')}
              onJumpToRankings={() => setActiveTab('rankings')}
            />

            <AnalyticsPanel
              models={dataset.models}
              updates={dataset.updates}
              theme={theme}
              globalQuery={globalQuery}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
              compact
            />

            <RankingsTable
              models={dataset.models}
              globalQuery={globalQuery}
              compareIds={compareIds}
              onToggleCompare={handleToggleCompare}
              onOpenCompareModal={() => setCompareOpen(true)}
              onClearCompare={() => setCompareIds([])}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
              importedModelIds={importedModelSet}
            />

            <UpdatesFeed
              updates={dataset.updates}
              globalQuery={globalQuery}
              bookmarkedIds={bookmarkedSet}
              onToggleBookmark={handleToggleBookmark}
              importedUpdateIds={importedUpdateSet}
              alertsEnabled={alertsEnabled}
              onToggleAlerts={() => void handleToggleUpdateAlerts()}
              limit={8}
              onViewAll={() => setActiveTab('updates')}
            />

            <CapabilityMatrix
              models={dataset.models}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
            />
          </div>
        )}

        {/* RANKINGS */}
        {activeTab === 'rankings' && (
          <div className="animate-fade-up space-y-6">
            <KpiStrip
              models={dataset.models}
              updates={dataset.updates}
              lastSyncedAt={dataset.lastUpdatedAt}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
              onJumpToUpdates={() => setActiveTab('updates')}
              onJumpToRankings={() => setActiveTab('rankings')}
            />
            <RankingsTable
              models={dataset.models}
              globalQuery={globalQuery}
              compareIds={compareIds}
              onToggleCompare={handleToggleCompare}
              onOpenCompareModal={() => setCompareOpen(true)}
              onClearCompare={() => setCompareIds([])}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
              importedModelIds={importedModelSet}
            />
          </div>
        )}

        {/* UPDATES */}
        {activeTab === 'updates' && (
          <div className="animate-fade-up space-y-6">
            <UpdatesFeed
              updates={dataset.updates}
              globalQuery={globalQuery}
              bookmarkedIds={bookmarkedSet}
              onToggleBookmark={handleToggleBookmark}
              importedUpdateIds={importedUpdateSet}
              alertsEnabled={alertsEnabled}
              onToggleAlerts={() => void handleToggleUpdateAlerts()}
            />
          </div>
        )}

        {/* WHERE THE WORLD IS NOW */}
        {activeTab === 'world-now' && (
          <div className="animate-fade-up space-y-6">
            <WorldNowRadar updates={dataset.updates} globalQuery={globalQuery} />
          </div>
        )}

        {/* FREE & PAID AI (Gated behind Pro) */}
        {activeTab === 'free-tools' && (
          <div className="animate-fade-up space-y-6">
            {userHasPro ? (
              <FreeAITools
                tools={dataset.freeTools}
                globalQuery={globalQuery}
                customToolIds={customFreeToolSet}
                onAddTool={handleAddFreeTool}
                onDeleteTool={handleDeleteFreeTool}
                onInspectTool={(t) => {
                  setInspectedModelId(null);
                  setInspectedTool(t);
                }}
              />
            ) : (
              <ProGateOverlay
                title="Free & Paid AI Directory"
                description="Unlock full searchable access to 120+ audited free, freemium, open-source, and paid AI tools with strict Free vs. Paid filters and deep capability manuals."
                highlights={[
                  'Strict Free vs. Paid filtering (no trial-only clutter)',
                  'Topic search across coding, video clipping, voice & more',
                  'Unique Deep Manual & Frontier Tier badges on every tool',
                ]}
                onUnlock={() => setUpgradeOpen(true)}
              >
                <FreeAITools
                  tools={dataset.freeTools.slice(0, 9)}
                  globalQuery=""
                  customToolIds={customFreeToolSet}
                  onAddTool={() => {}}
                  onDeleteTool={() => {}}
                />
              </ProGateOverlay>
            )}
          </div>
        )}

        {/* AI PROMPT STUDIO */}
        {activeTab === 'prompt-studio' && (
          <div className="animate-fade-up space-y-6">
            <PromptStudio />
          </div>
        )}

        {/* AI IQ & REALITY CHECK QUIZ */}
        {activeTab === 'ai-iq' && (
          <div className="animate-fade-up space-y-6">
            <AiIqQuiz />
          </div>
        )}

        {/* IDEAS VAULT */}
        {activeTab === 'ideas-vault' && (
          <div className="animate-fade-up space-y-6">
            <IdeasVault globalQuery={globalQuery} />
          </div>
        )}

        {/* SAFETY & THREAT RADAR (Gated behind Pro) */}
        {activeTab === 'safety' && (
          <div className="animate-fade-up space-y-6">
            {userHasPro ? (
              <SafetyThreatRadar
                globalQuery={globalQuery}
                onJumpToPrivacy={() => setActiveTab('privacy')}
                onSpokenAlert={
                  userHasUltra && voicePrefs.spokenSafetyAlerts
                    ? (msg) =>
                        speakText(msg, {
                          language: voicePrefs.language,
                          gender: voicePrefs.gender,
                        })
                    : undefined
                }
              />
            ) : (
              <ProGateOverlay
                title="Safety & Threat Radar"
                description="Unlock the full fake-AI & website threat scanner, GitHub repo safety checker, trusted platform allowlist, and BYOK Threat Intelligence API integrations."
                highlights={[
                  'Universal URL, typosquat & GitHub repo safety scanner',
                  'Trusted Major Platforms allowlist & Warning Directory',
                  'Google Safe Browsing, VirusTotal & URLScan.io sandbox hooks',
                ]}
                onUnlock={() => setUpgradeOpen(true)}
              >
                <SafetyThreatRadar
                  globalQuery=""
                  onJumpToPrivacy={() => setActiveTab('privacy')}
                />
              </ProGateOverlay>
            )}
          </div>
        )}

        {/* SECURITY & PRIVACY */}
        {activeTab === 'privacy' && (
          <div className="animate-fade-up space-y-6">
            <SecurityPrivacyView
              onClearAllLocalData={handleClearAllLocalData}
              onJumpToSafetyRadar={() => setActiveTab('safety')}
            />
          </div>
        )}

        {/* CAPABILITIES */}
        {activeTab === 'capabilities' && (
          <div className="animate-fade-up space-y-6">
            <CapabilityMatrix
              models={dataset.models}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
            />
          </div>
        )}

        {/* ANALYTICS */}
        {activeTab === 'analytics' && (
          <div className="animate-fade-up space-y-6">
            <AnalyticsPanel
              models={dataset.models}
              updates={dataset.updates}
              theme={theme}
              globalQuery={globalQuery}
              onInspectModel={(m) => {
                setInspectedTool(null);
                setInspectedModelId(m.id);
              }}
            />
          </div>
        )}

        {/* SCHEMA & PIPELINE (Strictly Owner-Only) */}
        {activeTab === 'schema' && isOwner && (
          <div className="animate-fade-up space-y-6">
            <SchemaPipelineView
              sampleModel={dataset.models[0]}
              sampleUpdate={dataset.updates[0]}
              onOpenPipelineDrawer={() => openAdmin('pipeline')}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-subtle bg-[color:var(--bg-surface)]/50 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-muted sm:px-6 lg:px-8">
          <div className="space-y-0.5">
            <p className="font-medium text-secondary">
              AI Pulse · Frontier Model &amp; Release Intelligence Observatory
            </p>
            <p className="text-[11px]">
              Auto-syncs live pricing &amp; models from OpenRouter API plus 8 official RSS/Atom feeds. Rows marked amber include estimated latency or sub-scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            {isOwner && canUseAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => openAdmin('import')}
                  className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                >
                  Import CSV/JSON
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange('schema')}
                  className="font-medium text-amber-600 hover:underline dark:text-amber-400"
                >
                  Schema &amp; Pipeline
                </button>
              </>
            )}
            {!userHasPro && isIndiaRegion && (
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="font-medium text-violet-600 hover:underline dark:text-violet-400"
              >
                Upgrade
              </button>
            )}
            <button
              type="button"
              onClick={() => handleTabChange('world-now')}
              className="font-medium text-violet-600 hover:underline dark:text-violet-400"
            >
              World Now
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('ai-iq')}
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              AI IQ Quiz
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('ideas-vault')}
              className="font-medium text-amber-600 hover:underline dark:text-amber-400"
            >
              Ideas Vault
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('safety')}
              className="font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              Safety Radar
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('privacy')}
              className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="font-medium text-secondary hover:text-primary"
            >
              Terms
            </button>
            <a
              href="mailto:contact@aipulseweb.com"
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Contact
            </a>
          </div>
        </div>
      </footer>
        </div>
      </div>
        </>
      )}

      {/* Live Sync Toast */}
      {syncToast && (
        <div className="animate-fade-up fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-[color:var(--bg-surface)] px-4 py-3 text-xs font-medium text-primary shadow-2xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>{syncToast}</span>
        </div>
      )}

      {/* Drawers & Modals */}
      <ModelDetailDrawer
        model={inspectedModel}
        tool={inspectedTool}
        onClose={() => {
          setInspectedModelId(null);
          setInspectedTool(null);
        }}
        isCompared={inspectedModel ? compareIds.includes(inspectedModel.id) : false}
        onToggleCompare={handleToggleCompare}
        compareDisabled={compareIds.length >= 4}
      />

      <CompareModal
        models={comparedModels}
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        onRemoveModel={(id) => {
          setCompareIds((prev) => {
            const next = prev.filter((item) => item !== id);
            if (next.length === 0) setCompareOpen(false);
            return next;
          });
        }}
      />

      <AdminImportDrawer
        open={adminOpen}
        initialSection={adminSection}
        onClose={() => setAdminOpen(false)}
        models={dataset.models}
        updates={dataset.updates}
        freeTools={dataset.freeTools}
        onImportModels={handleImportModels}
        onImportUpdates={handleImportUpdates}
        onResetDefaults={handleResetDefaults}
        importedCount={importedTotal}
        syncState={syncState}
        syncing={syncing}
        onSyncNow={handleSyncNow}
      />

      <InstallAppModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        installPrompt={installPrompt}
        onTriggerInstall={handleTriggerInstall}
        isInstalled={isInstalled}
        isLiveServer={syncState.serverMode === 'client-live'}
      />

      <AuthSignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSignedIn={handleSignedIn}
        onOpenPrivacy={() => handleTabChange('privacy')}
        onOpenTerms={() => setTermsOpen(true)}
      />

      <TermsOfServiceModal open={termsOpen} onClose={() => setTermsOpen(false)} />

      <ApiSettingsModal
        open={apiSettingsOpen}
        onClose={() => setApiSettingsOpen(false)}
        config={byokConfig}
        onConfigSaved={(next) => {
          setByokConfig(next);
          showToast('API settings updated.');
        }}
      />

      <ProfileOnboardingModal
        open={onboardingOpen}
        user={currentUser}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />

      <AccountSettingsModal
        open={accountOpen}
        user={currentUser}
        onClose={() => setAccountOpen(false)}
        onSaveProfile={handleSaveProfile}
        onChangeOwnerPreviewPlan={handleChangeOwnerPreviewPlan}
        regionOverride={regionOverride}
        onChangeRegionOverride={handleChangeRegionOverride}
        paymentRequests={paymentRequests}
        onApproveRequest={handleApproveRequest}
        onRejectRequest={handleRejectRequest}
        onOpenUpgrade={(tier) => openUpgradeModal(tier ?? 'ultra')}
        onOpenApiSettings={() => {
          setByokConfig(loadByokConfig());
          setApiSettingsOpen(true);
        }}
        onOpenAdmin={() => openAdmin('import')}
        onSignOut={handleSignOut}
        voicePrefs={voicePrefs}
        onChangeVoicePrefs={handleUpdateVoicePrefs}
        alertsEnabled={alertsEnabled}
        onToggleAlerts={() => void handleToggleUpdateAlerts()}
        onUpdateGpsLocation={() => void handleAllowOptInLocation()}
        gpsBusy={optInLocationBusy}
        screenSharing={screenSharing}
        screenStatus={screenStatus}
        onStartScreenShare={() => void startScreenShareGuard()}
        onStopScreenShare={stopScreenShareGuard}
      />

      <UpgradeProModal
        open={upgradeOpen}
        user={currentUser}
        initialTier={upgradeInitialTier}
        onClose={() => setUpgradeOpen(false)}
        onRequestSignIn={() => setSignInOpen(true)}
        onPaymentSubmitted={(records) => {
          setPaymentRequests(records);
          showToast('Payment submitted! Approval within 24 hours.');
        }}
      />

      <AppSettingsModal
        open={appSettingsOpen}
        prefs={appPrefs}
        syncState={syncState}
        syncing={syncing}
        modelCount={dataset.models.length}
        updateCount={dataset.updates.length}
        onChangePrefs={handleUpdateAppPrefs}
        onSyncNow={handleSyncNow}
        onUpdateSyncConfig={handleUpdateSyncConfig}
        onOpenFullApiSettings={() => {
          setByokConfig(loadByokConfig());
          setApiSettingsOpen(true);
        }}
        onExportJson={() => {
          const blob = new Blob(
            [JSON.stringify({ models: dataset.models, updates: dataset.updates, preferences: appPrefs }, null, 2)],
            { type: 'application/json' }
          );
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ai-pulse-export-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onResetCache={() => {
          clearAllAiPulseLocalData();
          showToast('Cached offline data cleared.');
        }}
        onClearSearch={() => setGlobalQuery('')}
        onOpenInstall={() => setInstallOpen(true)}
        onReplayIntro={replayEntryScreen}
        onOpenPrivacy={() => {
          setShowEntryScreen(false);
          setActiveTab('privacy');
        }}
        onOpenTerms={() => setTermsOpen(true)}
        onClose={() => setAppSettingsOpen(false)}
      />

      <ThemePickerModal
        open={themePickerOpen}
        onSelectTheme={handleSelectInitialTheme}
      />

      <UpdateAlertsOptInModal
        open={optInAlertsOpen}
        onAllow={() => void handleAllowOptInAlerts()}
        onAllowLocation={() => void handleAllowOptInLocation()}
        locationBusy={optInLocationBusy}
        onLater={handleDismissOptInAlerts}
      />

      <LocationOptInModal
        open={optInLocationOpen}
        busy={optInLocationBusy}
        onAllow={() => void handleAllowOptInLocation()}
        onLater={handleDismissOptInLocation}
      />

      {/* Minimal Non-Intrusive Cookie / Local Storage Notice */}
      <CookieStorageBanner
        onOpenPrivacy={() => {
          setShowEntryScreen(false);
          setActiveTab('privacy');
        }}
      />

      {/* Floating Glass Voice Assistant Orb (OFF by default; shown only when enabled in Account Settings -> Voice Assistant) */}
      <FloatingVoiceOrb
        visible={Boolean(currentUser && voicePrefs.enabled && !showingLanding)}
        hasUltra={userHasUltra}
        prefs={voicePrefs}
        models={dataset.models}
        freeTools={dataset.freeTools}
        topModelSummary={topModelSummary}
        screenSharing={screenSharing}
        screenAlert={screenAlert}
        onCaptureScreenFrame={captureCurrentScreenFrame}
        onNavigate={handleTabChange}
        onNavigateBack={handleNavigateBack}
        onSearch={(q) => setGlobalQuery(q)}
        onOpenUpgrade={() => openUpgradeModal('ultra')}
        onOpenApiSettings={() => {
          setByokConfig(loadByokConfig());
          setApiSettingsOpen(true);
        }}
        onOpenSettings={() => setAccountOpen(true)}
        onOpenInstall={() => setInstallOpen(true)}
        onStartScreenShare={() => void startScreenShareGuard()}
        onStopScreenShare={stopScreenShareGuard}
      />
    </div>
  );
}
