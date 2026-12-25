import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Laptop,
  ShieldCheck,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import { cn } from '../lib/format';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface NetworkInfo {
  host: string;
  port: number;
  lanExposed: boolean;
  localUrl: string;
  lanUrls: string[];
}

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onTriggerInstall: () => Promise<void>;
  isInstalled: boolean;
  isLiveServer: boolean;
}

export function InstallAppModal({
  open,
  onClose,
  installPrompt,
  onTriggerInstall,
  isInstalled,
  isLiveServer,
}: InstallAppModalProps) {
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNetInfo({
      host: window.location.hostname || 'localhost',
      port: Number(window.location.port) || (window.location.protocol === 'https:' ? 443 : 80),
      lanExposed: window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost',
      localUrl: window.location.origin,
      lanUrls: [window.location.origin],
    });
  }, [open, isLiveServer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedUrl(val);
    setTimeout(() => setCopiedUrl(null), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-fade-up relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-subtle px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="AI Pulse App Icon"
              className="h-11 w-11 rounded-xl border border-subtle shadow-md"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <h2 className="font-display text-lg font-bold text-primary">
                Install / Download AI Pulse
              </h2>
              <p className="text-xs text-muted">
                Private personal app for your laptop and phone — no store or account needed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install modal"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Privacy Callout */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-4 py-3 text-xs text-primary">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <p className="leading-relaxed">
              <strong className="font-semibold">100% private — only for you.</strong> Everything runs locally on your laptop/device with zero cloud accounts, zero ads, and zero tracking. Default access is locked to <code className="text-primary">127.0.0.1</code> (this laptop only) unless you start Wi-Fi phone sharing.
            </p>
          </div>

          {/* Native One-Click Install (when Chrome/Edge exposes prompt) */}
          {isInstalled ? (
            <div className="flex items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-3 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Check className="h-4 w-4" />
              AI Pulse is already installed on this device!
            </div>
          ) : installPrompt ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4">
              <div>
                <p className="font-display text-sm font-bold text-primary">
                  One-Click App Install Ready
                </p>
                <p className="text-xs text-secondary">
                  Adds AI Pulse to your Desktop, Start Menu / Dock, or Home Screen with offline caching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onTriggerInstall()}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-sky-500/20 transition hover:bg-sky-400"
              >
                <Download className="h-4 w-4" />
                Install App Now
              </button>
            </div>
          ) : null}

          {/* Recommended: Laptop-Only Always-Live Setup */}
          <div className="rounded-2xl border border-sky-500/40 bg-sky-500/[0.08] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-primary">
                <Laptop className="h-4 w-4 text-sky-500" />
                Best for Laptop-Only &amp; Always Live
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Recommended
              </span>
            </div>
            <p className="mt-1.5 text-secondary leading-relaxed">
              Run <code className="text-primary">Setup-Laptop-Always-Live.bat</code> once inside the project folder. It keeps AI Pulse locked to <code className="text-primary">127.0.0.1</code> (your laptop only), silently auto-starts background live syncing at Windows login, and puts an <strong>AI Pulse</strong> app icon on your Desktop.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] text-muted">
              <span>• Stop anytime: <code className="text-secondary">Stop-AI-Pulse.bat</code></span>
              <span>• Undo auto-start: <code className="text-secondary">Remove-Laptop-AutoStart.bat</code></span>
            </div>
          </div>

          {/* Download Standalone Single-File Copy */}
          <div className="surface-elevated rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-primary">
                  Download Offline Snapshot (Optional Backup)
                </h3>
                <p className="mt-0.5 text-xs text-secondary">
                  Saves a single <code className="text-primary">AI-Pulse-Offline.html</code> file with all styles, charts, and 24 AI lab logos baked in. Live updates still sync directly from the internet whenever you are online.
                </p>
              </div>
              <a
                href="./AI-Pulse-Offline.html"
                download="AI-Pulse-Offline.html"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <Download className="h-4 w-4" />
                Download Offline App
              </a>
            </div>
          </div>

          {/* Device Install Steps */}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Laptop */}
            <div className="surface-elevated rounded-2xl p-4 text-xs">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-primary">
                <Laptop className="h-4 w-4 text-sky-500" />
                Windows / Mac Laptop
              </div>
              <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-secondary leading-relaxed">
                <li>
                  Open <code className="text-primary">http://127.0.0.1:4173</code> in Chrome or Edge.
                </li>
                <li>
                  Click the <strong>Install</strong> icon inside the address bar (or menu → <em>Save and share → Install AI Pulse</em>).
                </li>
                <li>
                  To launch anytime on Windows with live auto-sync, double-click{' '}
                  <code className="text-primary">Start-AI-Pulse.bat</code> inside the project folder.
                </li>
              </ol>
            </div>

            {/* Phone */}
            <div className="surface-elevated rounded-2xl p-4 text-xs">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-primary">
                <Smartphone className="h-4 w-4 text-emerald-500" />
                iPhone &amp; Android Phone
              </div>
              <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-secondary leading-relaxed">
                <li>
                  Run <code className="text-primary">Start-AI-Pulse-Phone.bat</code> (or{' '}
                  <code className="text-primary">npm run start:phone</code>) while on your home Wi-Fi.
                </li>
                <li>
                  <strong>iPhone (Safari):</strong> Open your Wi-Fi URL → tap <strong>Share</strong> →{' '}
                  <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  <strong>Android (Chrome):</strong> Open your Wi-Fi URL → tap <strong>⋮</strong> →{' '}
                  <strong>Add to Home screen</strong>.
                </li>
              </ol>
            </div>
          </div>

          {/* Private Wi-Fi Status */}
          {isLiveServer && (
            <div className="rounded-2xl border border-subtle bg-[color:var(--bg-elevated)]/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <Wifi
                    className={cn(
                      'h-4 w-4',
                      netInfo?.lanExposed ? 'text-emerald-500' : 'text-amber-500'
                    )}
                  />
                  {netInfo?.lanExposed
                    ? 'Private Wi-Fi Sharing Active'
                    : 'Laptop-Only Mode (127.0.0.1)'}
                </span>
              </div>

              {netInfo?.lanExposed && netInfo.lanUrls.length > 0 ? (
                <div className="mt-2.5 space-y-1.5">
                  <p className="text-muted">Open on your phone (same Wi-Fi network only):</p>
                  {netInfo.lanUrls.map((url) => (
                    <div
                      key={url}
                      className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-3 py-2"
                    >
                      <code className="font-mono text-xs text-primary">{url}</code>
                      <button
                        type="button"
                        onClick={() => copyText(url)}
                        className="inline-flex items-center gap-1 rounded-md border border-subtle px-2 py-1 text-[11px] font-medium text-secondary hover:text-primary"
                      >
                        {copiedUrl === url ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-secondary">
                  Currently reachable only on this laptop. To open on your phone over home Wi-Fi, double-click{' '}
                  <code className="text-primary">Start-AI-Pulse-Phone.bat</code> (or run{' '}
                  <code className="text-primary">npm run start:phone</code>).
                </p>
              )}
              <p className="mt-2 text-[10px] text-muted">
                Note: Live background updates work anytime the server runs on your laptop or home Wi-Fi. Offline downloaded HTML copies stay frozen at download time until you download a fresh copy.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
