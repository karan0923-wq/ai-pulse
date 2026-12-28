import { useCallback, useEffect, useState } from 'react';
import {
  AppWindow,
  BrainCircuit,
  History,
  Lock,
  Mic,
  MousePointerClick,
  RefreshCw,
  ScanSearch,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '../lib/format';

const BRIDGE = 'http://127.0.0.1:8765';

interface BridgePermissions {
  microphone: boolean;
  screen_vision: boolean;
  mouse_keyboard: boolean;
  apps_browser: boolean;
}

interface BridgeStatus {
  connected: boolean;
  agent_running: boolean;
  enabled: boolean;
  voice_enabled: boolean;
  muted: boolean;
  active_lang: 'HI' | 'HING' | 'EN';
  voice_gender: 'female' | 'male';
  voice_name: string;
  speech_rate: number;
  continuous_listening: boolean;
  wake_word_enabled: boolean;
  preferred_browser: 'chrome' | 'edge' | 'default';
  system_audio_on_demand: boolean;
  approval_gate_enabled: boolean;
  permissions_accepted: boolean;
  app_scan_allowed: boolean;
  permissions: BridgePermissions;
}

interface CoreConnector {
  key: string;
  name: string;
  desc: string;
  enabled: boolean;
}

interface InstalledApp {
  id: string;
  name: string;
  category: string;
  source: string;
  enabled: boolean;
}

interface HistoryEntry {
  role: string;
  text: string;
  time?: string;
  lang?: string;
}

interface TrainedRule {
  id: string;
  trigger: string;
  action_or_response: string;
  category: string;
  lang: string;
  scope: 'local' | 'global';
}

interface PulseUnifiedDashboardProps {
  isOwner: boolean;
  userEmail?: string | null;
}

export function PulseUnifiedDashboard({ isOwner, userEmail }: PulseUnifiedDashboardProps) {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [offline, setOffline] = useState(false);
  const [tab, setTab] = useState<'settings' | 'connectors' | 'history' | 'train'>('settings');

  // Apps & Connectors
  const [coreConnectors, setCoreConnectors] = useState<CoreConnector[]>([]);
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [appScanAllowed, setAppScanAllowed] = useState(false);
  const [appSearch, setAppSearch] = useState('');
  const [scanningApps, setScanningApps] = useState(false);

  // History
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  // Owner-only Train / Memory
  const [rules, setRules] = useState<TrainedRule[]>([]);
  const [ruleTrigger, setRuleTrigger] = useState('');
  const [ruleAction, setRuleAction] = useState('');
  const [ruleGlobal, setRuleGlobal] = useState(false);
  const [ruleMsg, setRuleMsg] = useState<string | null>(null);

  // First-time permission onboarding local draft
  const [permDraft, setPermDraft] = useState<BridgePermissions>({
    microphone: true,
    screen_vision: true,
    mouse_keyboard: true,
    apps_browser: true,
  });

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${BRIDGE}/status`);
      if (!res.ok) throw new Error('offline');
      const data = (await res.json()) as BridgeStatus;
      setStatus(data);
      setOffline(false);
      setAppScanAllowed(Boolean(data.app_scan_allowed));
      if (data.permissions) setPermDraft(data.permissions);
    } catch {
      setOffline(true);
    }
  }, []);

  const fetchApps = useCallback(async () => {
    try {
      const res = await fetch(`${BRIDGE}/apps`);
      if (!res.ok) return;
      const data = await res.json();
      setAppScanAllowed(Boolean(data.app_scan_allowed));
      setCoreConnectors(Array.isArray(data.core) ? data.core : []);
      setApps(Array.isArray(data.apps) ? data.apps : []);
    } catch {
      // Ignore offline
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`${BRIDGE}/history`);
      if (!res.ok) return;
      const data = await res.json();
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      // Ignore offline
    }
  }, []);

  const fetchRules = useCallback(async () => {
    if (!isOwner) return;
    try {
      const res = await fetch(`${BRIDGE}/rules`);
      if (!res.ok) return;
      const data = await res.json();
      setRules(Array.isArray(data.rules) ? data.rules : []);
    } catch {
      // Ignore offline
    }
  }, [isOwner]);

  useEffect(() => {
    fetchStatus();
    const id = window.setInterval(fetchStatus, 5000);
    return () => window.clearInterval(id);
  }, [fetchStatus]);

  useEffect(() => {
    if (offline || !status) return;
    if (tab === 'connectors') fetchApps();
    if (tab === 'history') fetchHistory();
    if (tab === 'train' && isOwner) fetchRules();
  }, [tab, offline, status, isOwner, fetchApps, fetchHistory, fetchRules]);

  const updateSetting = async (patch: Record<string, unknown>) => {
    try {
      const res = await fetch(`${BRIDGE}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) setStatus((await res.json()) as BridgeStatus);
    } catch {
      setOffline(true);
    }
  };

  const savePermissions = async (perms: BridgePermissions) => {
    try {
      const res = await fetch(`${BRIDGE}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions_accepted: true, permissions: perms }),
      });
      if (res.ok) setStatus((await res.json()) as BridgeStatus);
    } catch {
      setOffline(true);
    }
  };

  const handleScanApps = async () => {
    setScanningApps(true);
    try {
      const res = await fetch(`${BRIDGE}/apps/scan`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setAppScanAllowed(true);
        setCoreConnectors(Array.isArray(data.core) ? data.core : []);
        setApps(Array.isArray(data.apps) ? data.apps : []);
      }
    } finally {
      setScanningApps(false);
    }
  };

  const handleRevokeApps = async () => {
    const res = await fetch(`${BRIDGE}/apps/revoke`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setAppScanAllowed(false);
      setApps([]);
      setCoreConnectors(Array.isArray(data.core) ? data.core : []);
    }
  };

  const toggleConnector = async (payload: { key?: string; id?: string; enabled: boolean }) => {
    const res = await fetch(`${BRIDGE}/apps/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setCoreConnectors(Array.isArray(data.core) ? data.core : []);
      setApps(Array.isArray(data.apps) ? data.apps : []);
    }
  };

  const clearHistory = async () => {
    const res = await fetch(`${BRIDGE}/history/clear`, { method: 'POST' });
    if (res.ok) setHistory([]);
  };

  const handleAddRule = async () => {
    if (!isOwner || !ruleTrigger.trim() || !ruleAction.trim()) return;
    setRuleMsg(null);
    const res = await fetch(`${BRIDGE}/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trigger: ruleTrigger.trim(),
        action_or_response: ruleAction.trim(),
        global: ruleGlobal,
        user_email: userEmail || '',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setRules(Array.isArray(data.rules) ? data.rules : []);
      setRuleTrigger('');
      setRuleAction('');
      setRuleMsg(data.message || 'Rule saved.');
    } else {
      setRuleMsg(data.error || 'Could not save rule.');
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (!isOwner) return;
    const res = await fetch(`${BRIDGE}/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delete_id: id, user_email: userEmail || '' }),
    });
    if (res.ok) {
      const data = await res.json();
      setRules(Array.isArray(data.rules) ? data.rules : []);
    }
  };

  const filteredApps = apps.filter((a) => {
    const q = appSearch.trim().toLowerCase();
    return !q || `${a.name} ${a.category} ${a.source}`.toLowerCase().includes(q);
  });

  if (offline || !status) {
    return (
      <div className="rounded-2xl border border-subtle bg-[color:var(--bg-elevated)] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="text-xs font-bold text-primary">Desktop Agent Offline</span>
          </div>
          <button
            type="button"
            onClick={fetchStatus}
            className="inline-flex items-center gap-1 rounded-lg border border-subtle px-2.5 py-1 text-[11px] font-semibold text-secondary hover:text-primary"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-muted">
          Launch <strong>AI-Pulse-Agent.exe</strong> on your Windows PC to unlock live PC control,
          installed app connectors, voice history, and synced settings here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-cyan-500/25 bg-[color:var(--bg-elevated)] p-4">
      {/* Header Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#00E5A0] shadow-[0_0_8px_#00E5A0]" />
          <span className="text-xs font-bold text-primary">PC Connected</span>
          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
            {status.voice_name}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(['HI', 'HING', 'EN'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => updateSetting({ output_lang: code })}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[10px] font-bold transition',
                status.active_lang === code
                  ? 'bg-indigo-500 text-white'
                  : 'border border-subtle text-secondary hover:text-primary'
              )}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      {/* First-Time Permission Onboarding Card (Shown once until permissions_accepted === true) */}
      {!status.permissions_accepted && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#00E5A0]">
            <ShieldCheck className="h-4 w-4" />
            First-Time Permission Onboarding
          </div>
          <p className="text-[11px] text-secondary">
            Confirm the permissions Pulse can use on your PC. You can change any toggle anytime.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                ['microphone', 'Microphone Access', Mic],
                ['screen_vision', 'Screen Reading / Vision', ScanSearch],
                ['mouse_keyboard', 'Mouse & Keyboard Automation', MousePointerClick],
                ['apps_browser', 'App & Browser Connectors', AppWindow],
              ] as const
            ).map(([key, label, Icon]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-[11px]"
              >
                <span className="flex items-center gap-2 font-semibold text-primary">
                  <Icon className="h-3.5 w-3.5 text-sky-400" />
                  {label}
                </span>
                <input
                  type="checkbox"
                  checked={permDraft[key]}
                  onChange={(e) => setPermDraft({ ...permDraft, [key]: e.target.checked })}
                  className="accent-[#00E5A0]"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              savePermissions({
                microphone: true,
                screen_vision: true,
                mouse_keyboard: true,
                apps_browser: true,
              })
            }
            className="w-full rounded-xl bg-[#00E5A0] py-2 text-xs font-bold text-[#041712] hover:opacity-90"
          >
            Allow All &amp; Continue
          </button>
          <button
            type="button"
            onClick={() => savePermissions(permDraft)}
            className="w-full rounded-xl border border-subtle py-1.5 text-[11px] font-semibold text-secondary hover:text-primary"
          >
            Save Selected Permissions
          </button>
        </div>
      )}

      {/* Sub-Tabs (Train / Memory STRICTLY hidden unless isOwner === true) */}
      <div className="flex flex-wrap gap-1.5 border-b border-subtle pb-2">
        {[
          { id: 'settings', label: 'Settings', icon: Settings2 },
          { id: 'connectors', label: 'Connectors', icon: AppWindow },
          { id: 'history', label: 'History', icon: History },
          ...(isOwner ? [{ id: 'train', label: 'Train / Memory', icon: BrainCircuit }] : []),
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition',
                active
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                  : 'text-secondary hover:text-primary border border-transparent'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <div className="space-y-2.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-secondary">Preferred Browser</span>
            <div className="flex gap-1.5">
              {(['chrome', 'edge', 'default'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => updateSetting({ preferred_browser: b })}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[10px] font-bold capitalize',
                    status.preferred_browser === b
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-subtle text-secondary'
                  )}
                >
                  {b === 'chrome' ? 'Google Chrome' : b === 'edge' ? 'Edge' : 'Default'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-semibold text-secondary">Voice Gender</span>
            <div className="flex gap-1.5">
              {(['female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => updateSetting({ voice_gender: g })}
                  className={cn(
                    'rounded-lg px-3 py-1 text-[10px] font-bold capitalize',
                    status.voice_gender === g
                      ? 'bg-indigo-500 text-white'
                      : 'border border-subtle text-secondary'
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between font-semibold text-secondary">
              <span>Speech Rate</span>
              <span className="font-mono text-sky-400">
                {status.speech_rate >= 0 ? '+' : ''}
                {status.speech_rate}%
              </span>
            </div>
            <input
              type="range"
              min={-20}
              max={25}
              value={status.speech_rate}
              onChange={(e) => updateSetting({ speech_rate: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          {(
            [
              ['continuous_listening', 'Continuous Listening Mode'],
              ['wake_word_enabled', 'Wake-Word Activation ("Pulse")'],
              ['system_audio_on_demand', 'System Audio On-Demand Only'],
              ['approval_gate_enabled', 'Safety Approval Gate (close / delete / exit)'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2"
            >
              <span className="font-semibold text-primary">{label}</span>
              <input
                type="checkbox"
                checked={Boolean(status[key])}
                onChange={(e) => updateSetting({ [key]: e.target.checked })}
                className="accent-[#00E5A0]"
              />
            </label>
          ))}
        </div>
      )}

      {/* TAB: CONNECTORS (On-Demand App Scan Permission Flow) */}
      {tab === 'connectors' && (
        <div className="space-y-2.5">
          {!appScanAllowed ? (
            <div className="space-y-2.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 text-center">
              <ScanSearch className="mx-auto h-6 w-6 text-sky-400" />
              <p className="text-xs font-bold text-primary">Scan Installed Windows Apps</p>
              <p className="text-[11px] text-secondary">
                Pulse reads Start Menu shortcuts, Registry uninstall entries, and Program Files paths
                solely to list and let you connect your apps. Nothing is scanned until you allow it.
              </p>
              <button
                type="button"
                disabled={scanningApps}
                onClick={handleScanApps}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-95 disabled:opacity-60"
              >
                {scanningApps ? 'Scanning...' : 'Allow & Scan Installed Apps'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-sky-400">
                  {coreConnectors.length} core + {apps.length} Windows apps detected
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleScanApps}
                    className="inline-flex items-center gap-1 rounded-lg border border-subtle px-2.5 py-1 text-[10px] font-bold text-primary hover:border-sky-400"
                  >
                    <RefreshCw className="h-3 w-3" /> Rescan Apps
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeApps}
                    className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-[10px] font-bold text-rose-400 hover:bg-rose-500/10"
                  >
                    Revoke
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search installed apps (Chrome, Notepad, VS Code...)"
                  className="w-full rounded-xl border border-subtle bg-[color:var(--bg-surface)] py-2 pl-8 pr-3 text-[11px] text-primary outline-none focus:border-sky-400"
                />
              </div>
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {coreConnectors.map((c) => (
                  <div
                    key={c.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-primary">{c.name}</p>
                      <p className="truncate text-[10px] text-muted">{c.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleConnector({ key: c.key, enabled: !c.enabled })}
                      className={cn(
                        'shrink-0 rounded-lg px-2.5 py-1 text-[9.5px] font-bold',
                        c.enabled ? 'bg-[#00E5A0] text-[#041712]' : 'border border-subtle text-muted'
                      )}
                    >
                      {c.enabled ? 'CONNECTED' : 'OFF'}
                    </button>
                  </div>
                ))}
                {filteredApps.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-primary">
                        {a.name}{' '}
                        <span className="ml-1 rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-muted">
                          {a.category}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleConnector({ id: a.id, enabled: !a.enabled })}
                      className={cn(
                        'shrink-0 rounded-lg px-2.5 py-1 text-[9.5px] font-bold',
                        a.enabled ? 'bg-[#00E5A0] text-[#041712]' : 'border border-subtle text-muted'
                      )}
                    >
                      {a.enabled ? 'CONNECTED' : 'OFF'}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-secondary">
              Recent Voice Commands ({history.length})
            </span>
            <button
              type="button"
              onClick={clearHistory}
              className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-[10px] font-bold text-rose-400 hover:bg-rose-500/10"
            >
              Clear History
            </button>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {history.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted">No voice history yet.</p>
            ) : (
              [...history].reverse().slice(0, 80).map((h, i) => (
                <div
                  key={`${i}-${h.time}`}
                  className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between text-[9.5px] text-muted">
                    <span className={h.role === 'user' ? 'font-bold text-[#00E5A0]' : 'font-bold text-sky-400'}>
                      {h.role === 'user' ? 'YOU' : 'PULSE'} {h.lang ? `· ${h.lang}` : ''}
                    </span>
                    <span>{h.time || ''}</span>
                  </div>
                  <p className="mt-0.5 text-primary">{h.text}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: TRAIN / MEMORY (STRICTLY OWNER-ONLY) */}
      {tab === 'train' && isOwner && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-violet-400">
            <Lock className="h-3.5 w-3.5" />
            Owner-Only Global &amp; Local Training Rules
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={ruleTrigger}
              onChange={(e) => setRuleTrigger(e.target.value)}
              placeholder="Trigger phrase (e.g. open work setup)"
              className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-[11px] text-primary outline-none focus:border-violet-400"
            />
            <input
              type="text"
              value={ruleAction}
              onChange={(e) => setRuleAction(e.target.value)}
              placeholder="Expected action or response"
              className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-[11px] text-primary outline-none focus:border-violet-400"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-secondary">
              <input
                type="checkbox"
                checked={ruleGlobal}
                onChange={(e) => setRuleGlobal(e.target.checked)}
                className="accent-violet-400"
              />
              Publish Globally (Supabase `pulse_global_rules`)
            </label>
            <button
              type="button"
              onClick={handleAddRule}
              className="rounded-xl bg-violet-500 px-3.5 py-1.5 text-[11px] font-bold text-white hover:opacity-90"
            >
              Save Rule
            </button>
          </div>
          {ruleMsg && <p className="text-[10.5px] font-semibold text-[#00E5A0]">{ruleMsg}</p>}
          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="mr-1.5 rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-violet-300">
                    {r.scope}
                  </span>
                  <span className="font-semibold text-primary">
                    {r.trigger} → {r.action_or_response}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(r.id)}
                  className="shrink-0 rounded p-1 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
