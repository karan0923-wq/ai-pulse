import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  Palette,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  analyzeImageWithByok,
  BYOK_PROVIDERS,
  ByokError,
  generatePromptWithByok,
  isRateLimitError,
  loadByokConfig,
  type ByokConfig,
  type ByokProvider,
  type MasterPromptRefinement,
} from '../lib/byokClient';
import { downloadTextFile } from '../lib/csvJsonParser';
import { cn } from '../lib/format';
import {
  analyzeImageLocally,
  buildFormattedImagePrompt,
} from '../lib/imageAnalyzer';
import {
  PROMPT_EXAMPLES,
  type GeneratedPromptResult,
  type ImageAnalysisBreakdown,
  type ImagePromptFormat,
  type PromptHistoryItem,
  type PromptOptions,
  type TargetAI,
} from '../lib/promptEngine';
import { ApiSettingsModal } from './ApiSettingsModal';

const HISTORY_KEY = 'ai-pulse:prompt-history:v1';
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'];
interface StudioErrorState {
  message: string;
  isRateLimit: boolean;
}

const ONBOARDING_MESSAGE =
  'Connect your own free Gemini or Groq API key to generate accurate AI prompts. Offline guessing is disabled to keep output quality high.';
const GROQ_BACKUP_MESSAGE =
  'Switched to Groq (free & fast backup). Paste your free Groq API key below and click Save Key.';

function loadHistory(): PromptHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: PromptHistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore storage limits
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const TARGET_AI_OPTIONS: Array<{ id: TargetAI; label: string }> = [
  { id: 'universal', label: 'Universal' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'claude', label: 'Claude (XML)' },
  { id: 'gemini', label: 'Gemini 4' },
  { id: 'coding-agent', label: 'Coding Agent' },
  { id: 'image-ai', label: 'Image AI' },
];

const STYLE_OVERRIDES = [
  'auto',
  'photorealistic editorial photography',
  'cinematic film still (35mm Kodak grain)',
  'stylized 3D Octane/Blender render',
  'anime / vibrant digital illustration',
  'minimalist flat vector graphic design',
  'oil painting / fine art brushwork',
  'isometric product mockup studio shot',
];

const CAMERA_OVERRIDES = [
  'auto',
  'eye-level medium shot, 50mm lens',
  'dramatic low-angle hero shot, 24mm wide lens',
  'top-down flat lay / bird’s-eye view',
  'extreme close-up / macro shallow depth of field',
  'wide cinematic establishing shot, rule of thirds',
  'over-the-shoulder perspective',
  'portrait 85mm bokeh framing',
];

const FORMAT_OPTIONS: Array<{ id: ImagePromptFormat; label: string }> = [
  { id: 'universal', label: 'Structured' },
  { id: 'midjourney', label: 'Midjourney' },
  { id: 'flux', label: 'FLUX / Nano Banana' },
  { id: 'video', label: 'Video (Sora/Veo)' },
];

export function PromptStudio() {
  const [studioMode, setStudioMode] = useState<'text' | 'image'>('text');
  const [history, setHistory] = useState<PromptHistoryItem[]>(() => loadHistory());

  // BYOK state stored strictly in browser localStorage
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => loadByokConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialProvider, setSettingsInitialProvider] = useState<ByokProvider | null>(null);
  const [onboardingNotice, setOnboardingNotice] = useState<string | null>(null);
  const [generateCooldown, setGenerateCooldown] = useState(0);

  // Text-to-Prompt state
  const [rawText, setRawText] = useState('');
  const [options, setOptions] = useState<PromptOptions>({
    concise: false,
    stepByStep: true,
    cleanCode: true,
    outputFormat: true,
    clarifyFirst: false,
    targetAI: 'universal',
  });
  const [textResult, setTextResult] = useState<GeneratedPromptResult | null>(null);
  const [textBusy, setTextBusy] = useState(false);
  const [textError, setTextError] = useState<StudioErrorState | null>(null);
  const [refinementMode, setRefinementMode] = useState<MasterPromptRefinement>('standard');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Image-to-Prompt state
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ name: string; size: number; mime: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [subjectHint, setSubjectHint] = useState('');
  const [styleOverride, setStyleOverride] = useState('auto');
  const [cameraOverride, setCameraOverride] = useState('auto');
  const [imageFormat, setImageFormat] = useState<ImagePromptFormat>('universal');
  const [imageResult, setImageResult] = useState<ImageAnalysisBreakdown | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<StudioErrorState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasUserKey = byokConfig.apiKey.trim().length > 0;
  const activeProviderMeta = BYOK_PROVIDERS[byokConfig.provider];

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    if (generateCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setGenerateCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [generateCooldown]);

  const openApiSettings = (
    notice: string | null = null,
    targetProvider: ByokProvider | null = null
  ) => {
    setOnboardingNotice(notice);
    setSettingsInitialProvider(targetProvider);
    setSettingsOpen(true);
  };

  const handleSwitchToGroq = () => {
    openApiSettings(GROQ_BACKUP_MESSAGE, 'groq');
  };

  const copyText = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const pushHistory = (entry: Omit<PromptHistoryItem, 'id' | 'createdAt'>) => {
    const item: PromptHistoryItem = {
      ...entry,
      id: `ph-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
    };
    setHistory((prev) => [item, ...prev].slice(0, 20));
  };

  const handleGenerateText = async (overrideMode?: MasterPromptRefinement) => {
    const modeToUse = overrideMode ?? refinementMode;
    if (overrideMode) setRefinementMode(overrideMode);
    if (generateCooldown > 0) return;
    if (!hasUserKey) {
      setTextError(null);
      openApiSettings(ONBOARDING_MESSAGE);
      return;
    }
    if (!rawText.trim()) {
      setTextError({ message: 'Please enter your idea or Hinglish message first.', isRateLimit: false });
      return;
    }

    setTextError(null);
    setTextBusy(true);
    try {
      const live = await generatePromptWithByok(byokConfig, rawText, options, modeToUse);
      setTextResult(live);
      pushHistory({
        mode: 'text',
        sourceLabel: rawText.slice(0, 56),
        prompt: live.prompt,
        domain: live.domain,
        engine: 'live-byok',
      });
      // Short cooldown prevents rapid double-clicks from spamming free tier quota
      setGenerateCooldown(10);
    } catch (err) {
      const isLimit = isRateLimitError(err);
      setTextError({
        message: (err as Error).message,
        isRateLimit: isLimit,
      });
      setGenerateCooldown(
        isLimit ? (err instanceof ByokError ? err.retryAfterSeconds ?? 15 : 15) : 10
      );
    } finally {
      setTextBusy(false);
    }
  };

  const loadImageFile = useCallback((file: File) => {
    if (!ALLOWED_MIME.includes(file.type) && !file.type.startsWith('image/')) {
      setImageError({ message: 'Please upload a PNG, JPG, WebP, GIF, or BMP image.', isRateLimit: false });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setImageError({ message: 'Image exceeds 15 MB limit. Please upload a smaller image.', isRateLimit: false });
      return;
    }
    setImageError(null);
    setImageResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result));
      setImageMeta({
        name: file.name || 'pasted-image.png',
        size: file.size,
        mime: file.type || 'image/png',
      });
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadImageFile(file);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          loadImageFile(file);
          break;
        }
      }
    }
  };

  const handleAnalyzeImage = async () => {
    if (generateCooldown > 0) return;
    if (!hasUserKey) {
      setImageError(null);
      openApiSettings(ONBOARDING_MESSAGE);
      return;
    }
    if (!imageDataUrl || !imageMeta) {
      setImageError({ message: 'Please upload or drop an image first.', isRateLimit: false });
      return;
    }

    setImageError(null);
    setImageBusy(true);
    try {
      const localBase = await analyzeImageLocally(imageDataUrl, {
        subjectHint,
        styleOverride,
        cameraOverride,
        format: imageFormat,
      });
      const liveVision = await analyzeImageWithByok(
        byokConfig,
        imageDataUrl,
        imageMeta.mime,
        localBase,
        subjectHint,
        imageFormat
      );
      setImageResult(liveVision);
      pushHistory({
        mode: 'image',
        sourceLabel: imageMeta.name,
        prompt: liveVision.finalPrompt,
        domain: 'Vision Prompt',
        engine: 'live-byok',
      });
      setGenerateCooldown(10);
    } catch (err) {
      const isLimit = isRateLimitError(err);
      setImageError({
        message: (err as Error).message,
        isRateLimit: isLimit,
      });
      setGenerateCooldown(
        isLimit ? (err instanceof ByokError ? err.retryAfterSeconds ?? 15 : 15) : 10
      );
    } finally {
      setImageBusy(false);
    }
  };

  // Reformat existing live vision prompt immediately when format or overrides change
  useEffect(() => {
    if (!imageResult || imageResult.engine !== 'live-byok') return;
    setImageResult((prev) =>
      prev
        ? {
            ...prev,
            finalPrompt: buildFormattedImagePrompt(prev, imageFormat),
          }
        : prev
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFormat, styleOverride, cameraOverride]);

  const sendImagePromptToText = () => {
    if (!imageResult) return;
    setRawText(imageResult.finalPrompt);
    setOptions((prev) => ({ ...prev, targetAI: 'image-ai' }));
    setStudioMode('text');
  };

  const toggleOption = (key: keyof Omit<PromptOptions, 'targetAI'>) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="space-y-5" onPaste={studioMode === 'image' ? handlePaste : undefined}>
      {/* Header Card */}
      <div className="surface-card space-y-4 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/20 via-sky-500/20 to-emerald-500/20 text-violet-500 ring-1 ring-inset ring-violet-500/30 dark:text-violet-300">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-primary sm:text-2xl">
                AI Prompt Studio
              </h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Transform Hinglish or rough ideas into high-impact English prompts, and reverse-engineer any image into a structured visual prompt — powered directly by your own API key.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* API Settings (BYOK) Button */}
            <button
              type="button"
              onClick={() => openApiSettings(null)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                hasUserKey
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/12 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
              )}
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>API Settings</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                  hasUserKey
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                )}
              >
                {hasUserKey ? activeProviderMeta.label.replace('Google ', '') : 'Add Key'}
              </span>
            </button>

            {/* Studio Mode Switcher */}
            <div className="flex rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setStudioMode('text')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition',
                  studioMode === 'text'
                    ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                    : 'text-muted hover:text-primary'
                )}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Text → Prompt
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('image')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition',
                  studioMode === 'image'
                    ? 'bg-violet-500/15 text-violet-700 ring-1 ring-inset ring-violet-500/30 dark:text-violet-300'
                    : 'text-muted hover:text-primary'
                )}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Image → Prompt
              </button>
            </div>
          </div>
        </div>

        {/* First-time BYOK subtle tip strip */}
        {!hasUserKey && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/70 px-3.5 py-2.5 text-xs">
            <span className="text-secondary">
              <strong className="text-primary">API Key Required (BYOK):</strong> Connect your own free Gemini or Groq API key to generate accurate AI prompts. Offline guessing is disabled to keep output quality high.
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Free Gemini Key
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => openApiSettings(ONBOARDING_MESSAGE)}
                className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Open API Settings →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODE 1: TEXT-TO-PROMPT */}
      {studioMode === 'text' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Input Panel */}
          <div className="surface-card flex flex-col gap-4 rounded-2xl p-5">
            <div>
              <label
                htmlFor="prompt-studio-input"
                className="font-display text-sm font-bold text-primary"
              >
                What do you want to create?
              </label>
              <p className="mt-0.5 text-xs text-muted">
                Write your rough idea in any language — we&rsquo;ll craft a polished, ready-to-use prompt.
              </p>
              <textarea
                id="prompt-studio-input"
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="e.g., A cinematic 9:16 mystery reel intro, a dark-mode SaaS landing page, or a Python script..."
                className="mt-2.5 w-full rounded-2xl border border-subtle bg-[color:var(--bg-elevated)] p-3.5 text-sm leading-relaxed text-primary placeholder:text-slate-400/50 transition focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            {/* One-click Hinglish/English Examples */}
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => setRawText(ex.text)}
                  className="rounded-full border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-secondary transition hover:border-sky-500/40 hover:text-primary"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {/* Target AI */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Target AI Format
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TARGET_AI_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setOptions({ ...options, targetAI: t.id });
                    }}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                      options.targetAI === t.id
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Refinement Toggles */}
            <div className="space-y-2 border-t border-subtle pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Refinement Toggles
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { key: 'concise', label: 'Make it more concise' },
                    { key: 'stepByStep', label: 'Add step-by-step instructions' },
                    { key: 'cleanCode', label: 'Focus on clean code' },
                    { key: 'outputFormat', label: 'Include output format' },
                    { key: 'clarifyFirst', label: 'Ask clarifying questions first' },
                  ] as const
                ).map((item) => {
                  const active = options[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="switch"
                      aria-checked={active}
                      onClick={() => toggleOption(item.key)}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition',
                        active
                          ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                      )}
                    >
                      <span>{item.label}</span>
                      <span
                        className={cn(
                          'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition',
                          active ? 'bg-emerald-500' : 'bg-slate-500/40'
                        )}
                      >
                        <span
                          className={cn(
                            'inline-block h-3 w-3 transform rounded-full bg-white shadow transition',
                            active ? 'translate-x-3.5' : 'translate-x-0.5'
                          )}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {textError && (
              <div
                className={cn(
                  'space-y-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
                  textError.isRateLimit
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                )}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      textError.isRateLimit ? 'text-amber-500' : 'text-rose-500'
                    )}
                  />
                  <span className="leading-relaxed">{textError.message}</span>
                </div>
                {textError.isRateLimit && byokConfig.provider !== 'groq' && (
                  <button
                    type="button"
                    onClick={handleSwitchToGroq}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Switch to Groq
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={textBusy || generateCooldown > 0}
                onClick={() => void handleGenerateText()}
                className={cn(
                  'inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md transition disabled:cursor-not-allowed disabled:opacity-60',
                  hasUserKey
                    ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-slate-950 shadow-sky-500/20 hover:brightness-110'
                    : 'border border-amber-500/45 bg-amber-500/15 text-amber-700 shadow-amber-500/10 hover:bg-amber-500/25 dark:text-amber-200'
                )}
              >
                {generateCooldown > 0 && !textBusy ? (
                  <Clock className="h-4 w-4" />
                ) : !hasUserKey ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {textBusy
                  ? 'Generating Prompt…'
                  : generateCooldown > 0
                  ? `Wait ${generateCooldown}s (Cooldown)`
                  : hasUserKey
                  ? 'Generate Prompt'
                  : 'Connect API Key to Generate Prompt'}
              </button>
              {!hasUserKey && (
                <p className="text-center text-[11px] text-muted">
                  Offline template guessing is disabled — connect a free Gemini or Groq key above.
                </p>
              )}
            </div>
          </div>

          {/* Output Panel */}
          <div className="surface-card flex flex-col justify-between gap-4 rounded-2xl p-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-primary">
                    Master Prompt Output
                  </h3>
                  <p className="text-[11px] text-muted">
                    Role, Objective, Step-by-Step, Constraints, Output Format &amp; Quality Check.
                  </p>
                </div>

                {textResult && (
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                        textResult.engine === 'live-byok'
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      )}
                    >
                      {textResult.engine === 'live-byok'
                        ? textResult.providerLabel ?? 'BYOK Live'
                        : 'Offline Template'}
                    </span>
                    <span className="rounded-md bg-[color:var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] text-muted">
                      ~{textResult.estimatedTokens} tokens
                    </span>
                  </div>
                )}
              </div>

              {textResult && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1 text-secondary">
                    Domain: <strong className="text-primary">{textResult.domain}</strong>
                  </span>
                  <span className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1 text-secondary">
                    Intent: <strong className="text-primary">{textResult.translatedIntent}</strong>
                  </span>
                </div>
              )}

              {textResult?.fallbackNotice && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  {textResult.fallbackNotice}
                </div>
              )}

              {/* Quick Master Prompt Refine Toggles */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Depth:
                </span>
                {(
                  [
                    { id: 'standard', label: 'Standard' },
                    { id: 'shorter', label: 'Make Shorter' },
                    { id: 'detailed', label: 'Make More Detailed' },
                  ] as const
                ).map((item) => {
                  const active = refinementMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={textBusy}
                      onClick={() => {
                        setRefinementMode(item.id);
                        if (textResult && rawText.trim() && hasUserKey && generateCooldown === 0) {
                          void handleGenerateText(item.id);
                        }
                      }}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
                        active
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <pre className="max-h-[420px] min-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-subtle bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {textResult?.prompt ??
                  (hasUserKey
                    ? 'Enter your idea and click "Generate Prompt" to craft a polished English prompt with your connected API key.'
                    : 'Connect your own free Gemini or Groq API key in API Settings to generate accurate AI prompts. Offline guessing is disabled to keep output quality high.')}
              </pre>
            </div>

            {textResult && (
              <div className="flex flex-wrap items-center gap-2 border-t border-subtle pt-3.5">
                <button
                  type="button"
                  onClick={() => copyText(textResult.prompt, 'text-main')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-400"
                >
                  {copiedKey === 'text-main' ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Master Prompt
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile('ai-pulse-prompt.md', textResult.prompt, 'text/markdown')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-primary hover:border-strong"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save .md
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: IMAGE-TO-PROMPT VISION STUDIO */}
      {studioMode === 'image' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Upload & Options */}
          <div className="surface-card flex flex-col gap-4 rounded-2xl p-5">
            <div>
              <h3 className="font-display text-sm font-bold text-primary">
                Upload Reference Image
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Drag &amp; drop PNG, JPG, WebP, GIF, or BMP — or press <kbd className="rounded border border-subtle px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd> to paste.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-4 text-center transition',
                isDragging
                  ? 'border-violet-400 bg-violet-500/10'
                  : 'border-subtle bg-[color:var(--bg-elevated)]/60 hover:border-sky-500/50 hover:bg-[color:var(--bg-elevated)]'
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadImageFile(file);
                }}
              />

              {imageDataUrl ? (
                <div className="flex w-full flex-col items-center gap-3">
                  <img
                    src={imageDataUrl}
                    alt="Uploaded reference preview"
                    className="max-h-60 w-auto rounded-xl border border-subtle object-contain shadow-lg"
                  />
                  {imageMeta && (
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-secondary">
                      <span className="font-medium text-primary">{imageMeta.name}</span>
                      <span>· {formatBytes(imageMeta.size)}</span>
                      {imageResult && (
                        <span className="font-mono">
                          · {imageResult.dimensions} ({imageResult.aspectRatio})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setImageDataUrl(null);
                          setImageMeta(null);
                          setImageResult(null);
                        }}
                        className="rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-500"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 py-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-primary">
                    Drop an image here or click to browse
                  </p>
                  <p className="text-xs text-muted">
                    PNG, JPG, JPEG, WebP, GIF, BMP · Up to 15 MB
                  </p>
                </div>
              )}
            </div>

            {/* Subject Hint + Overrides */}
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-secondary">
                Subject / Scene Hint <span className="font-normal text-muted">(optional)</span>
              </span>
              <input
                type="text"
                value={subjectHint}
                onChange={(e) => setSubjectHint(e.target.value)}
                placeholder='e.g., "a neon-lit sports car on a rainy Tokyo street"'
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary placeholder:text-muted focus:border-violet-500/60 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold text-secondary">Art Style</span>
                <select
                  value={styleOverride}
                  onChange={(e) => setStyleOverride(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary focus:border-violet-500/60 focus:outline-none"
                >
                  {STYLE_OVERRIDES.map((s) => (
                    <option key={s} value={s}>
                      {s === 'auto' ? 'Auto-detect from image' : s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-secondary">Camera Angle</span>
                <select
                  value={cameraOverride}
                  onChange={(e) => setCameraOverride(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-primary focus:border-violet-500/60 focus:outline-none"
                >
                  {CAMERA_OVERRIDES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'auto' ? 'Auto-estimate from frame' : c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Prompt Format */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Output Prompt Format
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FORMAT_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setImageFormat(f.id)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                      imageFormat === f.id
                        ? 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {imageError && (
              <div
                className={cn(
                  'space-y-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
                  imageError.isRateLimit
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                )}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      imageError.isRateLimit ? 'text-amber-500' : 'text-rose-500'
                    )}
                  />
                  <span className="leading-relaxed">
                    {imageError.message}
                    {imageError.isRateLimit && byokConfig.provider !== 'groq' && (
                      <span className="block pt-0.5 text-[10.5px] opacity-80">
                        (Groq is a fast free backup for Text → Prompt; wait a moment before retrying vision calls.)
                      </span>
                    )}
                  </span>
                </div>
                {imageError.isRateLimit && byokConfig.provider !== 'groq' && (
                  <button
                    type="button"
                    onClick={handleSwitchToGroq}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-200"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Switch to Groq
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={(hasUserKey && !imageDataUrl) || imageBusy || generateCooldown > 0}
                onClick={() => void handleAnalyzeImage()}
                className={cn(
                  'inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md transition disabled:cursor-not-allowed disabled:opacity-50',
                  hasUserKey
                    ? 'bg-gradient-to-r from-violet-500 to-sky-500 text-white shadow-violet-500/20 hover:brightness-110'
                    : 'border border-amber-500/45 bg-amber-500/15 text-amber-700 shadow-amber-500/10 hover:bg-amber-500/25 dark:text-amber-200'
                )}
              >
                {generateCooldown > 0 && !imageBusy ? (
                  <Clock className="h-4 w-4" />
                ) : !hasUserKey ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                {imageBusy
                  ? 'Analyzing Image…'
                  : generateCooldown > 0
                  ? `Wait ${generateCooldown}s (Cooldown)`
                  : hasUserKey
                  ? 'Analyze Image & Build Prompt'
                  : 'Connect API Key to Analyze Image'}
              </button>
              {!hasUserKey && (
                <p className="text-center text-[11px] text-muted">
                  Offline image guessing is disabled — connect a Gemini or vision-capable key first.
                </p>
              )}
            </div>
          </div>

          {/* Analysis Results */}
          <div className="surface-card flex flex-col justify-between gap-4 rounded-2xl p-5">
            {imageResult ? (
              <>
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-primary">
                        Vision Analysis &amp; Recreation Prompt
                      </h3>
                      <p className="text-[11px] text-muted">
                        {imageResult.engine === 'live-byok'
                          ? `Deep multimodal analysis via ${imageResult.providerLabel ?? 'your API key'}.`
                          : 'Real pixel-level lighting, palette, contrast & composition metrics. Add a Gemini key for automatic object recognition.'}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                        imageResult.engine === 'live-byok'
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300'
                      )}
                    >
                      {imageResult.engine === 'live-byok'
                        ? imageResult.providerLabel ?? 'BYOK Vision'
                        : 'Local Canvas'}
                    </span>
                  </div>

                  {/* Dominant Color Palette */}
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <Palette className="h-3.5 w-3.5" />
                      Color Palette (click hex to copy)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {imageResult.palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => copyText(hex, `hex-${hex}`)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2 py-1 font-mono text-[11px] text-primary hover:border-sky-500/50"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded border border-white/20"
                            style={{ backgroundColor: hex }}
                          />
                          {copiedKey === `hex-${hex}` ? 'Copied!' : hex}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Breakdown Grid */}
                  <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    {[
                      { label: 'Subject', value: imageResult.subject },
                      { label: 'Art Style', value: imageResult.artStyle },
                      { label: 'Lighting', value: imageResult.lighting },
                      { label: 'Composition', value: imageResult.composition },
                      { label: 'Camera Angle', value: imageResult.cameraAngle },
                      { label: 'Mood & Atmosphere', value: imageResult.mood },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/70 p-3"
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                          {row.label}
                        </p>
                        <p className="mt-1 leading-relaxed text-primary">{row.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Final Prompt */}
                  {imageResult.fallbackNotice && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                      {imageResult.fallbackNotice}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Ready-to-Use Prompt
                    </p>
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-subtle bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                      {imageResult.finalPrompt}
                    </pre>
                  </div>

                  {/* Negative Prompt */}
                  <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/50 px-3 py-2 text-[11px]">
                    <span className="font-semibold text-muted">Negative / Avoid: </span>
                    <span className="text-secondary">{imageResult.negativePrompt}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-subtle pt-3.5">
                  <button
                    type="button"
                    onClick={() => copyText(imageResult.finalPrompt, 'img-main')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400"
                  >
                    {copiedKey === 'img-main' ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy Prompt
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={sendImagePromptToText}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-primary hover:border-sky-500/40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Refine in Text → Prompt
                  </button>
                </div>
              </>
            ) : (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-subtle bg-[color:var(--bg-elevated)]/30 p-6 text-center">
                <ImageIcon className="h-10 w-10 text-muted opacity-50" />
                <p className="mt-3 font-display text-sm font-bold text-primary">
                  Your Vision Prompt Appears Here
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted">
                  Upload any screenshot, photo, artwork, or UI mockup and click <strong>Analyze Image &amp; Build Prompt</strong> to extract palette, lighting, style, composition, and camera angle.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Prompt History */}
      {history.length > 0 && (
        <div className="surface-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-primary">
              <Clock className="h-4 w-4 text-sky-500" />
              Recent Prompts ({history.length})
            </h3>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-xs font-medium text-rose-500 hover:underline"
            >
              Clear history
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-bold uppercase',
                        item.mode === 'image'
                          ? 'bg-violet-500/15 text-violet-400'
                          : 'bg-sky-500/15 text-sky-400'
                      )}
                    >
                      {item.mode === 'image' ? 'Image' : 'Text'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                      title="Delete prompt"
                      className="text-muted hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 truncate font-semibold text-primary">{item.sourceLabel}</p>
                  <p className="mt-1 line-clamp-2 font-mono text-[10.5px] text-secondary">
                    {item.prompt}
                  </p>
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-subtle pt-2">
                  <span className="text-[10px] text-muted">{item.domain}</span>
                  <button
                    type="button"
                    onClick={() => copyText(item.prompt, `hist-${item.id}`)}
                    className="font-semibold text-sky-500 hover:underline"
                  >
                    {copiedKey === `hist-${item.id}` ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BYOK API Settings Modal */}
      <ApiSettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setOnboardingNotice(null);
          setSettingsInitialProvider(null);
        }}
        config={byokConfig}
        onConfigSaved={(next) => {
          setByokConfig(next);
          if (next.apiKey.trim()) {
            setOnboardingNotice(null);
            setGenerateCooldown(0);
            setTextError(null);
            setImageError(null);
          }
        }}
        onboardingNotice={onboardingNotice}
        initialProvider={settingsInitialProvider}
      />
    </section>
  );
}
