import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  EyeOff,
  FileWarning,
  Globe,
  KeyRound,
  Lock,
  Mic,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '../lib/format';
import {
  hasSavedByokKey,
  inspectAiPulseLocalStorage,
} from '../lib/localDataManager';

interface SecurityPrivacyViewProps {
  onClearAllLocalData: () => number;
  onJumpToSafetyRadar: () => void;
}

const PUBLIC_ENDPOINTS = [
  {
    name: 'Supabase (Auth & Plans)',
    url: '*.supabase.co',
    purpose: 'Account login & subscription status (Free / Pro / Ultra Pro)',
    dataSent: 'Email/session & plan check only',
  },
  {
    name: 'AI Pulse Proxy Worker',
    url: 'ai-pulse-proxy.*.workers.dev',
    purpose: 'Managed AI/voice requests for active Ultra Pro users',
    dataSent: 'Prompt/voice command & auth token (verified server-side)',
  },
  {
    name: 'OpenRouter Models API',
    url: 'openrouter.ai/api/v1/models',
    purpose: 'Live model pricing, context windows, and New AI Radar discovery',
    dataSent: 'None (public GET request only)',
  },
  {
    name: 'Official Lab RSS/Atom Feeds',
    url: 'api.rss2json.com (fallback: api.allorigins.win)',
    purpose: 'Fetches public changelog feeds from OpenAI, Google AI, DeepMind, Anthropic, HF, Mistral',
    dataSent: 'Public feed URL only — no user data or cookies',
  },
  {
    name: 'GitHub Public REST API',
    url: 'api.github.com/repos/{owner}/{repo}',
    purpose: 'Fetches public repo age, stars, license & releases in Safety & Threat Radar',
    dataSent: 'Public repo owner/name only — no API key or user data sent',
  },
  {
    name: 'Logo & Favicon CDNs',
    url: 'cdn.simpleicons.org · google.com/s2/favicons · icons.duckduckgo.com',
    purpose: 'Renders official icons inside the 3-layer <ToolLogo /> component',
    dataSent: 'Icon/domain name only (`referrerPolicy="no-referrer"`)',
  },
  {
    name: 'Your Chosen BYOK AI Provider',
    url: 'generativelanguage.googleapis.com / api.groq.com / custom endpoint',
    purpose: 'Runs AI Prompt Studio requests directly from your browser when you save a key',
    dataSent: 'Only your prompt & your own API key (never touches AI Pulse)',
  },
  {
    name: 'Optional Threat Intel APIs (BYOK)',
    url: 'safebrowsing.googleapis.com · virustotal.com/api/v3 · urlscan.io/api/v1',
    purpose: 'Live URL reputation lookups inside Safety & Threat Radar when you save optional keys',
    dataSent: 'Only the URL you submit & your own API key (disabled when no key is saved)',
  },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function SecurityPrivacyView({
  onClearAllLocalData,
  onJumpToSafetyRadar,
}: SecurityPrivacyViewProps) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearedNotice, setClearedNotice] = useState<string | null>(null);
  const [storageVersion, setStorageVersion] = useState(0);

  // Report a Fake AI / Issue snippet generator (client-side copyable report)
  const [reportType, setReportType] = useState<'fake-ai' | 'data-fix' | 'takedown'>('fake-ai');
  const [reportTarget, setReportTarget] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  const storageGroups = useMemo(() => {
    void storageVersion;
    return inspectAiPulseLocalStorage();
  }, [storageVersion]);

  const byokSaved = useMemo(() => {
    void storageVersion;
    return hasSavedByokKey();
  }, [storageVersion]);

  const totalKeysStored = storageGroups.reduce((sum, g) => sum + g.presentKeys.length, 0);
  const totalBytesStored = storageGroups.reduce((sum, g) => sum + g.totalBytes, 0);

  const handleConfirmWipe = () => {
    const removedCount = onClearAllLocalData();
    setConfirmingClear(false);
    setStorageVersion((v) => v + 1);
    setClearedNotice(
      removedCount > 0
        ? `Cleared ${removedCount} local storage item${removedCount === 1 ? '' : 's'} — including any saved BYOK key, prompt history, imports, and cached feeds.`
        : 'All AI Pulse local storage keys were already clear.'
    );
  };

  const formattedReport = useMemo(() => {
    const heading =
      reportType === 'fake-ai'
        ? '[AI Pulse Report] Fake / Suspicious AI Link'
        : reportType === 'data-fix'
        ? '[AI Pulse Report] Pricing / Benchmark Correction'
        : '[AI Pulse Report] Takedown / Attribution Request';
    return [
      heading,
      `Target / URL: ${reportTarget.trim() || '(enter tool name or URL)'}`,
      `Details: ${reportNote.trim() || '(describe issue, evidence, or correction requested)'}`,
      `Submitted via: AI Pulse client-side Security & Privacy page`,
    ].join('\n');
  }, [reportType, reportTarget, reportNote]);

  const copyReport = () => {
    navigator.clipboard?.writeText(formattedReport).catch(() => {});
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  };

  return (
    <section className="space-y-6">
      {/* Hero Banner */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Security &amp; Privacy
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              Trust, Transparency &amp; Local-First Protection
            </h1>
            <p className="max-w-2xl text-sm text-secondary">
              Privacy-first AI observatory. Browsing is free with no account required; optional
              sign-in stores only your basic account details, while your BYOK API keys and prompt
              history stay strictly inside your browser.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              {byokSaved ? 'BYOK Key: Stored Locally Only' : 'BYOK Key: None Saved'}
            </span>
            <button
              type="button"
              onClick={onJumpToSafetyRadar}
              className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-secondary transition hover:border-strong hover:text-primary"
            >
              Open Threat Radar →
            </button>
          </div>
        </div>
      </div>

      {/* 4 Core Trust Pillar Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className="surface-card space-y-2.5 rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <KeyRound className="h-[18px] w-[18px]" />
            </div>
            <h2 className="font-display text-base font-bold text-primary">
              BYOK vs Ultra Pro Managed API
            </h2>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-secondary">
            <li>
              • <strong>Pro (BYOK):</strong> Users enter their own API key, stored strictly in their
              browser&apos;s <code className="font-mono text-primary">localStorage</code> (e.g.,{' '}
              <code className="font-mono text-primary">ai_pulse_byok_key</code>), and requests go
              directly to their chosen AI provider.
            </li>
            <li>
              • <strong>Ultra Pro (Managed Proxy):</strong> Requests are routed through our secure
              Cloudflare Worker proxy after checking active{' '}
              <code className="font-mono text-primary">ultra_pro</code> subscription status — users
              do not need to enter their own API key.
            </li>
            <li>
              • AI Pulse never exposes developer API keys in browser code.
            </li>
          </ul>
        </article>

        <article className="surface-card space-y-2.5 rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <EyeOff className="h-[18px] w-[18px]" />
            </div>
            <h2 className="font-display text-base font-bold text-primary">
              Minimal Data Collection &amp; Accounts
            </h2>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-secondary">
            <li>
              • Browsing AI Pulse without signing in requires no personal data.
            </li>
            <li>
              • Optional accounts (Google Sign-In / Email Magic Link) collect only your email
              address, display name, and role/preferences to manage login, Owner/Admin access, and
              Premium plans.
            </li>
            <li>
              • Payment details for Premium plans are handled securely by third-party payment
              providers (e.g., Razorpay/Stripe) — AI Pulse never stores card or banking details.
            </li>
            <li>
              • Your BYOK API keys and optional prompt history remain strictly inside your
              browser&apos;s <code className="font-mono text-primary">localStorage</code> and can be
              erased anytime.
            </li>
            <li>
              • <strong>Screen-Share Scam Guard (Ultra):</strong> Frames are processed transiently
              in browser memory only — <strong>zero screenshots or video frames are ever stored</strong>{' '}
              on disk or on AI Pulse servers.
            </li>
          </ul>
        </article>

        <article className="surface-card space-y-2.5 rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Globe className="h-[18px] w-[18px]" />
            </div>
            <h2 className="font-display text-base font-bold text-primary">
              Client-Side Architecture &amp; Transparency
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-secondary">
            Browsing AI Pulse is client-side, while <strong>authentication &amp; subscription
            plans</strong> (Free, Pro, Ultra Pro) are verified securely via{' '}
            <strong>Supabase</strong>, and <strong>Ultra Pro managed AI requests</strong> pass
            through our <strong>Cloudflare Worker proxy</strong> (
            <code className="font-mono text-primary">ai-pulse-proxy</code>) so no developer API
            keys are ever exposed in the browser.
          </p>
          <p className="text-xs leading-relaxed text-secondary">
            When online, your browser refreshes public model specs and release notes directly over
            CORS-enabled APIs and public RSS bridges, caching results locally for offline
            resilience. The Safety &amp; Threat Radar scanner analyzes pasted URLs strictly
            in-memory inside JavaScript — it never resolves, previews, or connects to suspicious
            domains.
          </p>
        </article>

        <article className="surface-card space-y-2.5 rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Scale className="h-[18px] w-[18px]" />
            </div>
            <h2 className="font-display text-base font-bold text-primary">
              Third-Party Disclaimer &amp; Safe Guidance
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-secondary">
            AI Pulse provides informational tracking, benchmark comparisons, and heuristic risk
            guidance only — not legal, financial, or antivirus guarantees. AI Pulse is independent
            and does <strong>not</strong> endorse, operate, or warrant third-party AI tools, apps,
            or external websites.
          </p>
          <p className="text-xs leading-relaxed text-secondary">
            Always review each vendor&apos;s official pricing, terms, and privacy policy before
            paying or uploading confidential data. Trademarks and logos belong to their respective
            owners; takedown and correction requests are honored promptly.
          </p>
        </article>

        <article className="surface-card space-y-2.5 rounded-2xl p-5 md:col-span-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Mic className="h-[18px] w-[18px]" />
            </div>
            <h2 className="font-display text-base font-bold text-primary">
              Voice Assistant &amp; PC Control (Desktop Agent)
            </h2>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-secondary">
            <li>
              • <strong>In-App Voice Assistant (Mic 1):</strong> Works directly inside your browser
              for all users with zero downloads.
            </li>
            <li>
              • <strong>Control PC by Your Voice (Mic 2 — Ultra Pro):</strong> Optional one-time
              Windows Desktop Agent download connecting locally on{' '}
              <code className="font-mono text-primary">127.0.0.1:8765</code>. It only executes
              voice commands you trigger, runs locally on your PC, verifies active{' '}
              <code className="font-mono text-primary">ultra_pro</code> status via Supabase, and
              stops automatically if your subscription expires.
            </li>
          </ul>
        </article>
      </div>

      {/* Outbound Network Transparency Table */}
      <div className="surface-card space-y-3 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Globe className="h-[18px] w-[18px] text-sky-500" />
          <h2 className="font-display text-base font-bold text-primary">
            External Endpoints Contacted by Your Browser
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-subtle text-[11px] uppercase tracking-wider text-muted">
                <th className="py-2 pr-4 font-semibold">Service</th>
                <th className="py-2 pr-4 font-semibold">Endpoint</th>
                <th className="py-2 pr-4 font-semibold">Purpose</th>
                <th className="py-2 font-semibold">User Data Sent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border-subtle)] text-secondary">
              {PUBLIC_ENDPOINTS.map((ep) => (
                <tr key={ep.name}>
                  <td className="py-2.5 pr-4 font-semibold text-primary">{ep.name}</td>
                  <td className="py-2.5 pr-4 font-mono text-[11px]">{ep.url}</td>
                  <td className="py-2.5 pr-4">{ep.purpose}</td>
                  <td className="py-2.5 text-emerald-700 dark:text-emerald-300">{ep.dataSent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Local Data Inventory & Clear All Local Data */}
      <div className="surface-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-[18px] w-[18px] text-sky-500" />
              <h2 className="font-display text-base font-bold text-primary">
                Your Browser Storage &amp; One-Click Reset
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Currently storing <strong className="text-primary">{totalKeysStored}</strong>{' '}
              item{totalKeysStored === 1 ? '' : 's'} ({formatBytes(totalBytesStored)}) locally in
              this browser. Key contents are never displayed.
            </p>
          </div>

          {!confirmingClear ? (
            <button
              type="button"
              onClick={() => {
                setClearedNotice(null);
                setConfirmingClear(true);
              }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
              Clear All Local Data
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Wipe keys, history &amp; cache?
              </span>
              <button
                type="button"
                onClick={handleConfirmWipe}
                className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
              >
                Confirm Wipe
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-secondary hover:text-primary"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {clearedNotice && (
          <div className="animate-fade-up flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{clearedNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {storageGroups.map((group) => {
            const active = group.presentKeys.length > 0;
            return (
              <div
                key={group.id}
                className="surface-elevated flex flex-col justify-between gap-2 rounded-xl p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-primary">{group.label}</p>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        active
                          ? group.sensitive
                            ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'border-subtle bg-[color:var(--bg-surface)] text-muted'
                      )}
                    >
                      {active ? `${group.presentKeys.length} saved` : 'Empty'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-secondary">
                    {group.description}
                  </p>
                </div>
                <p className="font-mono text-[10px] text-muted">
                  Size: {formatBytes(group.totalBytes)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Report a Fake AI / Issue / Takedown Placeholder */}
      <div className="surface-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <FileWarning className="h-[18px] w-[18px] text-amber-500" />
            <h2 className="font-display text-base font-bold text-primary">
              Report a Fake AI / Correction / Takedown
            </h2>
          </div>
          <a
            href="mailto:contact@aipulseweb.in"
            className="rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] text-secondary hover:text-primary"
          >
            contact@aipulseweb.in
          </a>
        </div>

        <p className="text-xs leading-relaxed text-secondary">
          Spotted an impersonator link, malware download, wrong pricing tier, or want a trademark
          updated or removed? Draft a quick report below, copy it, and send it to the site owner&apos;s
          configured contact address or repository issue tracker. (No form data leaves your browser.)
        </p>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'fake-ai', label: 'Fake AI / Scam Link' },
                { id: 'data-fix', label: 'Data / Pricing Fix' },
                { id: 'takedown', label: 'Takedown Request' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReportType(opt.id as typeof reportType)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                    reportType === opt.id
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={reportTarget}
              onChange={(e) => setReportTarget(e.target.value)}
              placeholder="Tool name or suspicious URL (not opened)..."
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2.5 text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
            <textarea
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              rows={3}
              placeholder="Briefly describe the red flag, official link, or correction needed..."
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3.5 py-2.5 text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-col justify-between gap-2 rounded-xl border border-subtle bg-[color:var(--bg-elevated)] p-3.5">
            <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-secondary">
              {formattedReport}
            </pre>
            <button
              type="button"
              onClick={copyReport}
              className="inline-flex items-center justify-center gap-1.5 self-end rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:text-sky-300"
            >
              {copiedReport ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedReport ? 'Copied Report!' : 'Copy Report Draft'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
