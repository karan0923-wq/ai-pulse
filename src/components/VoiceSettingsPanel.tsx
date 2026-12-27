import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  KeyRound,
  Mic,
  MicOff,
  Plus,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { loadByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import type { VoiceAssistantPrefs } from '../lib/voiceAssistant';

const LOCAL_BRIDGE_BASE = 'http://127.0.0.1:8765';
const LEARNING_STORAGE_KEY = 'ai_pulse_owner_learning_v1';
const VOICE_OUTPUT_STORAGE_KEY = 'ai_pulse_voice_output_on_v1';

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
  isOwner?: boolean;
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
  isOwner = false,
  prefs,
  onChangePrefs,
  onOpenUltraPricing,
  onOpenApiSettings,
}: VoiceSettingsPanelProps) {
  const [hasByokKey, setHasByokKey] = useState(false);
  const [byokExpanded, setByokExpanded] = useState(false);
  const [voiceOutputOn, setVoiceOutputOn] = useState<boolean>(loadVoiceOutputPref);
  const [bridgeStatus, setBridgeStatus] = useState<'idle' | 'connected' | 'offline'>('idle');

  // Owner-only Voice Learning state
  const [learning, setLearning] = useState<LearningMemory>(loadLocalLearning);
  const [ruleKind, setRuleKind] = useState<'style_rules' | 'corrections'>('style_rules');
  const [ruleText, setRuleText] = useState('');
  const [learnMsg, setLearnMsg] = useState<string | null>(null);

  useEffect(() => {
    setHasByokKey(Boolean(loadByokConfig().apiKey.trim()));
  }, [hasUltra]);

  // Check local Desktop Agent bridge (silent fallback if not running)
  useEffect(() => {
    let active = true;
    fetch(`${LOCAL_BRIDGE_BASE}/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setBridgeStatus('connected');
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
    const synced = await postDesktopBridge('/control', { enabled: nextEnabled });
    setBridgeStatus(synced ? 'connected' : 'offline');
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

  if (!hasUltra && !isOwner) {
    return (
      <div className="ultra-glow-border space-y-4 rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFC]/25 text-[#C4B5FD] ring-1 ring-inset ring-[#7C5CFC]/45">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Unified System Voice Assistant
              </h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                One floating assistant synced with the AI Pulse Desktop Agent — zero API key
                required for everyday commands, with optional BYOK override.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-gradient-to-r from-[#7C5CFC] to-sky-400 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
            Ultra ₹99
          </span>
        </div>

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
      {/* 1. Enable System Voice Assistant Master Toggle */}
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
              <p className="text-xs font-bold text-primary">Enable System Voice Assistant</p>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase',
                  bridgeStatus === 'connected'
                    ? 'bg-[#00E5A0]/15 text-[#00E5A0]'
                    : 'bg-sky-500/15 text-sky-400'
                )}
              >
                {bridgeStatus === 'connected' ? 'PC Connected' : 'In-App Mode'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              {bridgeStatus === 'connected'
                ? 'Synced with AI Pulse Desktop Agent for full PC control.'
                : 'Runs right in your browser (no download needed). Auto-syncs when the PC Agent is running.'}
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
                ? 'Replies are spoken aloud using natural neural voice.'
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

      {/* 3. Optional Own API Key (BYOK) — Collapsed by Default */}
      <div className="surface-elevated overflow-hidden rounded-2xl border border-subtle">
        <button
          type="button"
          onClick={() => setByokExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound className={cn('h-4 w-4', hasByokKey ? 'text-[#00E5A0]' : 'text-muted')} />
            <div>
              <p className="text-xs font-bold text-primary">Optional Own API Key (BYOK)</p>
              <p className="text-[10.5px] text-muted">
                {hasByokKey
                  ? 'Personal key active (overrides default proxy).'
                  : 'Not required — routes through AI Pulse proxy automatically.'}
              </p>
            </div>
          </div>
          {byokExpanded ? (
            <ChevronUp className="h-4 w-4 text-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted" />
          )}
        </button>

        {byokExpanded && (
          <div className="border-t border-subtle px-4 py-3">
            <p className="mb-2.5 text-[11px] leading-relaxed text-muted">
              Only add your own Gemini or Groq key if you want dedicated personal quota for heavy
              Vision tasks. Keys stay strictly inside your browser.
            </p>
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C5CFC]/45 bg-[#7C5CFC]/15 px-3 py-2 text-[11px] font-bold text-[#7C5CFC] transition hover:bg-[#7C5CFC]/25 dark:text-[#C4B5FD]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {hasByokKey ? 'Manage Personal API Key' : 'Add Optional API Key'}
            </button>
          </div>
        )}
      </div>

      {/* 4. Owner-Only Voice Learning / Training (Hidden from regular users) */}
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
