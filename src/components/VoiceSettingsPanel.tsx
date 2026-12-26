import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  KeyRound,
  Mic,
  MicOff,
  MonitorCheck,
  MonitorOff,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { loadByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import {
  ensureVoicesLoaded,
  getSelectedVoiceLabel,
  isScreenShareSupported,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
  type VoiceAssistantPrefs,
  type VoiceGender,
  type VoiceLanguage,
} from '../lib/voiceAssistant';
import { ApiKeyGuideAccordion } from './ApiKeyGuideAccordion';

const VOICE_OPTIONS: Array<{
  id: 'hi-female' | 'hi-male' | 'en-female' | 'en-male';
  label: string;
  language: VoiceLanguage;
  gender: VoiceGender;
}> = [
  { id: 'hi-female', label: 'Hindi (Female)', language: 'hinglish', gender: 'female' },
  { id: 'hi-male', label: 'Hindi (Male)', language: 'hinglish', gender: 'male' },
  { id: 'en-female', label: 'English (Female)', language: 'english', gender: 'female' },
  { id: 'en-male', label: 'English (Male)', language: 'english', gender: 'male' },
];

interface VoiceSettingsPanelProps {
  hasUltra: boolean;
  prefs: VoiceAssistantPrefs;
  screenSharing: boolean;
  screenStatus: string | null;
  onChangePrefs: (next: VoiceAssistantPrefs) => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onOpenUltraPricing: () => void;
  onOpenApiSettings: () => void;
}

export function VoiceSettingsPanel({
  hasUltra,
  prefs,
  screenSharing,
  screenStatus,
  onChangePrefs,
  onStartScreenShare,
  onStopScreenShare,
  onOpenUltraPricing,
  onOpenApiSettings,
}: VoiceSettingsPanelProps) {
  const [hasByokKey, setHasByokKey] = useState(false);
  const [selectedVoiceLabel, setSelectedVoiceLabel] = useState('');

  useEffect(() => {
    setHasByokKey(Boolean(loadByokConfig().apiKey.trim()));
  }, [prefs.mode, hasUltra]);

  useEffect(() => {
    const syncVoiceName = () =>
      setSelectedVoiceLabel(getSelectedVoiceLabel(prefs.language, prefs.gender));
    ensureVoicesLoaded(() => syncVoiceName());
    syncVoiceName();
  }, [prefs.language, prefs.gender]);

  // Immediately stop any ongoing speech if Settings panel unmounts
  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const previewVoice = (lang: VoiceLanguage, gender: VoiceGender) => {
    stopSpeaking();
    const sample =
      lang === 'hinglish'
        ? gender === 'male'
          ? 'Namaste! Main AI Pulse assistant hoon — sab kuchh khol raha hoon aur turant jawab dunga!'
          : 'Namaste! Main AI Pulse assistant hoon — sab kuchh khol rahi hoon aur turant jawab dungi!'
        : gender === 'male'
        ? 'Hi! I am your AI Pulse assistant, ready to help you right now.'
        : 'Hi! I am your AI Pulse assistant. How can I help you today?';
    speakText(sample, { language: lang, gender });
  };

  const handleSelectPreset = (presetId: 'hi-female' | 'hi-male' | 'en-female' | 'en-male') => {
    const found = VOICE_OPTIONS.find((p) => p.id === presetId);
    if (!found) return;
    stopSpeaking();
    onChangePrefs({ ...prefs, language: found.language, gender: found.gender });
  };

  const activePreset =
    prefs.language === 'hinglish'
      ? prefs.gender === 'male'
        ? 'hi-male'
        : 'hi-female'
      : prefs.gender === 'male'
      ? 'en-male'
      : 'en-female';

  const speechSupported = isSpeechRecognitionSupported();
  const shareSupported = isScreenShareSupported();

  if (!hasUltra) {
    return (
      <div className="ultra-glow-border space-y-4 rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFC]/25 text-[#C4B5FD] ring-1 ring-inset ring-[#7C5CFC]/45">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                AI Pulse Voice Assistant &amp; Screen-Share Scam Guard
              </h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                Hands-free Hinglish/English voice commands, low-latency BYOK AI answers, spoken
                Safety Radar alerts, and real-time desktop phishing frame scanning.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-gradient-to-r from-[#7C5CFC] to-sky-400 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
            Ultra ₹99
          </span>
        </div>

        <ul className="space-y-1.5 text-[11px] text-slate-200">
          <li>• Instant Basic Mode (zero API key required) + Smart BYOK AI Mode</li>
          <li>• Hinglish commands like &ldquo;rankings kholo&rdquo; &amp; &ldquo;safety radar kholo&rdquo;</li>
          <li>• Opt-in Screen-Share Scam Guard with immediate spoken scam alerts</li>
        </ul>

        <button
          type="button"
          onClick={onOpenUltraPricing}
          className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Crown className="h-4 w-4" />
          Upgrade to Ultra (₹99)
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Master Toggle */}
      <div className="surface-elevated flex items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
              prefs.enabled
                ? 'border-[#00E5A0]/40 bg-[#00E5A0]/15 text-[#00E5A0]'
                : 'border-subtle bg-[color:var(--bg-surface)] text-muted'
            )}
          >
            {prefs.enabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-xs font-bold text-primary">Enable Floating Voice Mic Orb</p>
            <p className="text-[11px] text-muted">
              OFF by default. Microphone permission is only requested when you tap the mic orb.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={prefs.enabled}
          onClick={() => onChangePrefs({ ...prefs, enabled: !prefs.enabled })}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
            prefs.enabled ? 'bg-[#00E5A0]' : 'bg-slate-600'
          )}
        >
          <span
            className={cn(
              'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
              prefs.enabled ? 'translate-x-5' : 'translate-x-1'
            )}
          />
        </button>
      </div>

      {!speechSupported && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Web Speech Recognition works best in Chrome or Edge. Spoken alerts remain available.
          </span>
        </div>
      )}

      {/* Dual Mode Selection */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Assistant Mode
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onChangePrefs({ ...prefs, mode: 'basic' })}
            className={cn(
              'rounded-xl border p-3 text-left transition',
              prefs.mode === 'basic'
                ? 'border-[#00E5A0]/55 bg-[#00E5A0]/10 text-primary'
                : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Basic Mode</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-bold text-emerald-500">
                No API
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-muted">
              Instant Hinglish/English commands &amp; Safety Radar spoken warnings.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangePrefs({ ...prefs, mode: 'ai' })}
            className={cn(
              'rounded-xl border p-3 text-left transition',
              prefs.mode === 'ai'
                ? 'border-[#7C5CFC]/60 bg-[#7C5CFC]/12 text-primary'
                : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-xs font-bold">
                <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                Smart AI Mode
              </span>
              <span className="rounded-full bg-[#7C5CFC]/20 px-2 py-0.5 font-mono text-[9px] font-bold text-[#A78BFA]">
                BYOK
              </span>
            </div>
            <p className="mt-1 text-[10.5px] text-muted">
              {hasByokKey
                ? 'Uses your connected Gemini/Groq key for crisp spoken answers.'
                : 'No BYOK key yet — searches in-app data until you connect a key.'}
            </p>
            {!hasByokKey && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenApiSettings();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onOpenApiSettings();
                  }
                }}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#7C5CFC] hover:bg-[#7C5CFC]/25 dark:text-[#C4B5FD]"
              >
                <KeyRound className="h-3 w-3" />
                Connect API Key
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Compact 4-Voice Selector (Built-in Browser Speech Synthesis — Zero API Needed) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Select Voice (4 Presets)
          </span>
          <span className="rounded-full border border-[#00E5A0]/40 bg-[#00E5A0]/12 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#00E5A0]">
            Built-in Voice
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {VOICE_OPTIONS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={cn(
                  'flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition',
                  active
                    ? 'border-[#7C5CFC]/60 bg-[#7C5CFC]/15 text-primary ring-1 ring-inset ring-[#7C5CFC]/30'
                    : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                )}
              >
                <span className="truncate">{preset.label}</span>
                {active && <span className="h-2 w-2 shrink-0 rounded-full bg-[#00E5A0]" />}
              </button>
            );
          })}
        </div>

        {/* Active Voice Preview Row */}
        <div className="surface-elevated flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[11px]">
          <span className="truncate font-mono text-muted" title={selectedVoiceLabel}>
            Active: <strong className="text-primary">{selectedVoiceLabel || 'System default'}</strong>
          </span>
          <button
            type="button"
            onClick={() => previewVoice(prefs.language, prefs.gender)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-3 py-1.5 font-bold text-[#7C5CFC] transition hover:bg-[#7C5CFC]/25 dark:text-[#C4B5FD]"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Test Voice
          </button>
        </div>
      </div>

      {/* Spoken Safety Alerts Toggle */}
      <label className="surface-elevated flex cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Volume2 className="h-4 w-4 text-rose-400" />
          <div>
            <p className="text-xs font-semibold text-primary">Spoken Safety Radar Alerts</p>
            <p className="text-[10.5px] text-muted">
              Speak scam/phishing warnings aloud when Safety Radar flags a link.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={prefs.spokenSafetyAlerts}
          onChange={(e) => onChangePrefs({ ...prefs, spokenSafetyAlerts: e.target.checked })}
          className="h-4 w-4 accent-[#7C5CFC]"
        />
      </label>

      {/* Opt-In Screen-Share Scam Guard */}
      <div className="space-y-2.5 rounded-2xl border border-sky-500/35 bg-sky-500/[0.06] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MonitorCheck className="h-4 w-4 text-sky-400" />
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-primary">
              Screen-Share Scam Guard
            </h4>
          </div>
          {screenSharing && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[9.5px] font-bold text-rose-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
              Watching Screen
            </span>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-secondary">
          Opt-in desktop protection (Chrome/Edge). Captures lightweight transient frames in memory
          every 4–5 seconds (never saved) and checks for fake UPI/banking pages, phishing URLs, or
          scam popups using your BYOK Gemini key.
        </p>

        {!shareSupported ? (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Screen sharing is not supported on this mobile browser. Please use desktop Chrome or
              Edge.
            </span>
          </div>
        ) : screenSharing ? (
          <button
            type="button"
            onClick={onStopScreenShare}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500"
          >
            <MonitorOff className="h-4 w-4" />
            Stop Screen Share Guard
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartScreenShare}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/45 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-200"
          >
            <MonitorCheck className="h-4 w-4" />
            Start Screen Share Guard
          </button>
        )}

        {screenStatus && (
          <p className="flex items-center gap-1.5 text-[11px] text-secondary">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
            <span>{screenStatus}</span>
          </p>
        )}

        {!hasByokKey && (
          <button
            type="button"
            onClick={onOpenApiSettings}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-3 py-2 text-[11px] font-bold text-[#7C5CFC] transition hover:bg-[#7C5CFC]/25 dark:text-[#C4B5FD]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Connect API Key for Visual Scam Detection
          </button>
        )}
      </div>

      {/* Expandable Free API Key Setup Guide (Collapsed by default) */}
      <ApiKeyGuideAccordion compact />
    </div>
  );
}
