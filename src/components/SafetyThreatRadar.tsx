import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  X,
} from 'lucide-react';
import {
  DEMO_SCAN_SAMPLES,
  THREAT_CATEGORIES,
  VERIFIED_OFFICIAL_DOMAINS,
  WARNING_PATTERNS,
  type ThreatCategory,
} from '../data/threatDatabase';
import { loadByokConfig, type ByokConfig } from '../lib/byokClient';
import { cn } from '../lib/format';
import {
  analyzeGitHubRepo,
  parseGitHubRepoInput,
  type GitHubRepoReport,
} from '../lib/githubRepoChecker';
import { matchesStrictAndQuery } from '../lib/globalSearch';
import {
  analyzeAiSafety,
  type FindingSeverity,
  type SafetyScanResult,
} from '../lib/safetyScanner';
import {
  buildExternalReportLinks,
  checkUrlScan,
  countConfiguredThreatIntelKeys,
  fetchUrlScanResult,
  loadThreatIntelConfig,
  normalizeUrlForApis,
  runHybridThreatIntelChecks,
  type ThreatIntelConfig,
  type ThreatIntelProviderResult,
} from '../lib/threatIntelClient';
import { ApiSettingsModal } from './ApiSettingsModal';
import { GitHubRepoSafetyCard } from './GitHubRepoSafetyCard';
import { ToolLogo } from './ToolLogo';

interface SafetyThreatRadarProps {
  globalQuery: string;
  onJumpToPrivacy: () => void;
  onSpokenAlert?: (message: string) => void;
}

type HybridVerdictKind =
  | 'verified-clean-db'
  | 'trusted-platform'
  | 'high-risk-flagged'
  | 'unverified-local';

const HYBRID_VERDICT_META: Record<
  HybridVerdictKind,
  {
    label: string;
    badge: string;
    panel: string;
    bar: string;
    scoreText: string;
    icon: typeof ShieldCheck;
  }
> = {
  'verified-clean-db': {
    label: 'Verified Clean (Database)',
    badge:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    panel:
      'border-emerald-500/35 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
    bar: 'bg-emerald-500',
    scoreText: 'text-emerald-600 dark:text-emerald-400',
    icon: ShieldCheck,
  },
  'trusted-platform': {
    label: 'Trusted Major Platform',
    badge:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    panel:
      'border-emerald-500/35 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]',
    bar: 'bg-emerald-500',
    scoreText: 'text-emerald-600 dark:text-emerald-400',
    icon: ShieldCheck,
  },
  'high-risk-flagged': {
    label: 'High Risk / Flagged',
    badge:
      'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    panel:
      'border-rose-500/35 bg-rose-500/[0.07] dark:bg-rose-500/[0.1]',
    bar: 'bg-rose-500',
    scoreText: 'text-rose-600 dark:text-rose-400',
    icon: AlertOctagon,
  },
  'unverified-local': {
    label: 'Unverified — Local Check Only',
    badge:
      'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    panel:
      'border-amber-500/35 bg-amber-500/[0.06] dark:bg-amber-500/[0.08]',
    bar: 'bg-amber-500',
    scoreText: 'text-amber-600 dark:text-amber-400',
    icon: ShieldQuestion,
  },
};

const FINDING_STYLE: Record<FindingSeverity, string> = {
  high: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  caution: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  info: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  pass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
};

const API_STATUS_STYLE: Record<ThreatIntelProviderResult['status'], string> = {
  clean: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  flagged: 'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
  submitted: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  'skipped-no-key': 'border-subtle bg-[color:var(--bg-surface)] text-muted',
  'skipped-cors-or-rate-limit':
    'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200',
  error: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300',
};

const API_STATUS_LABEL: Record<ThreatIntelProviderResult['status'], string> = {
  clean: 'Clean',
  flagged: 'Flagged',
  submitted: 'Scan Queued',
  'skipped-no-key': 'No Key',
  'skipped-cors-or-rate-limit': 'Skipped (CORS / 429)',
  error: 'Error',
};

function computeHybridVerdict(
  local: SafetyScanResult,
  apiResults: ThreatIntelProviderResult[]
): { kind: HybridVerdictKind; score: number; summary: string } {
  const flaggedApis = apiResults.filter((r) => r.status === 'flagged');
  const cleanApis = apiResults.filter((r) => r.status === 'clean');

  if (flaggedApis.length > 0) {
    const names = flaggedApis.map((r) => r.label).join(', ');
    return {
      kind: 'high-risk-flagged',
      score: Math.max(local.riskScore, 88),
      summary: `Confirmed threat signals reported by ${names}. Do NOT visit, sign in, connect wallets, or download files from this destination.`,
    };
  }

  if (local.riskScore >= 55) {
    return {
      kind: 'high-risk-flagged',
      score: local.riskScore,
      summary: local.summary,
    };
  }

  if (cleanApis.length > 0) {
    const names = cleanApis.map((r) => r.label).join(', ');
    return {
      kind: 'verified-clean-db',
      score: local.riskScore,
      summary: `Confirmed clean by ${names}. Still verify exact HTTPS domain spelling before entering credentials or installing software.`,
    };
  }

  if (
    local.matchedTrustedPlatform &&
    !local.isImpersonatingBrand &&
    local.riskScore <= 10
  ) {
    return {
      kind: 'trusted-platform',
      score: local.riskScore,
      summary: local.summary,
    };
  }

  return {
    kind: 'unverified-local',
    score: local.riskScore,
    summary:
      local.matchedOfficial && !local.isImpersonatingBrand && local.riskScore < 20
        ? `Local check matched AI Pulse's official registry for ${local.matchedOfficial.brand} (${local.matchedOfficial.domain}). Connect a Threat Intel API key or use the 1-click reports below for live database verification.`
        : local.summary,
  };
}

export function SafetyThreatRadar({
  globalQuery,
  onJumpToPrivacy,
  onSpokenAlert,
}: SafetyThreatRadarProps) {
  const [scanInput, setScanInput] = useState('');
  const [scanResult, setScanResult] = useState<SafetyScanResult | null>(null);
  const [apiResults, setApiResults] = useState<ThreatIntelProviderResult[]>([]);
  const [checkingApis, setCheckingApis] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubRepoName, setGithubRepoName] = useState<string | undefined>(undefined);
  const [githubReport, setGithubReport] = useState<GitHubRepoReport | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [pollingUuid, setPollingUuid] = useState<string | null>(null);

  const [threatConfig, setThreatConfig] = useState<ThreatIntelConfig>(() =>
    loadThreatIntelConfig()
  );
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => loadByokConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [activeCategory, setActiveCategory] = useState<'All' | ThreatCategory>('All');
  const [registryQuery, setRegistryQuery] = useState('');

  // Guard against stale async API responses when user runs a new scan rapidly
  const scanSequenceRef = useRef(0);

  const configuredCount = countConfiguredThreatIntelKeys(threatConfig);

  const handleScan = async (rawValue?: string) => {
    const target = (rawValue ?? scanInput).trim();
    if (!target) {
      scanSequenceRef.current += 1;
      setScanResult(null);
      setApiResults([]);
      setCheckingApis(false);
      setGithubLoading(false);
      setGithubRepoName(undefined);
      setGithubReport(null);
      return;
    }
    if (rawValue !== undefined) {
      setScanInput(rawValue);
    }

    const seq = ++scanSequenceRef.current;

    // 0. Check if input is a GitHub repository (github.com/owner/repo or owner/repo)
    const ghParsed = parseGitHubRepoInput(target);
    const urlForLocalScan = ghParsed ? ghParsed.htmlUrl : target;

    // 1. Instant Local Structural Hygiene Checks (always runs first)
    const localResult = analyzeAiSafety(urlForLocalScan);
    setScanResult(localResult);
    if (localResult.riskScore >= 55 && onSpokenAlert) {
      onSpokenAlert(
        `Warning! ${localResult.detectedHost || 'This link'} looks risky with score ${localResult.riskScore} out of 100. Do not open or enter passwords.`
      );
    }
    setApiResults([]);
    setGithubReport(null);

    const tasks: Array<Promise<void>> = [];

    if (ghParsed) {
      setGithubRepoName(ghParsed.fullName);
      setGithubLoading(true);
      tasks.push(
        analyzeGitHubRepo(ghParsed)
          .then((report) => {
            if (scanSequenceRef.current === seq) {
              setGithubReport(report);
            }
          })
          .finally(() => {
            if (scanSequenceRef.current === seq) {
              setGithubLoading(false);
            }
          })
      );
    } else {
      setGithubLoading(false);
      setGithubRepoName(undefined);
    }

    // 2. Hybrid real-world Threat Intelligence APIs (only if user saved keys)
    const liveConfig = loadThreatIntelConfig();
    setThreatConfig(liveConfig);
    if (
      countConfiguredThreatIntelKeys(liveConfig) > 0 &&
      (localResult.detectedHost || localResult.inputKind !== 'text')
    ) {
      setCheckingApis(true);
      tasks.push(
        runHybridThreatIntelChecks(
          urlForLocalScan,
          localResult.detectedHost,
          liveConfig
        )
          .then((results) => {
            if (scanSequenceRef.current === seq) {
              setApiResults(results);
            }
          })
          .finally(() => {
            if (scanSequenceRef.current === seq) {
              setCheckingApis(false);
            }
          })
      );
    } else {
      setCheckingApis(false);
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  };

  const handleRefreshUrlScan = async (uuid: string) => {
    setPollingUuid(uuid);
    try {
      const updated = await fetchUrlScanResult(uuid);
      setApiResults((prev) =>
        prev.map((item) => (item.provider === 'urlscan' && item.scanUuid === uuid ? updated : item))
      );
    } finally {
      setPollingUuid(null);
    }
  };

  const handleSandboxedLiveScan = async () => {
    if (!scanResult) return;
    const liveCfg = loadThreatIntelConfig();
    setThreatConfig(liveCfg);
    if (!liveCfg.urlscanKey.trim()) {
      setByokConfig(loadByokConfig());
      setSettingsOpen(true);
      return;
    }
    const targetUrl = normalizeUrlForApis(scanResult.rawInput, scanResult.detectedHost);
    if (!targetUrl) return;
    setSandboxBusy(true);
    try {
      const res = await checkUrlScan(targetUrl, scanResult.detectedHost, liveCfg.urlscanKey);
      setApiResults((prev) => {
        const others = prev.filter((item) => item.provider !== 'urlscan');
        return [...others, res];
      });
    } finally {
      setSandboxBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleScan();
  };

  const filteredWarnings = useMemo(() => {
    return WARNING_PATTERNS.filter((pattern) => {
      if (activeCategory !== 'All' && pattern.category !== activeCategory) return false;
      const haystack = `${pattern.title} ${pattern.category} ${pattern.examplePattern} ${pattern.howItWorks} ${pattern.howToStaySafe} ${pattern.tags.join(' ')}`;
      return matchesStrictAndQuery(haystack, globalQuery);
    });
  }, [activeCategory, globalQuery]);

  const filteredVerifiedDomains = useMemo(() => {
    const combinedQuery = [globalQuery.trim(), registryQuery.trim()].filter(Boolean).join(' ');
    return VERIFIED_OFFICIAL_DOMAINS.filter((entry) => {
      const haystack = `${entry.brand} ${entry.domain} ${entry.category} ${entry.aliases.join(' ')}`;
      return matchesStrictAndQuery(haystack, combinedQuery);
    });
  }, [globalQuery, registryQuery]);

  const hybridVerdict = scanResult ? computeHybridVerdict(scanResult, apiResults) : null;
  const activeMeta = hybridVerdict ? HYBRID_VERDICT_META[hybridVerdict.kind] : null;
  const ActiveVerdictIcon = activeMeta?.icon ?? ShieldAlert;
  const externalLinks = scanResult
    ? buildExternalReportLinks(scanResult.rawInput, scanResult.detectedHost)
    : null;

  return (
    <section className="space-y-6">
      {/* Hero Header */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Safety &amp; Threat Radar
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              Fake &amp; Untrusted AI Checker
            </h1>
            <p className="max-w-2xl text-sm text-secondary">
              Hybrid website safety checker combining instant local structural hygiene checks with
              optional BYOK Threat Intelligence APIs (Google Safe Browsing v4, VirusTotal v3, and
              URLScan.io).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button
              type="button"
              onClick={() => {
                setByokConfig(loadByokConfig());
                setSettingsOpen(true);
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition',
                configuredCount > 0
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-sky-500/40 bg-sky-500/12 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
              )}
            >
              <KeyRound className="h-4 w-4" />
              Threat Intel APIs ({configuredCount}/3)
            </button>

            <div className="surface-elevated rounded-xl px-3.5 py-2 text-center">
              <p className="font-display text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {VERIFIED_OFFICIAL_DOMAINS.length}
              </p>
              <p className="text-[11px] text-muted">Verified Domains</p>
            </div>
            <div className="surface-elevated rounded-xl px-3.5 py-2 text-center">
              <p className="font-display text-lg font-extrabold text-rose-600 dark:text-rose-400">
                {WARNING_PATTERNS.length}
              </p>
              <p className="text-[11px] text-muted">Threat Patterns</p>
            </div>
          </div>
        </div>

        {/* Honesty Banner */}
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Honesty note:</strong> Local checks are{' '}
              <strong>heuristic &amp; database-backed risk analysis</strong> — not a full antivirus.
              Connect free Threat Intel API keys for live database verdicts, and never install
              unverified <code className="font-mono">.exe</code>,{' '}
              <code className="font-mono">.apk</code>, or{' '}
              <code className="font-mono">.zip</code> files.
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToPrivacy}
            className="shrink-0 self-start rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-200 sm:self-center"
          >
            Security &amp; Privacy →
          </button>
        </div>
      </div>

      {/* Interactive Universal Website Safety Checker */}
      <div className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Universal Website Safety Checker
            </h2>
            <p className="text-xs text-muted">
              Runs instant local structural hygiene checks first, then queries connected Threat Intel
              APIs (Google Safe Browsing, VirusTotal, URLScan.io) with graceful CORS/429 fallback.
            </p>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
              configuredCount > 0
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            )}
          >
            <Lock className="h-3 w-3" />
            {configuredCount > 0
              ? `Hybrid mode (${configuredCount}/3 live APIs)`
              : 'Local Check Only (0/3 APIs)'}
          </span>
        </div>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Paste any website URL, GitHub repo (owner/repo), or AI app name (e.g., chatgbt.com, ollama/ollama)..."
              aria-label="Check any website URL or AI tool name"
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-3 pl-10 pr-10 text-sm text-primary placeholder:text-slate-400/70 transition focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            {scanInput && (
              <button
                type="button"
                onClick={() => {
                  scanSequenceRef.current += 1;
                  setScanInput('');
                  setScanResult(null);
                  setApiResults([]);
                  setCheckingApis(false);
                  setGithubLoading(false);
                  setGithubRepoName(undefined);
                  setGithubReport(null);
                }}
                aria-label="Clear scanner input"
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-[color:var(--bg-hover)] hover:text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={!scanInput.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checkingApis || githubLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
            {checkingApis || githubLoading ? 'Scanning…' : 'Scan Website'}
          </button>
        </form>

        {/* Safe Cloud Sandbox Note */}
        <p className="mt-2.5 flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-secondary">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
          <span>
            For your safety, AI Pulse never opens untrusted links directly in your browser. Use{' '}
            <strong className="text-primary">URLScan.io</strong> below to inspect a site safely
            inside an isolated cloud sandbox.
          </span>
        </p>

        {/* Quick Demo Test Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-muted">Try examples:</span>
          {DEMO_SCAN_SAMPLES.map((sample) => (
            <button
              key={sample.value}
              type="button"
              onClick={() => void handleScan(sample.value)}
              className={cn(
                'rounded-lg border px-2.5 py-1 font-mono text-[11px] transition',
                sample.hint === 'safe'
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : sample.hint === 'risk'
                  ? 'border-rose-500/25 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                  : 'border-amber-500/25 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
              )}
            >
              {sample.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void handleScan('https://github.com/ollama/ollama')}
            className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
          >
            github.com/ollama/ollama
          </button>
        </div>

        {/* GitHub Repo Safety Checker Result Card */}
        {(githubLoading || githubReport) && (
          <div className="mt-5">
            <GitHubRepoSafetyCard
              loading={githubLoading}
              repoName={githubRepoName}
              report={githubReport}
            />
          </div>
        )}

        {/* Scan Result Output */}
        {scanResult && hybridVerdict && activeMeta && externalLinks && (
          <div
            className={cn(
              'animate-fade-up mt-5 space-y-4 rounded-2xl border p-5',
              activeMeta.panel
            )}
          >
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold',
                      activeMeta.badge
                    )}
                  >
                    <ActiveVerdictIcon className="h-3.5 w-3.5" />
                    {activeMeta.label}
                  </span>

                  {scanResult.matchedOfficial && !scanResult.isImpersonatingBrand && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Known Official Registry Match
                    </span>
                  )}

                  {hybridVerdict.kind === 'trusted-platform' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-secondary">
                      Local Allowlist · No API Key
                    </span>
                  )}

                  <span className="rounded-full border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-secondary">
                    {scanResult.detectedHost ?? scanResult.inputKind.toUpperCase()}
                  </span>
                </div>
                <p className="break-all font-mono text-xs text-muted">
                  Input analyzed (not visited by browser): {scanResult.rawInput}
                </p>
                <p className="max-w-2xl text-sm leading-relaxed text-primary">
                  {hybridVerdict.summary}
                </p>
              </div>

              {/* Risk Score Gauge */}
              <div className="flex shrink-0 flex-col items-start md:items-end">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Heuristic Risk Score
                </p>
                <div className="flex items-baseline gap-1">
                  <span
                    className={cn(
                      'font-display text-4xl font-extrabold',
                      activeMeta.scoreText
                    )}
                  >
                    {hybridVerdict.score}
                  </span>
                  <span className="text-sm font-medium text-muted">/ 100</span>
                </div>
                <div className="mt-2 h-2 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      activeMeta.bar
                    )}
                    style={{ width: `${Math.max(4, hybridVerdict.score)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Live Threat Intelligence Database Results */}
            <div className="space-y-2 rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Threat Intelligence Database Checks
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setByokConfig(loadByokConfig());
                    setSettingsOpen(true);
                  }}
                  className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  {configuredCount > 0 ? 'Manage API Keys' : 'Add free API keys →'}
                </button>
              </div>

              {checkingApis ? (
                <div className="flex items-center gap-2 py-2 text-xs text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
                  <span>Querying connected threat intelligence APIs…</span>
                </div>
              ) : apiResults.length > 0 ? (
                <div className="space-y-2">
                  {apiResults.map((res) => (
                    <div
                      key={res.provider}
                      className={cn(
                        'flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                        API_STATUS_STYLE[res.status]
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{res.label}</span>
                          <span className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider dark:bg-white/10">
                            {API_STATUS_LABEL[res.status]}
                          </span>
                          {res.threatTypes && res.threatTypes.length > 0 && (
                            <span className="font-mono text-[10px] font-bold">
                              {res.threatTypes.join(' · ')}
                            </span>
                          )}
                        </div>
                        <p className="opacity-90">{res.summary}</p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {res.provider === 'urlscan' && res.scanUuid && res.status === 'submitted' && (
                          <button
                            type="button"
                            disabled={pollingUuid === res.scanUuid}
                            onClick={() => void handleRefreshUrlScan(res.scanUuid!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-50 dark:text-sky-300"
                          >
                            <RefreshCw
                              className={cn(
                                'h-3 w-3',
                                pollingUuid === res.scanUuid && 'animate-spin'
                              )}
                            />
                            Check Result
                          </button>
                        )}
                        {res.screenshotUrl && (
                          <a
                            href={res.screenshotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-current/25 px-2.5 py-1 text-[11px] font-semibold hover:opacity-80"
                          >
                            Screenshot
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {res.reportUrl && (
                          <a
                            href={res.reportUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-current/25 px-2.5 py-1 text-[11px] font-semibold hover:opacity-80"
                          >
                            {res.provider === 'urlscan' ? 'Network & Verdict' : 'Report'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  {configuredCount === 0
                    ? 'No Threat Intel API keys configured yet — showing local structural hygiene analysis only. Add free Google Safe Browsing, VirusTotal, or URLScan.io keys anytime, or use the 1-click verification buttons below.'
                    : 'Enter a valid website domain or full URL to run live Threat Intelligence API lookups.'}
                </p>
              )}
            </div>

            {/* 3 Always-Available One-Click External Verification Buttons + Cloud Sandbox Action */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  One-Click External Reports &amp; Cloud Sandbox
                </p>
                <button
                  type="button"
                  disabled={sandboxBusy || !scanResult.detectedHost}
                  onClick={() => void handleSandboxedLiveScan()}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
                    threatConfig.urlscanKey.trim()
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                      : 'border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
                  )}
                >
                  {sandboxBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : threatConfig.urlscanKey.trim() ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {sandboxBusy
                    ? 'Submitting to Sandbox…'
                    : threatConfig.urlscanKey.trim()
                    ? 'Sandboxed Live Scan'
                    : 'Sandboxed Live Scan (Add URLScan Key)'}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <a
                  href={externalLinks.virusTotalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                >
                  Check on VirusTotal
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={externalLinks.googleTransparencyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
                >
                  Google Transparency Report
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={externalLinks.urlScanSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  Search on URLScan.io
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Safe Official Site Link / Trusted Platform / Impersonation Redirect */}
            {(scanResult.matchedOfficial ||
              (scanResult.matchedTrustedPlatform && !scanResult.isSharedHostSubdomain)) && (() => {
              const target = scanResult.matchedOfficial ?? scanResult.matchedTrustedPlatform!;
              const isOfficial = Boolean(scanResult.matchedOfficial);
              return (
                <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <ToolLogo
                      name={target.brand}
                      providerId={isOfficial ? scanResult.matchedOfficial?.providerId : undefined}
                      officialUrl={target.officialUrl}
                      domain={target.domain}
                      size="md"
                    />
                    <div>
                      <p className="text-xs font-bold text-primary">
                        {scanResult.isImpersonatingBrand
                          ? `Looking for the real ${target.brand}?`
                          : isOfficial
                          ? `Verified Official Registry Entry: ${target.brand}`
                          : `Trusted Major Platform: ${target.brand}`}
                      </p>
                      <p className="font-mono text-[11px] text-muted">{target.domain}</p>
                    </div>
                  </div>
                  <a
                    href={target.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                  >
                    Open Official Site
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              );
            })()}

            {/* Local Structural Hygiene Findings */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-2 lg:col-span-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Local Structural Hygiene Findings ({scanResult.findings.length})
                </h3>
                <div className="space-y-2">
                  {scanResult.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className={cn(
                        'rounded-xl border px-3.5 py-2.5 text-xs',
                        FINDING_STYLE[finding.severity]
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">{finding.title}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-medium dark:bg-white/10">
                            {finding.category}
                          </span>
                          {finding.points > 0 && (
                            <span className="font-mono text-[10px] font-bold">
                              +{finding.points}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 opacity-90">{finding.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Passed Local Checks ({scanResult.passedChecks.length})
                </h3>
                <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-3.5">
                  {scanResult.passedChecks.length > 0 ? (
                    <ul className="space-y-2 text-xs text-secondary">
                      {scanResult.passedChecks.map((check) => (
                        <li key={check} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{check}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">No baseline checks passed for this input.</p>
                  )}
                </div>
              </div>
            </div>

            {scanResult.relatedWarnings.length > 0 && (
              <div className="border-t border-subtle pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <Info className="h-3.5 w-3.5" />
                  Related Scam Patterns in Warning Directory
                </p>
                <div className="flex flex-wrap gap-2">
                  {scanResult.relatedWarnings.map((w) => (
                    <span
                      key={w.id}
                      className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-secondary"
                    >
                      {w.title}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Warning Directory */}
      <div className="surface-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Live Warning Directory
            </h2>
            <p className="text-xs text-muted">
              Common fake-AI scam categories and illustrative red flags. Showing{' '}
              <strong className="text-primary">{filteredWarnings.length}</strong> of{' '}
              {WARNING_PATTERNS.length} patterns.
            </p>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {THREAT_CATEGORIES.map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                    active
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                  )}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {filteredWarnings.length === 0 ? (
          <div className="surface-elevated rounded-xl p-8 text-center text-sm text-muted">
            No warning patterns match{' '}
            <strong className="text-primary">“{globalQuery}”</strong>. Try fewer words or select
            All categories.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredWarnings.map((item) => (
              <article
                key={item.id}
                className="surface-elevated flex flex-col justify-between gap-3 rounded-2xl p-4 transition hover:border-strong"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-subtle bg-[color:var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-secondary">
                      {item.category}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                        item.severity === 'high'
                          ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      )}
                    >
                      {item.severity === 'high' ? 'High Risk' : 'Caution'}
                    </span>
                  </div>

                  <h3 className="font-display text-sm font-bold leading-snug text-primary">
                    {item.title}
                  </h3>

                  <div className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                    {item.examplePattern}
                  </div>

                  <p className="text-xs leading-relaxed text-secondary">{item.howItWorks}</p>
                  <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1.5 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300">
                    <strong>Stay safe:</strong> {item.howToStaySafe}
                  </p>
                </div>

                <a
                  href={item.verifiedAlternativeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  {item.verifiedAlternativeLabel}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Verified Official Links Directory */}
      <div className="surface-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">
              Verified Official Domains Reference
            </h2>
            <p className="text-xs text-muted">
              Cross-check exact official URLs before entering passwords or downloading software (
              {filteredVerifiedDomains.length} shown).
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={registryQuery}
              onChange={(e) => setRegistryQuery(e.target.value)}
              placeholder="Filter official domains..."
              aria-label="Filter verified official domains"
              className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-2 pl-8 pr-8 text-xs text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none"
            />
            {registryQuery && (
              <button
                type="button"
                onClick={() => setRegistryQuery('')}
                aria-label="Clear domain filter"
                className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-primary"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div className="grid max-h-[420px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredVerifiedDomains.map((entry) => (
            <a
              key={entry.id}
              href={entry.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="surface-elevated group flex items-center justify-between gap-2.5 rounded-xl p-3 transition hover:border-emerald-500/40"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ToolLogo
                  name={entry.brand}
                  providerId={entry.providerId}
                  officialUrl={entry.officialUrl}
                  domain={entry.domain}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-primary">{entry.brand}</p>
                  <p className="truncate font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                    {entry.domain}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted transition group-hover:text-emerald-500" />
            </a>
          ))}
        </div>
      </div>

      {/* API Settings Modal opened directly on Threat Intel APIs tab */}
      <ApiSettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setThreatConfig(loadThreatIntelConfig());
        }}
        config={byokConfig}
        onConfigSaved={setByokConfig}
        initialSection="threat-intel"
        onThreatIntelConfigChange={setThreatConfig}
      />
    </section>
  );
}
