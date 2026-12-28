import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Plus,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { loadByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import type { VoiceAssistantPrefs } from '../lib/voiceAssistant';
import { PulseUnifiedDashboard } from './PulseUnifiedDashboard';

const LOCAL_BRIDGE_BASE = 'http://127.0.0.1:8765';
const LEARNING_STORAGE_KEY = 'ai_pulse_owner_learning_v1';
const VOICE_OUTPUT_STORAGE_KEY = 'ai_pulse_voice_output_on_v1';
const WINDOWS_AGENT_DOWNLOAD_URL =
  'https://github.com/karan0923-wq/ai-pulse/releases/latest/download/AI-Pulse-Agent.exe';

function loadVoiceOutputPref(): boolean {
  try {
    return localStorage.getItem(VOICE_OUTPUT_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

interface LearningMemory {
  style_rules: string[];
  corrections: string[];
}

function loadLocalLearning(): LearningMemory {
  try {
    const raw = localStorage.getItem(LEARNING_STORAGE_KEY);
    if (!raw) return { style_rules: [], corrections: [] };
    const parsed = JSON.parse(raw) as Partial<LearningMemory>;
    return {
      style_rules: Array.isArray(parsed.style_rules) ? parsed.style_rules : [],
      corrections: Array.isArray(parsed.corrections) ? parsed.corrections : [],
    };
  } catch {
    return { style_rules: [], corrections: [] };
  }
}

function saveLocalLearning(mem: LearningMemory): void {
  try {
    localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(mem));
  } catch {
    // Ignore storage errors
  }
}

async function postDesktopBridge(path: string, body: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch(`${LOCAL_BRIDGE_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface VoiceSettingsPanelProps {
  hasUltra: boolean;
  hasPro?: boolean;
  isOwner?: boolean;
  userEmail?: string | null;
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
  hasPro = false,
  isOwner = false,
  userEmail = null,
  prefs,
  onChangePrefs,
  onOpenUltraPricing,
  onOpenApiSettings,
}: VoiceSettingsPanelProps) {
  const isUltraActive = hasUltra || isOwner;
  const isProOnly = hasPro && !isUltraActive;

  const [hasByokKey, setHasByokKey] = useState(false);
  const [byokExpanded, setByokExpanded] = useState(isProOnly);
  const [voiceOutputOn, setVoiceOutputOn] = useState<boolean>(loadVoiceOutputPref);
  const [bridgeStatus, setBridgeStatus] = useState<'idle' | 'connected' | 'offline'>('idle');
  const [pcControlOn, setPcControlOn] = useState(false);
  const [pcStatusMsg, setPcStatusMsg] = useState<string | null>(null);

  // Owner-only Voice Learning state
  const [learning, setLearning] = useState<LearningMemory>(loadLocalLearning);
  const [ruleKind, setRuleKind] = useState<'style_rules' | 'corrections'>('style_rules');
  const [ruleText, setRuleText] = useState('');
  const [learnMsg, setLearnMsg] = useState<string | null>(null);

  useEffect(() => {
    setHasByokKey(Boolean(loadByokConfig().apiKey.trim()));
  }, [hasUltra, hasPro]);

  // Check local Desktop Agent bridge (silent fallback if not running)
  useEffect(() => {
    let active = true;
    fetch(`${LOCAL_BRIDGE_BASE}/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setBridgeStatus('connected');
        if (typeof data.enabled === 'boolean') setPcControlOn(data.enabled);
        if (typeof data.voice_enabled === 'boolean') setVoiceOutputOn(data.voice_enabled);
      })
      .catch(() => {
        if (active) setBridgeStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  // Load owner learning rules from desktop agent when connected
  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch(`${LOCAL_BRIDGE_BASE}/learning`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Partial<LearningMemory> | null) => {
        if (!active || !data) return;
        const merged: LearningMemory = {
          style_rules: Array.isArray(data.style_rules) ? data.style_rules : [],
          corrections: Array.isArray(data.corrections) ? data.corrections : [],
        };
        setLearning(merged);
        saveLocalLearning(merged);
      })
      .catch(() => {
        // Keep localStorage copy silently
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  const handleMasterToggle = async () => {
    const nextEnabled = !prefs.enabled;
    onChangePrefs({ ...prefs, enabled: nextEnabled });
  };

  const handlePcControlToggle = async () => {
    if (!isUltraActive) {
      onOpenUltraPricing();
      return;
    }
    const nextPc = !pcControlOn;
    setPcStatusMsg(null);
    try {
      const res = await fetch(`${LOCAL_BRIDGE_BASE}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextPc, user_email: userEmail || '' }),
      });
      if (!res.ok) {
        setBridgeStatus('offline');
        setPcStatusMsg('Agent Not Running — double-click AI-Pulse-Agent.exe on your PC.');
        return;
      }
      const data = (await res.json()) as {
        enabled?: boolean;
        ultra_verified?: boolean;
        message?: string;
      };
      setBridgeStatus('connected');
      setPcControlOn(Boolean(data.enabled));
      if (data.ultra_verified === false && data.message) {
        setPcStatusMsg(data.message);
      }
    } catch {
      setBridgeStatus('offline');
      setPcStatusMsg('Agent Not Running — download and double-click AI-Pulse-Agent.exe.');
    }
  };

  const handleVoiceOutputToggle = async () => {
    const nextVoice = !voiceOutputOn;
    setVoiceOutputOn(nextVoice);
    try {
      localStorage.setItem(VOICE_OUTPUT_STORAGE_KEY, String(nextVoice));
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event('ai-pulse-voice-output-changed'));
    const synced = await postDesktopBridge('/control', { voice_enabled: nextVoice });
    setBridgeStatus(synced ? 'connected' : 'offline');
  };

  const persistLearning = async (next: LearningMemory) => {
    setLearning(next);
    saveLocalLearning(next);
    const ok = await postDesktopBridge('/learning', next as unknown as Record<string, unknown>);
    setLearnMsg(ok ? 'Synced live with Desktop Agent!' : 'Saved locally (start Desktop Agent to sync).');
    window.setTimeout(() => setLearnMsg(null), 3500);
  };

  const handleAddRule = () => {
    const clean = ruleText.trim();
    if (!clean) return;
    const next: LearningMemory = {
      style_rules: ruleKind === 'style_rules' ? [...learning.style_rules, clean] : learning.style_rules,
      corrections: ruleKind === 'corrections' ? [...learning.corrections, clean] : learning.corrections,
    };
    setRuleText('');
    void persistLearning(next);
  };

  const handleDeleteRule = (kind: 'style_rules' | 'corrections', idx: number) => {
    const next: LearningMemory = {
      style_rules: kind === 'style_rules' ? learning.style_rules.filter((_, i) => i !== idx) : learning.style_rules,
      corrections: kind === 'corrections' ? learning.corrections.filter((_, i) => i !== idx) : learning.corrections,
    };
    void persistLearning(next);
  };

  return (
    <div className="space-y-4">
      {/* 1. Enable System Voice Assistant Master Toggle (Browser Mode works for everyone) */}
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
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold text-primary">Mic 1 · In-App Voice Assistant</p>
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-400">
                Browser Ready
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              Works inside the browser for everyone — no download or PowerShell needed.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={prefs.enabled}
          onClick={() => void handleMasterToggle()}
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

      {/* 2. Voice Output (Spoken vs Silent Toast Popup) */}
      <div className="surface-elevated flex items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
              voiceOutputOn
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-400'
                : 'border-subtle bg-[color:var(--bg-surface)] text-muted'
            )}
          >
            {voiceOutputOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-xs font-bold text-primary">Voice Output (Spoken vs Silent Toast)</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {voiceOutputOn
                ? 'Replies are spoken aloud using natural browser/neural voice.'
                : 'Silent Mode — replies appear in a sleek floating toast popup.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={voiceOutputOn}
          onClick={() => void handleVoiceOutputToggle()}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
            voiceOutputOn ? 'bg-sky-500' : 'bg-slate-600'
          )}
        >
          <span
            className={cn(
              'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
              voiceOutputOn ? 'translate-x-5' : 'translate-x-1'
            )}
          />
        </button>
      </div>

      {/* 3. API Key Gating (3-Tier: Free / Pro BYOK / Ultra Pro Managed Proxy) */}
      <div
        className={cn(
          'overflow-hidden rounded-2xl border',
          isUltraActive
            ? 'border-[#00E5A0]/35 bg-[#00E5A0]/[0.05]'
            : isProOnly && !hasByokKey
            ? 'border-amber-500/45 bg-amber-500/[0.06]'
            : 'surface-elevated border-subtle'
        )}
      >
        <button
          type="button"
          onClick={() => setByokExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound
              className={cn(
                'h-4 w-4',
                isUltraActive || hasByokKey ? 'text-[#00E5A0]' : isProOnly ? 'text-amber-400' : 'text-muted'
              )}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-primary">
                  {isUltraActive
                    ? 'Optional Own API Key (Included in Ultra Pro)'
                    : isProOnly
                    ? 'Own API Key Required (BYOK)'
                    : 'Optional Own API Key (BYOK)'}
                </p>
                {isUltraActive && (
                  <span className="rounded-full bg-[#00E5A0]/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#00E5A0]">
                    Managed Proxy Active
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-muted">
                {isUltraActive
                  ? 'Optional — Included in Ultra Pro. Requests route automatically through our managed proxy.'
                  : isProOnly
                  ? hasByokKey
                    ? 'Personal API key saved and active for AI/voice features.'
                    : 'Pro users must enter and save their own API key to use AI/voice features.'
                  : 'In-App Voice navigation is free for everyone. Upgrade to Pro (BYOK) or Ultra Pro (managed API).'}
              </p>
            </div>
          </div>
          {byokExpanded ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
          )}
        </button>

        {byokExpanded && (
          <div className="space-y-2.5 border-t border-subtle px-4 py-3">
            {isProOnly && !hasByokKey && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Please add your own Gemini or Groq API key below to unlock AI/voice responses on your Pro plan.
                </span>
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-muted">
              {isUltraActive
                ? 'Your Ultra Pro plan already includes managed server-proxy AI access. Only add your own key if you want to override it.'
                : 'API keys stay strictly inside your browser — never sent to AI Pulse servers.'}
            </p>
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-3 py-2 text-[11px] font-bold text-[#7C5CFC] transition hover:bg-[#7C5CFC]/25 dark:text-[#C4B5FD]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {hasByokKey ? 'Manage Personal API Key' : isProOnly ? 'Enter & Save API Key' : 'Add Optional API Key'}
            </button>
          </div>
        )}
      </div>

      {/* 4. Control PC by Your Voice (Windows Desktop Agent — Active Ultra Pro Only) */}
      <div
        className={cn(
          'space-y-3 rounded-2xl border p-4',
          isUltraActive
            ? 'border-sky-500/40 bg-sky-500/[0.06]'
            : 'border-[#7C5CFC]/35 bg-[#7C5CFC]/[0.06]'
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                isUltraActive ? 'bg-sky-500/20 text-sky-400' : 'bg-[#7C5CFC]/20 text-[#C4B5FD]'
              )}
            >
              {isUltraActive ? <Monitor className="h-4.5 w-4.5" /> : <Lock className="h-4.5 w-4.5" />}
            </div>
            <div>
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                Control PC by Your Voice
              </h4>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                {isUltraActive
                  ? 'Download the AI Pulse Windows Desktop Agent for system-wide voice control, mouse/keyboard actions, and one-click launch (no PowerShell needed).'
                  : 'Outside-app Windows voice control, screen vision, and managed AI proxy are unlocked exclusively with an active Ultra Pro plan.'}
              </p>
            </div>
          </div>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase',
              isUltraActive
                ? bridgeStatus === 'connected'
                  ? 'bg-[#00E5A0]/15 text-[#00E5A0]'
                  : 'bg-amber-500/15 text-amber-400'
                : 'bg-[#7C5CFC]/20 text-[#C4B5FD]'
            )}
          >
            {isUltraActive
              ? bridgeStatus === 'connected'
                ? 'PC Connected'
                : 'Agent Not Running'
              : 'Ultra Pro'}
          </span>
        </div>

        {isUltraActive ? (
          <div className="space-y-2.5">
            {bridgeStatus === 'connected' && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#00E5A0]/30 bg-[#00E5A0]/[0.07] px-3 py-2.5">
                <div>
                  <p className="text-xs font-bold text-primary">Mic 2 · PC Control</p>
                  <p className="text-[10.5px] text-muted">
                    Toggle system-wide desktop listening directly.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pcControlOn}
                  onClick={() => void handlePcControlToggle()}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                    pcControlOn ? 'bg-[#00E5A0]' : 'bg-slate-600'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                      pcControlOn ? 'translate-x-5' : 'translate-x-1'
                    )}
                  />
                </button>
              </div>
            )}
            {pcStatusMsg && (
              <p className="text-[10.5px] font-semibold text-amber-400">{pcStatusMsg}</p>
            )}
            <a
              href={WINDOWS_AGENT_DOWNLOAD_URL}
              download="AI-Pulse-Agent.exe"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-sky-400"
            >
              <Download className="h-4 w-4" />
              Download PC Agent
            </a>

            {/* Compact "How to Setup (30 Seconds)" Guide */}
            <div className="space-y-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/80 p-3.5 text-[11px] leading-relaxed text-secondary">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-primary">
                How to Setup (30 Seconds)
              </p>
              <ol className="space-y-1.5">
                <li>
                  <strong className="text-primary">1. Download:</strong> Click &ldquo;Download PC
                  Agent&rdquo; above to save{' '}
                  <code className="font-mono text-sky-400">AI-Pulse-Agent.exe</code>.
                </li>
                <li>
                  <strong className="text-primary">2. Run:</strong> Double-click{' '}
                  <code className="font-mono text-sky-400">AI-Pulse-Agent.exe</code> to start it
                  silently in the background.
                </li>
                <li>
                  <strong className="text-primary">3. If Windows SmartScreen appears:</strong> Click{' '}
                  <strong className="text-primary">&ldquo;More info&rdquo;</strong> →{' '}
                  <strong className="text-primary">&ldquo;Run anyway&rdquo;</strong> (normal for new
                  unsigned apps).
                </li>
                <li>
                  <strong className="text-primary">4. Connect:</strong> Within a few seconds, the
                  status badge above will turn green (
                  <strong className="text-[#00E5A0]">PC Connected</strong>). You can now toggle PC
                  Control ON/OFF directly from this card.
                </li>
              </ol>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenUltraPricing}
            className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold text-white"
          >
            <Crown className="h-4 w-4" />
            Upgrade / Renew Ultra Pro
          </button>
        )}
      </div>

      {/* 5. Owner-Only Voice Learning / Training (Hidden from regular users) */}
      {/* Unified Desktop Dashboard (Live Bridge: http://127.0.0.1:8765) */}
      <PulseUnifiedDashboard isOwner={isOwner} userEmail={userEmail} />

      {isOwner && (
        <div className="space-y-3 rounded-2xl border border-sky-500/35 bg-sky-500/[0.06] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                Owner · Voice Learning / Training
              </h4>
            </div>
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-400">
              learning_memory.json
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={ruleKind}
              onChange={(e) => setRuleKind(e.target.value as 'style_rules' | 'corrections')}
              className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-2 text-[11px] font-semibold text-primary outline-none"
            >
              <option value="style_rules">Style Rule</option>
              <option value="corrections">Correction</option>
            </select>
            <input
              type="text"
              value={ruleText}
              onChange={(e) => setRuleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddRule();
              }}
              placeholder="Add a rule or mistake correction..."
              className="selectable-text min-w-[160px] flex-1 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-[11px] text-primary outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleAddRule}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {learnMsg && (
            <p className="text-[10.5px] font-semibold text-[#00E5A0]">{learnMsg}</p>
          )}

          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            {learning.style_rules.map((r, idx) => (
              <div
                key={`s-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="mr-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-400">
                    STYLE
                  </span>
                  <span className="text-primary">{r}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule('style_rules', idx)}
                  aria-label="Delete rule"
                  className="shrink-0 rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {learning.corrections.map((c, idx) => (
              <div
                key={`c-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="mr-1.5 rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-violet-400">
                    FIX
                  </span>
                  <span className="text-primary">{c}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule('corrections', idx)}
                  aria-label="Delete correction"
                  className="shrink-0 rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {learning.style_rules.length === 0 && learning.corrections.length === 0 && (
              <p className="py-2 text-center text-[11px] text-muted">No rules saved yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
