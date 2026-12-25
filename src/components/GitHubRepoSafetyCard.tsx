import {
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GitFork,
  Info,
  Loader2,
  Scale,
  ShieldCheck,
  ShieldQuestion,
  Star,
} from 'lucide-react';
import { cn } from '../lib/format';
import type {
  GitHubRepoFlag,
  GitHubRepoReport,
  GitHubRepoVerdict,
} from '../lib/githubRepoChecker';

interface GitHubRepoSafetyCardProps {
  loading: boolean;
  repoName?: string;
  report: GitHubRepoReport | null;
}

const VERDICT_META: Record<
  GitHubRepoVerdict,
  { badge: string; panel: string; icon: typeof ShieldCheck }
> = {
  established: {
    badge:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    panel:
      'border-emerald-500/35 bg-emerald-500/[0.05] dark:bg-emerald-500/[0.07]',
    icon: ShieldCheck,
  },
  caution: {
    badge:
      'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    panel:
      'border-amber-500/35 bg-amber-500/[0.05] dark:bg-amber-500/[0.07]',
    icon: ShieldQuestion,
  },
  'high-risk': {
    badge:
      'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    panel:
      'border-rose-500/35 bg-rose-500/[0.06] dark:bg-rose-500/[0.09]',
    icon: AlertOctagon,
  },
};

const FLAG_STYLE: Record<GitHubRepoFlag['severity'], string> = {
  high: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  caution: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  info: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  pass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
};

function formatDate(iso?: string | null): string {
  if (!iso) return 'Unknown';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function GitHubRepoSafetyCard({
  loading,
  repoName,
  report,
}: GitHubRepoSafetyCardProps) {
  if (loading) {
    return (
      <div className="surface-card flex items-center gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/[0.05] p-4 text-xs text-secondary">
        <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
        <span>
          Detected GitHub repository <strong className="font-mono text-primary">{repoName}</strong>{' '}
          — fetching live public metadata from <code className="font-mono">api.github.com</code>…
        </span>
      </div>
    );
  }

  if (!report) return null;

  const meta = VERDICT_META[report.verdict];
  const VerdictIcon = meta.icon;

  return (
    <div className={cn('animate-fade-up space-y-4 rounded-2xl border p-4 sm:p-5', meta.panel)}>
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {report.ownerAvatarUrl ? (
            <img
              src={report.ownerAvatarUrl}
              alt={`${report.ownerLogin} GitHub avatar`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-xl border border-subtle bg-slate-900 object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-subtle bg-[color:var(--bg-surface)] font-display text-xs font-extrabold text-primary">
              GH
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-subtle bg-[color:var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-secondary">
                GitHub Repo Safety Checker
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                  meta.badge
                )}
              >
                <VerdictIcon className="h-3 w-3" />
                {report.verdictLabel}
              </span>
              {report.status === 'ok' && (
                <span className="font-mono text-[11px] font-bold text-muted">
                  Risk: {report.riskScore}/100
                </span>
              )}
            </div>
            <h3 className="truncate font-display text-base font-extrabold text-primary">
              {report.fullName}
            </h3>
            {report.description && (
              <p className="max-w-2xl text-xs leading-relaxed text-secondary">
                {report.description}
              </p>
            )}
          </div>
        </div>

        {/* Direct Links to Releases & Issues */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a
            href={report.parsed.releasesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-sky-500/45"
          >
            Releases
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={report.parsed.issuesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-sky-500/45"
          >
            Issues
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={report.parsed.htmlUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            Open Repo
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Live Metadata Strip (when fetch succeeded) */}
      {report.status === 'ok' && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <Star className="h-3 w-3 text-amber-500" />
              Stars
            </p>
            <p className="mt-0.5 font-display text-sm font-extrabold text-primary">
              {report.stars.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <GitFork className="h-3 w-3 text-sky-500" />
              Forks
            </p>
            <p className="mt-0.5 font-display text-sm font-extrabold text-primary">
              {report.forks.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <Info className="h-3 w-3 text-indigo-500" />
              Open Issues
            </p>
            <p className="mt-0.5 font-display text-sm font-extrabold text-primary">
              {report.openIssues.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <CalendarClock className="h-3 w-3 text-emerald-500" />
              Last Push
            </p>
            <p className="mt-0.5 text-xs font-bold text-primary">
              {formatDate(report.pushedAt)}
            </p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <CalendarClock className="h-3 w-3 text-violet-500" />
              Created
            </p>
            <p className="mt-0.5 text-xs font-bold text-primary">
              {formatDate(report.createdAt)}
            </p>
          </div>
          <div className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              <Scale className="h-3 w-3 text-teal-500" />
              License
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-primary">
              {report.licenseName ?? 'None'}
            </p>
          </div>
        </div>
      )}

      {/* Specific Trust & Risk Signals */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {report.flags.map((flag) => (
          <div
            key={flag.id}
            className={cn('rounded-xl border px-3 py-2 text-xs', FLAG_STYLE[flag.severity])}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {flag.severity === 'pass' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : flag.severity === 'high' ? (
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{flag.title}</span>
            </div>
            <p className="mt-0.5 opacity-90">{flag.detail}</p>
          </div>
        ))}
      </div>

      {/* Honest Note */}
      <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          <strong>Honesty note:</strong> Heuristic repo check only — always inspect code or run
          releases in a sandbox before executing.
        </span>
      </p>
    </div>
  );
}
