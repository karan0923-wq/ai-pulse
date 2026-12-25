import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  BYOK_PROVIDERS,
  ByokError,
  clearByokKey,
  fetchAvailableModels,
  loadCachedConnectionStatus,
  loadCachedModels,
  saveByokConfig,
  testByokConnection,
  type ByokConfig,
  type ByokProvider,
  type CachedConnectionStatus,
  type FetchedModelOption,
} from '../lib/byokClient';
import { cn } from '../lib/format';
import type { ThreatIntelConfig } from '../lib/threatIntelClient';
import { ApiKeyGuideAccordion } from './ApiKeyGuideAccordion';
import { ThreatIntelApiPanel } from './ThreatIntelApiPanel';

export type ApiSettingsSection = 'prompt' | 'threat-intel';

interface ApiSettingsModalProps {
  open: boolean;
  onClose: () => void;
  config: ByokConfig;
  onConfigSaved: (config: ByokConfig) => void;
  onboardingNotice?: string | null;
  initialProvider?: ByokProvider | null;
  initialSection?: ApiSettingsSection;
  onThreatIntelConfigChange?: (config: ThreatIntelConfig) => void;
}

const PROVIDER_ORDER: ByokProvider[] = ['gemini', 'groq', 'openai-compatible'];

interface ModalTestState {
  ok: boolean;
  message: string;
  cached?: boolean;
  checkedAt?: string;
  isRateLimit?: boolean;
}

function formatCheckedAt(iso?: string): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso);
    return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ApiSettingsModal({
  open,
  onClose,
  config,
  onConfigSaved,
  onboardingNotice,
  initialProvider = null,
  initialSection = 'prompt',
  onThreatIntelConfigChange,
}: ApiSettingsModalProps) {
  const [activeSection, setActiveSection] = useState<ApiSettingsSection>(initialSection);
  const [provider, setProvider] = useState<ByokProvider>(config.provider);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [model, setModel] = useState(config.model);
  const [showKey, setShowKey] = useState(false);

  const [fetchedModels, setFetchedModels] = useState<FetchedModelOption[]>(() =>
    loadCachedModels(config.provider)
  );
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchError, setFetchError] = useState<{ message: string; isRateLimit: boolean } | null>(
    null
  );
  const [manualModelEntry, setManualModelEntry] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ModalTestState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  // Sync draft state only when the modal transitions from closed -> open
  // so Save / Remove / Fetch confirmation banners remain visible.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const targetProvider =
        initialProvider && initialProvider in BYOK_PROVIDERS ? initialProvider : config.provider;
      const switchingProvider = targetProvider !== config.provider;
      const meta = BYOK_PROVIDERS[targetProvider];

      const nextDraft: ByokConfig = {
        provider: targetProvider,
        apiKey: switchingProvider ? '' : config.apiKey,
        baseUrl: switchingProvider ? meta.defaultBaseUrl : config.baseUrl,
        model: switchingProvider ? meta.defaultModel : config.model,
      };

      setProvider(nextDraft.provider);
      setActiveSection(initialSection);
      setApiKey(nextDraft.apiKey);
      setBaseUrl(nextDraft.baseUrl);
      setModel(nextDraft.model);
      setFetchedModels(loadCachedModels(nextDraft.provider));
      setManualModelEntry(false);
      setFetchError(null);
      setShowKey(false);
      setStatusMessage(null);
      setCooldownLeft(0);

      // Restore cached connection status so users don't have to re-test every time
      const cached: CachedConnectionStatus | null = loadCachedConnectionStatus(nextDraft);
      setTestResult(
        cached
          ? {
              ok: true,
              message: cached.message,
              cached: true,
              checkedAt: cached.checkedAt,
            }
          : null
      );
    }
    wasOpenRef.current = open;
  }, [open, config, initialProvider, initialSection]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const meta = BYOK_PROVIDERS[provider];

  const handleSelectProvider = (next: ByokProvider, fromBackupHint = false) => {
    const nextMeta = BYOK_PROVIDERS[next];
    const nextKey = next === config.provider ? config.apiKey : '';
    const nextBase = next === config.provider ? config.baseUrl : nextMeta.defaultBaseUrl;
    const nextModel = next === config.provider ? config.model : nextMeta.defaultModel;

    setProvider(next);
    setApiKey(nextKey);
    setBaseUrl(nextBase);
    setModel(nextModel);
    setFetchedModels(loadCachedModels(next));
    setManualModelEntry(false);
    setFetchError(null);
    setCooldownLeft(0);
    setStatusMessage(
      fromBackupHint
        ? 'Switched to Groq (free & fast backup). Paste your free Groq API key and click Save Key.'
        : null
    );

    const cached = loadCachedConnectionStatus({
      provider: next,
      apiKey: nextKey,
      baseUrl: nextBase,
      model: nextModel,
    });
    setTestResult(
      cached
        ? {
            ok: true,
            message: cached.message,
            cached: true,
            checkedAt: cached.checkedAt,
          }
        : null
    );
  };

  const handleFetchModels = async () => {
    if (cooldownLeft > 0) return;
    setFetchingModels(true);
    setFetchError(null);
    setStatusMessage(null);
    setTestResult(null);
    try {
      const list = await fetchAvailableModels({ provider, apiKey, baseUrl, model });
      setFetchedModels(list);
      setManualModelEntry(false);
      if (!list.some((item) => item.id === model)) {
        setModel(list[0].id);
      }
      setStatusMessage(
        `Loaded ${list.length} active ${meta.label} model${list.length === 1 ? '' : 's'}.`
      );
    } catch (err) {
      const isLimit = err instanceof ByokError && err.code === 'rate_limit';
      setFetchError({
        message: (err as Error).message,
        isRateLimit: isLimit,
      });
      if (isLimit) {
        setCooldownLeft(err instanceof ByokError ? err.retryAfterSeconds ?? 15 : 15);
      }
    } finally {
      setFetchingModels(false);
    }
  };

  const handleTest = async () => {
    if (cooldownLeft > 0) return;
    setTesting(true);
    setTestResult(null);
    setFetchError(null);
    setStatusMessage(null);
    try {
      const res = await testByokConnection({ provider, apiKey, baseUrl, model });
      if (res.ok) {
        setFetchedModels(res.models);
        setManualModelEntry(false);
        if (res.models.length > 0 && !res.models.some((m) => m.id === model)) {
          setModel(res.models[0].id);
        }
        setTestResult({
          ok: true,
          message: res.message,
          cached: false,
          checkedAt: res.status.checkedAt,
        });
        // Short cooldown prevents accidental spam clicks on quota-checked endpoints
        setCooldownLeft(10);
      } else {
        const isLimit = res.code === 'rate_limit';
        setTestResult({
          ok: false,
          message: res.error,
          isRateLimit: isLimit,
        });
        setCooldownLeft(isLimit ? res.retryAfterSeconds ?? 15 : 10);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const next: ByokConfig = {
      provider,
      apiKey: apiKey.trim(),
      baseUrl: baseUrl.trim() || meta.defaultBaseUrl,
      model: model.trim() || meta.defaultModel,
    };
    saveByokConfig(next);
    onConfigSaved(next);
    setStatusMessage(
      next.apiKey
        ? `Saved ${meta.label} key locally in your browser (model: ${next.model}).`
        : 'Key cleared. Add a key anytime to generate prompts.'
    );
  };

  const handleClear = () => {
    clearByokKey();
    const cleared: ByokConfig = {
      provider,
      apiKey: '',
      baseUrl: baseUrl.trim() || meta.defaultBaseUrl,
      model: model.trim() || meta.defaultModel,
    };
    setApiKey('');
    setTestResult(null);
    setFetchError(null);
    setCooldownLeft(0);
    onConfigSaved(cleared);
    setStatusMessage('API key removed from this browser.');
  };

  const showDropdown = fetchedModels.length > 0 && !manualModelEntry;
  const actionsCoolingDown = cooldownLeft > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="API Settings"
    >
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-fade-up relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-primary">
                API Settings (BYOK)
              </h2>
              <p className="text-xs text-muted">
                Bring Your Own Key — direct browser-to-API, zero backend storage.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API Settings"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex gap-1.5 border-b border-subtle bg-[color:var(--bg-elevated)]/45 px-6 py-2">
          <button
            type="button"
            onClick={() => setActiveSection('prompt')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              activeSection === 'prompt'
                ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/35 dark:text-sky-300'
                : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
            )}
          >
            Prompt Studio APIs
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('threat-intel')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              activeSection === 'threat-intel'
                ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/35 dark:text-emerald-300'
                : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Threat Intel APIs
          </button>
        </div>

        {/* Body */}
        {activeSection === 'threat-intel' ? (
          <>
            <div className="flex-1 overflow-y-auto p-6">
              <ThreatIntelApiPanel onConfigChange={onThreatIntelConfigChange} />
            </div>
            <div className="flex items-center justify-end border-t border-subtle bg-[color:var(--bg-elevated)]/50 px-6 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-400"
              >
                Done
              </button>
            </div>
          </>
        ) : (
        <>
        <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
          {/* First-time Onboarding Banner */}
          {onboardingNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-3 text-sky-800 dark:text-sky-200">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
              <p className="font-medium leading-relaxed">{onboardingNotice}</p>
            </div>
          )}

          {/* Security / Privacy Guarantee */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3.5 py-2.5 text-primary">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <p className="text-[11px] leading-relaxed text-secondary">
              Keys stay <strong className="text-primary">strictly in your browser</strong> (<code className="text-primary">localStorage</code>). Connection checks use the lightweight <code className="text-primary">/models</code> GET endpoint (0 generation quota used), and requests auto-fallback across active lighter models on <code className="text-primary">429</code> / <code className="text-primary">503</code> errors.
            </p>
          </div>

          {/* Provider Selector */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Provider
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {PROVIDER_ORDER.map((id) => {
                const active = provider === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectProvider(id)}
                    className={cn(
                      'rounded-xl border px-2.5 py-2 text-center text-[11px] font-semibold transition',
                      active
                        ? 'border-sky-500/55 bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/25 dark:text-sky-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                    )}
                  >
                    {BYOK_PROVIDERS[id].label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted">{meta.note}</p>
          </div>

          {/* Masked API Key Input */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="byok-key-input" className="font-semibold text-secondary">
                {meta.label} API Key
              </label>
              <a
                href={meta.helpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                {meta.helpLabel}
                <ExternalLink className="sr-only h-3 w-3" />
              </a>
            </div>
            <div className="relative">
              <input
                id="byok-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  const nextKey = e.target.value;
                  setApiKey(nextKey);
                  setFetchError(null);
                  setStatusMessage(null);
                  const cached = loadCachedConnectionStatus({
                    provider,
                    apiKey: nextKey,
                    baseUrl,
                    model,
                  });
                  setTestResult(
                    cached
                      ? {
                          ok: true,
                          message: cached.message,
                          cached: true,
                          checkedAt: cached.checkedAt,
                        }
                      : null
                  );
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder={`Paste your ${meta.label} key (${meta.keyPlaceholder})`}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-2.5 pl-3.5 pr-11 font-mono text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                title={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {provider === 'gemini' && (
              <p className="text-[10.5px] text-muted">
                Tip: In Google AI Studio, restrict your key to your deployed domain when hosting publicly.
              </p>
            )}
            <ApiKeyGuideAccordion compact />
          </div>

          {/* Model Name + Fetch Available Models Button */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="byok-model-input" className="font-semibold text-secondary">
                Model Name
              </label>
              <div className="flex items-center gap-2">
                {fetchedModels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setManualModelEntry((v) => !v)}
                    className="text-[10.5px] font-medium text-muted hover:text-primary hover:underline"
                  >
                    {manualModelEntry ? 'Show dropdown' : 'Type custom'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={fetchingModels || actionsCoolingDown || !apiKey.trim()}
                  onClick={() => void handleFetchModels()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-45 dark:text-sky-300"
                >
                  <RefreshCw className={cn('h-3 w-3', fetchingModels && 'animate-spin')} />
                  {fetchingModels
                    ? 'Fetching…'
                    : actionsCoolingDown
                    ? `Wait ${cooldownLeft}s`
                    : 'Fetch Available Models'}
                </button>
              </div>
            </div>

            {showDropdown ? (
              <select
                id="byok-model-input"
                value={
                  fetchedModels.some((m) => m.id === model) ? model : fetchedModels[0].id
                }
                onChange={(e) => {
                  setModel(e.target.value);
                }}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 font-mono text-xs text-primary focus:border-sky-500/60 focus:outline-none"
              >
                {fetchedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="byok-model-input"
                type="text"
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                }}
                placeholder={meta.defaultModel}
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 font-mono text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
              />
            )}

            {fetchError && (
              <div
                className={cn(
                  'space-y-2 rounded-lg border px-2.5 py-2 text-[11px]',
                  fetchError.isRateLimit
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                )}
              >
                <p className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{fetchError.message}</span>
                </p>
                {fetchError.isRateLimit && provider !== 'groq' && (
                  <button
                    type="button"
                    onClick={() => handleSelectProvider('groq', true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200"
                  >
                    <Zap className="h-3 w-3" />
                    Switch to Groq
                  </button>
                )}
              </div>
            )}
          </div>

          {/* API Base URL */}
          <label className="block space-y-1">
            <span className="font-semibold text-secondary">API Base URL</span>
            <input
              type="url"
              value={baseUrl}
              disabled={provider !== 'openai-compatible'}
              onChange={(e) => {
                const nextBase = e.target.value;
                setBaseUrl(nextBase);
                const cached = loadCachedConnectionStatus({
                  provider,
                  apiKey,
                  baseUrl: nextBase,
                  model,
                });
                setTestResult(
                  cached
                    ? {
                        ok: true,
                        message: cached.message,
                        cached: true,
                        checkedAt: cached.checkedAt,
                      }
                    : null
                );
              }}
              placeholder={meta.defaultBaseUrl}
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 font-mono text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none disabled:opacity-65"
            />
          </label>

          {/* Test Connection Feedback Badge (live or cached from localStorage) */}
          {testResult && (
            <div
              className={cn(
                'space-y-2 rounded-xl border px-3.5 py-2.5 text-xs',
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : testResult.isRateLimit
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                  : 'border-rose-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-300'
              )}
            >
              <div className="flex items-start gap-2">
                {testResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      testResult.isRateLimit ? 'text-amber-500' : 'text-rose-500'
                    )}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">
                      {testResult.ok
                        ? testResult.cached
                          ? 'Connected (cached)'
                          : 'Connected'
                        : testResult.isRateLimit
                        ? 'Rate Limit Reached (429)'
                        : 'Connection Failed'}
                    </span>
                    {testResult.ok && testResult.checkedAt && (
                      <span className="text-[10px] opacity-80">
                        Verified {formatCheckedAt(testResult.checkedAt)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 break-words text-[11px] opacity-90">
                    {testResult.message}
                  </p>
                </div>
              </div>
              {!testResult.ok && testResult.isRateLimit && provider !== 'groq' && (
                <button
                  type="button"
                  onClick={() => handleSelectProvider('groq', true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Switch to Groq
                </button>
              )}
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2 text-[11px] font-medium text-sky-700 dark:text-sky-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {statusMessage}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-[color:var(--bg-elevated)]/50 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing || actionsCoolingDown || !apiKey.trim()}
              onClick={() => void handleTest()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-2 text-xs font-semibold text-primary transition hover:border-sky-500/45 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : actionsCoolingDown ? (
                <Clock className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
              {testing
                ? 'Testing…'
                : actionsCoolingDown
                ? `Cooldown ${cooldownLeft}s`
                : 'Test Connection'}
            </button>

            <button
              type="button"
              disabled={!apiKey.trim() && !config.apiKey}
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove / Clear Key
            </button>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-400"
          >
            Save Key
          </button>
        </div>
        </>
        )}
      </div>
    </div>
  );
}
