export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  fullName: string;
  htmlUrl: string;
  releasesUrl: string;
  issuesUrl: string;
}

export type GitHubRepoVerdict = 'established' | 'caution' | 'high-risk';

export interface GitHubRepoFlag {
  id: string;
  severity: 'high' | 'caution' | 'pass' | 'info';
  title: string;
  detail: string;
}

export interface GitHubRepoReport {
  status: 'ok' | 'not-found' | 'rate-limited' | 'error';
  parsed: ParsedGitHubRepo;
  errorMessage?: string;
  fullName: string;
  description: string | null;
  ownerLogin: string;
  ownerAvatarUrl: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number;
  language: string | null;
  licenseName: string | null;
  homepage: string | null;
  topics: string[];
  archived: boolean;
  isFork: boolean;
  createdAt: string | null;
  pushedAt: string | null;
  repoAgeDays: number | null;
  daysSincePush: number | null;
  riskyReleaseAssets: string[];
  latestReleaseTag: string | null;
  riskScore: number; // 0-100
  verdict: GitHubRepoVerdict;
  verdictLabel: 'Looks Established' | 'Caution — Review Carefully' | 'High Risk / Suspicious';
  flags: GitHubRepoFlag[];
  checkedAt: string;
}

const RESERVED_GITHUB_PATHS = new Set([
  'settings',
  'explore',
  'features',
  'pricing',
  'login',
  'signup',
  'join',
  'marketplace',
  'topics',
  'trending',
  'collections',
  'sponsors',
  'notifications',
  'pulls',
  'issues',
  'security',
  'about',
  'orgs',
  'organizations',
  'apps',
  'site',
  'customer-stories',
  'enterprise',
  'solutions',
  'resources',
  'search',
  'codespaces',
  'new',
]);

const RISKY_REPO_KEYWORDS: Array<{ label: string; regex: RegExp; weight: number }> = [
  { label: 'crack / cracked', regex: /\b(crack|cracked|warez|nulled)\b/i, weight: 36 },
  { label: 'keygen / activator', regex: /\b(keygen|activator|patcher|serial[\s_-]*key)\b/i, weight: 38 },
  { label: 'free-nitro / gift lure', regex: /\b(free[\s_-]*nitro|nitro[\s_-]*gen|discord[\s_-]*nitro[\s_-]*free)\b/i, weight: 40 },
  { label: 'stealer / grabber', regex: /\b(stealer|infostealer|token[\s_-]*grabber|cookie[\s_-]*grabber|password[\s_-]*stealer|grabber)\b/i, weight: 48 },
  { label: 'bypass / exploit lure', regex: /\b(bypass|license[\s_-]*bypass|paywall[\s_-]*bypass|free[\s_-]*pro[\s_-]*crack|hack[\s_-]*tool)\b/i, weight: 30 },
  { label: 'unlimited-api-key lure', regex: /\b(unlimited[\s_-]*api[\s_-]*key|free[\s_-]*api[\s_-]*key[\s_-]*gen|leaked[\s_-]*keys?)\b/i, weight: 32 },
  { label: 'crypto drainer', regex: /\b(wallet[\s_-]*drainer|drainer|seed[\s_-]*phrase[\s_-]*finder|crypto[\s_-]*stealer)\b/i, weight: 48 },
  { label: 'mod-apk / cheat', regex: /\b(mod[\s_-]*apk|apk[\s_-]*mod|aimbot|esp[\s_-]*cheat|roblox[\s_-]*executor)\b/i, weight: 34 },
];

const VIRAL_FREE_CLAIMS = /\b(viral|free[\s_-]*paid|100%[\s_-]*free[\s_-]*pro|unlimited[\s_-]*free|chatgpt[\s_-]*plus[\s_-]*free|midjourney[\s_-]*free|cursor[\s_-]*pro[\s_-]*free|claude[\s_-]*pro[\s_-]*free)\b/i;

const RISKY_ASSET_EXT = /\.(exe|apk|xapk|msi|zip|rar|7z|bat|cmd|ps1|vbs|scr|dmg|pkg)$/i;

/**
 * Strictly detects GitHub repository URLs (https://github.com/owner/repo)
 * or clean shorthand (owner/repo) without falsely matching normal domains like example.com/path.
 */
export function parseGitHubRepoInput(raw: string): ParsedGitHubRepo | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let owner = '';
  let repo = '';

  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i);
  if (urlMatch) {
    owner = urlMatch[1];
    repo = urlMatch[2];
  } else {
    // Reject anything containing protocol or dots in owner (so foo.com/bar never matches)
    const shortMatch = trimmed.match(/^([a-z0-9](?:[a-z0-9-]{0,38}))\/([a-z0-9._-]{1,100})(?:\.git)?\/?$/i);
    if (!shortMatch) return null;
    owner = shortMatch[1];
    repo = shortMatch[2];
  }

  repo = repo.replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!owner || !repo) return null;
  if (RESERVED_GITHUB_PATHS.has(owner.toLowerCase())) return null;
  if (!/^[a-z0-9-]+$/i.test(owner)) return null;
  if (!/^[a-z0-9._-]+$/i.test(repo)) return null;

  const fullName = `${owner}/${repo}`;
  return {
    owner,
    repo,
    fullName,
    htmlUrl: `https://github.com/${owner}/${repo}`,
    releasesUrl: `https://github.com/${owner}/${repo}/releases`,
    issuesUrl: `https://github.com/${owner}/${repo}/issues`,
  };
}

function daysSince(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
}

function buildFallbackReport(
  parsed: ParsedGitHubRepo,
  status: 'not-found' | 'rate-limited' | 'error',
  errorMessage: string
): GitHubRepoReport {
  return {
    status,
    parsed,
    errorMessage,
    fullName: parsed.fullName,
    description: null,
    ownerLogin: parsed.owner,
    ownerAvatarUrl: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    watchers: 0,
    language: null,
    licenseName: null,
    homepage: null,
    topics: [],
    archived: false,
    isFork: false,
    createdAt: null,
    pushedAt: null,
    repoAgeDays: null,
    daysSincePush: null,
    riskyReleaseAssets: [],
    latestReleaseTag: null,
    riskScore: 40,
    verdict: 'caution',
    verdictLabel: 'Caution — Review Carefully',
    flags: [
      {
        id: `gh-${status}`,
        severity: 'caution',
        title:
          status === 'rate-limited'
            ? 'GitHub API Rate Limit Reached (403)'
            : status === 'not-found'
            ? 'Repository Not Found or Private (404)'
            : 'Could Not Retrieve Repo Metadata',
        detail: errorMessage,
      },
    ],
    checkedAt: new Date().toISOString(),
  };
}

export async function analyzeGitHubRepo(parsed: ParsedGitHubRepo): Promise<GitHubRepoReport> {
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    let repoRes: Response;
    let releasesRes: Response | null = null;

    try {
      const results = await Promise.all([
        fetch(apiBase, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
        }),
        fetch(`${apiBase}/releases?per_page=5`, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
        }).catch(() => null),
      ]);
      repoRes = results[0];
      releasesRes = results[1];
    } finally {
      window.clearTimeout(timer);
    }

    if (repoRes.status === 404) {
      return buildFallbackReport(
        parsed,
        'not-found',
        `Could not find public repository "${parsed.fullName}". It may be private, renamed, deleted, or misspelled.`
      );
    }

    if (repoRes.status === 403 || repoRes.status === 429) {
      return buildFallbackReport(
        parsed,
        'rate-limited',
        'GitHub public REST API rate limit reached (60 requests/hour per IP). Open the repository, Releases, and Issues directly on GitHub to inspect it.'
      );
    }

    if (!repoRes.ok) {
      return buildFallbackReport(
        parsed,
        'error',
        `GitHub API returned HTTP ${repoRes.status}. Open the repository directly on GitHub below to review.`
      );
    }

    const data = (await repoRes.json()) as {
      full_name?: string;
      description?: string | null;
      owner?: { login?: string; avatar_url?: string };
      stargazers_count?: number;
      forks_count?: number;
      open_issues_count?: number;
      subscribers_count?: number;
      language?: string | null;
      license?: { spdx_id?: string | null; name?: string | null } | null;
      homepage?: string | null;
      topics?: string[];
      archived?: boolean;
      fork?: boolean;
      created_at?: string | null;
      pushed_at?: string | null;
    };

    const releasesData =
      releasesRes && releasesRes.ok
        ? ((await releasesRes.json().catch(() => [])) as Array<{
            tag_name?: string;
            body?: string | null;
            assets?: Array<{ name?: string }>;
          }>)
        : [];

    const fullName = data.full_name || parsed.fullName;
    const stars = data.stargazers_count ?? 0;
    const forks = data.forks_count ?? 0;
    const openIssues = data.open_issues_count ?? 0;
    const watchers = data.subscribers_count ?? 0;
    const description = data.description ?? null;
    const licenseName =
      data.license?.spdx_id && data.license.spdx_id !== 'NOASSERTION'
        ? data.license.spdx_id
        : data.license?.name ?? null;
    const homepage = data.homepage?.trim() || null;
    const topics = Array.isArray(data.topics) ? data.topics : [];
    const repoAgeDays = daysSince(data.created_at);
    const daysSincePush = daysSince(data.pushed_at);

    const riskyReleaseAssets: string[] = [];
    let latestReleaseTag: string | null = null;
    if (Array.isArray(releasesData) && releasesData.length > 0) {
      latestReleaseTag = releasesData[0]?.tag_name ?? null;
      for (const rel of releasesData) {
        for (const asset of rel.assets ?? []) {
          if (asset.name && RISKY_ASSET_EXT.test(asset.name)) {
            if (!riskyReleaseAssets.includes(asset.name)) {
              riskyReleaseAssets.push(asset.name);
            }
          }
        }
      }
    }

    // Also inspect release notes & description for executable links or lure terms
    const releaseText = Array.isArray(releasesData)
      ? releasesData.map((r) => `${r.tag_name ?? ''} ${r.body ?? ''}`).join(' ')
      : '';
    const combinedText = `${fullName} ${description ?? ''} ${topics.join(' ')} ${homepage ?? ''} ${releaseText.slice(0, 1200)}`;

    const flags: GitHubRepoFlag[] = [];
    let riskScore = 0;

    // 1. Account & Repo Age
    if (repoAgeDays !== null) {
      if (repoAgeDays < 14) {
        riskScore += 36;
        flags.push({
          id: 'repo-very-new',
          severity: 'high',
          title: `Brand-New Repository (${repoAgeDays} day${repoAgeDays === 1 ? '' : 's'} old)`,
          detail: 'Newly created repos carry elevated risk for impersonation, malware drops, and short-lived phishing campaigns.',
        });
      } else if (repoAgeDays < 60) {
        riskScore += 16;
        flags.push({
          id: 'repo-young',
          severity: 'caution',
          title: `Relatively New Repository (${repoAgeDays} days old)`,
          detail: 'Less than 2 months of history. Review commits, contributors, and open issues carefully.',
        });
      } else if (repoAgeDays >= 365) {
        flags.push({
          id: 'repo-mature',
          severity: 'pass',
          title: `Established Age (${Math.floor(repoAgeDays / 365)}+ year${repoAgeDays >= 730 ? 's' : ''})`,
          detail: `Created on ${data.created_at?.slice(0, 10) ?? 'unknown'}.`,
        });
      }
    }

    // 2. Stars, Forks & Activity
    if (stars >= 1000 || (stars >= 250 && (repoAgeDays ?? 0) >= 180)) {
      flags.push({
        id: 'repo-popular',
        severity: 'pass',
        title: `Strong Community Adoption (${stars.toLocaleString()} stars · ${forks.toLocaleString()} forks)`,
        detail: 'Broad visibility increases the chance bugs or malicious changes are spotted quickly.',
      });
    } else if (stars < 10 && forks < 3 && VIRAL_FREE_CLAIMS.test(combinedText)) {
      riskScore += 28;
      flags.push({
        id: 'repo-low-engagement-lure',
        severity: 'high',
        title: 'Low Engagement + "Free/Viral Tool" Claims',
        detail: `Only ${stars} star${stars === 1 ? '' : 's'} and ${forks} fork${forks === 1 ? '' : 's'} despite advertising free/pro/viral software — classic bait pattern.`,
      });
    } else if (stars < 15 && forks < 5) {
      riskScore += 12;
      flags.push({
        id: 'repo-low-stars',
        severity: 'caution',
        title: `Low Community Signals (${stars} stars · ${forks} forks)`,
        detail: 'Very few stars/forks means limited independent review. Inspect the source code before running.',
      });
    }

    if (data.archived) {
      riskScore += 10;
      flags.push({
        id: 'repo-archived',
        severity: 'caution',
        title: 'Repository Is Archived',
        detail: 'No longer actively maintained; watch out for unpatched security vulnerabilities.',
      });
    } else if (daysSincePush !== null && daysSincePush > 540) {
      riskScore += 14;
      flags.push({
        id: 'repo-abandoned',
        severity: 'caution',
        title: `Inactive / Abandoned (${daysSincePush} days since last push)`,
        detail: 'No code updates in over 18 months. Dependencies may be outdated or insecure.',
      });
    } else if (daysSincePush !== null && daysSincePush <= 90) {
      flags.push({
        id: 'repo-active',
        severity: 'pass',
        title: `Actively Maintained (pushed ${daysSincePush === 0 ? 'today' : `${daysSincePush}d ago`})`,
        detail: 'Recent commit activity detected on GitHub.',
      });
    }

    // 3. License, Homepage & Description
    if (licenseName) {
      flags.push({
        id: 'repo-license',
        severity: 'pass',
        title: `Open-Source License: ${licenseName}`,
        detail: 'Includes a recognized license file.',
      });
    } else {
      riskScore += 12;
      flags.push({
        id: 'repo-no-license',
        severity: 'caution',
        title: 'No Open-Source License Specified',
        detail: 'Missing license metadata is common in throwaway or copied/repackaged repos.',
      });
    }

    if (!description || description.trim().length < 10) {
      riskScore += 8;
      flags.push({
        id: 'repo-no-desc',
        severity: 'info',
        title: 'Missing or Very Short Description',
        detail: 'No clear summary explaining what this repository does.',
      });
    }

    if (homepage) {
      flags.push({
        id: 'repo-homepage',
        severity: 'pass',
        title: 'Official Homepage Listed',
        detail: homepage,
      });
    }

    // 4. Risky Keywords
    let hasKeywordRisk = false;
    for (const rule of RISKY_REPO_KEYWORDS) {
      if (rule.regex.test(`${fullName} ${description ?? ''} ${topics.join(' ')}`)) {
        hasKeywordRisk = true;
        riskScore += rule.weight;
        flags.push({
          id: `repo-kw-${rule.label.replace(/[^a-z0-9]+/g, '-')}`,
          severity: 'high',
          title: `High-Risk Keyword: ${rule.label}`,
          detail: 'Repository name, description, or topics match keywords frequently tied to malware, stealers, or cracked downloads.',
        });
      }
    }

    // 5. Suspicious Release Assets (.exe / .apk / .zip etc.)
    if (riskyReleaseAssets.length > 0) {
      const sampleAssets = riskyReleaseAssets.slice(0, 4).join(', ');
      const elevated =
        hasKeywordRisk ||
        (repoAgeDays !== null && repoAgeDays < 60) ||
        stars < 25 ||
        !licenseName;
      riskScore += elevated ? 32 : 12;
      flags.push({
        id: 'repo-binary-releases',
        severity: elevated ? 'high' : 'caution',
        title: `Binary / Archive Releases Found (${riskyReleaseAssets.length})`,
        detail: elevated
          ? `Ships downloadable binaries/archives (${sampleAssets}) from a low-trust/new/unlicensed or flagged repo — do NOT execute outside a sandbox.`
          : `Offers prebuilt installers/archives (${sampleAssets}). Verify checksums/signatures before running.`,
      });
    }

    const finalScore = Math.max(0, Math.min(100, Math.round(riskScore)));
    let verdict: GitHubRepoVerdict;
    let verdictLabel: GitHubRepoReport['verdictLabel'];
    if (finalScore >= 55) {
      verdict = 'high-risk';
      verdictLabel = 'High Risk / Suspicious';
    } else if (finalScore >= 25) {
      verdict = 'caution';
      verdictLabel = 'Caution — Review Carefully';
    } else {
      verdict = 'established';
      verdictLabel = 'Looks Established';
    }

    // Order flags: high -> caution -> info -> pass
    const order: Record<GitHubRepoFlag['severity'], number> = {
      high: 0,
      caution: 1,
      info: 2,
      pass: 3,
    };
    flags.sort((a, b) => order[a.severity] - order[b.severity]);

    return {
      status: 'ok',
      parsed,
      fullName,
      description,
      ownerLogin: data.owner?.login || parsed.owner,
      ownerAvatarUrl: data.owner?.avatar_url ?? null,
      stars,
      forks,
      openIssues,
      watchers,
      language: data.language ?? null,
      licenseName,
      homepage,
      topics,
      archived: Boolean(data.archived),
      isFork: Boolean(data.fork),
      createdAt: data.created_at ?? null,
      pushedAt: data.pushed_at ?? null,
      repoAgeDays,
      daysSincePush,
      riskyReleaseAssets,
      latestReleaseTag,
      riskScore: finalScore,
      verdict,
      verdictLabel,
      flags,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return buildFallbackReport(
      parsed,
      'error',
      `Network error reaching GitHub API (${(err as Error).message || 'timeout'}). Open Releases and Issues directly on GitHub to inspect safely.`
    );
  }
}
