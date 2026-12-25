import {
  LURE_KEYWORDS,
  RISKY_TLDS,
  SUSPICIOUS_EXTENSIONS,
  TRUSTED_MAJOR_PLATFORMS,
  URL_SHORTENERS,
  VERIFIED_OFFICIAL_DOMAINS,
  WARNING_PATTERNS,
  type ThreatPatternEntry,
  type TrustedPlatformEntry,
  type VerifiedOfficialEntry,
} from '../data/threatDatabase';

export type ScanVerdict = 'verified' | 'caution' | 'high-risk';

export type FindingSeverity = 'pass' | 'info' | 'caution' | 'high';

export interface ScanFinding {
  id: string;
  severity: FindingSeverity;
  points: number;
  category: string;
  title: string;
  detail: string;
}

export interface SafetyScanResult {
  rawInput: string;
  normalizedDisplay: string;
  inputKind: 'url' | 'domain' | 'text';
  detectedProtocol: string | null;
  detectedHost: string | null;
  detectedTld: string | null;
  riskScore: number; // 0-100
  verdict: ScanVerdict;
  verdictLabel:
    | 'Verified Official'
    | 'Trusted Major Platform'
    | 'Caution / Unverified'
    | 'High Risk / Suspicious';
  summary: string;
  matchedOfficial: VerifiedOfficialEntry | null;
  matchedTrustedPlatform: TrustedPlatformEntry | null;
  isSharedHostSubdomain: boolean;
  isImpersonatingBrand: boolean;
  findings: ScanFinding[];
  passedChecks: string[];
  relatedWarnings: ThreatPatternEntry[];
  scannedAt: string;
}

const KNOWN_SAFE_ROOTS = new Map<string, VerifiedOfficialEntry>();
for (const entry of VERIFIED_OFFICIAL_DOMAINS) {
  if (!KNOWN_SAFE_ROOTS.has(entry.domain)) {
    KNOWN_SAFE_ROOTS.set(entry.domain, entry);
  }
}

// Compute Damerau-Levenshtein distance (handles single swaps/transpositions like chatgbt/chatgtp cleanly)
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

function normalizeHomoglyphs(str: string): string {
  return str
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/[\u0430]/g, 'a')
    .replace(/[\u0435]/g, 'e')
    .replace(/[\u043e]/g, 'o')
    .replace(/[\u0440]/g, 'p')
    .replace(/[\u0441]/g, 'c')
    .replace(/[\u0445]/g, 'x')
    .replace(/[\u0456]/g, 'i');
}

function getEffectiveRoot(hostname: string): string {
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  const multiPartTlds = new Set(['co.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'org.uk', 'gov.uk']);
  if (multiPartTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function isSubdomainOrExact(hostname: string, officialDomain: string): boolean {
  const cleanHost = hostname.toLowerCase().replace(/^www\./, '');
  const cleanOfficial = officialDomain.toLowerCase().replace(/^www\./, '');
  return cleanHost === cleanOfficial || cleanHost.endsWith(`.${cleanOfficial}`);
}

interface ParsedInput {
  inputKind: 'url' | 'domain' | 'text';
  protocol: string | null;
  hostname: string | null;
  pathname: string;
  tld: string | null;
  hasAtUserInfo: boolean;
  isIpHost: boolean;
  rawLower: string;
}

function parseUserInput(raw: string): ParsedInput {
  const trimmed = raw.trim();
  const rawLower = trimmed.toLowerCase();
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const looksLikeDomain =
    !hasScheme &&
    !/\s/.test(trimmed) &&
    /^[a-z0-9\u0080-\uffff.-]+\.[a-z]{2,}(?:[/:?#].*)?$/i.test(trimmed);

  let protocol: string | null = null;
  let hostname: string | null = null;
  let pathname = '';
  let hasAtUserInfo = false;

  if (hasScheme || looksLikeDomain) {
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;
    const schemeMatch = trimmed.match(/^([a-z][a-z0-9+.-]*):\/\//i);
    if (schemeMatch) protocol = schemeMatch[1].toLowerCase();
    // Detect '@' before the first path slash (credential/illusion trick)
    const afterScheme = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    const authority = afterScheme.split(/[/?#]/)[0] ?? '';
    if (authority.includes('@')) {
      hasAtUserInfo = true;
    }

    try {
      const parsed = new URL(candidate);
      hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
      pathname = `${parsed.pathname}${parsed.search}`;
    } catch {
      const rawHost = authority.split('@').pop()?.split(':')[0] ?? '';
      hostname = rawHost.toLowerCase().replace(/^www\./, '') || null;
      pathname = afterScheme.slice(authority.length);
    }
  }

  const isIpHost = Boolean(
    hostname && (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':'))
  );

  const tld =
    hostname && !isIpHost && hostname.includes('.')
      ? hostname.split('.').pop()?.toLowerCase() ?? null
      : null;

  return {
    inputKind: hasScheme ? 'url' : looksLikeDomain ? 'domain' : 'text',
    protocol,
    hostname,
    pathname,
    tld,
    hasAtUserInfo,
    isIpHost,
    rawLower,
  };
}

function findVerifiedHostMatch(hostname: string): VerifiedOfficialEntry | null {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  const exact = KNOWN_SAFE_ROOTS.get(clean);
  if (exact) return exact;
  for (const entry of VERIFIED_OFFICIAL_DOMAINS) {
    if (isSubdomainOrExact(clean, entry.domain)) {
      return entry;
    }
  }
  return null;
}

function findExactBrandNameMatch(textLower: string): VerifiedOfficialEntry | null {
  const cleaned = textLower.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  for (const entry of VERIFIED_OFFICIAL_DOMAINS) {
    if (entry.brand.toLowerCase() === cleaned) return entry;
  }
  return null;
}

function findTrustedPlatformMatch(hostname: string): { entry: TrustedPlatformEntry; isSubdomain: boolean } | null {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  for (const entry of TRUSTED_MAJOR_PLATFORMS) {
    if (clean === entry.domain) {
      return { entry, isSubdomain: false };
    }
    if (clean.endsWith(`.${entry.domain}`)) {
      return { entry, isSubdomain: true };
    }
  }
  return null;
}

function detectImpersonation(
  hostname: string | null,
  rawLower: string
): { target: VerifiedOfficialEntry; kind: 'typosquat' | 'brand-in-domain' | 'homoglyph'; detail: string; weight: number } | null {
  // Check core AI brands + Trusted Major Platforms most commonly impersonated
  const trustedAsVerified: VerifiedOfficialEntry[] = TRUSTED_MAJOR_PLATFORMS.map((p) => ({
    id: p.id,
    brand: p.brand,
    domain: p.domain,
    officialUrl: p.officialUrl,
    category: p.category,
    aliases: p.aliases,
  }));
  const seenDomains = new Set<string>();
  const priorityBrands: VerifiedOfficialEntry[] = [];
  for (const entry of [
    ...VERIFIED_OFFICIAL_DOMAINS.filter(
      (e) =>
        e.providerId ||
        [
          'cursor.com',
          'huggingface.co',
          'ollama.com',
          'openrouter.ai',
          'groq.com',
          'canva.com',
          'adobe.com',
          'github.com',
          'antigravity.google',
          'notebooklm.google',
        ].includes(e.domain)
    ),
    ...trustedAsVerified,
  ]) {
    if (!seenDomains.has(entry.domain)) {
      seenDomains.add(entry.domain);
      priorityBrands.push(entry);
    }
  }

  if (hostname) {
    const cleanHost = hostname.toLowerCase().replace(/^www\./, '');
    const rootDomain = getEffectiveRoot(cleanHost);
    const hostBase = rootDomain.split('.')[0] ?? '';
    const normHostBase = normalizeHomoglyphs(hostBase).replace(/-/g, '');
    const hasUnicode = /[^\x00-\x7f]/.test(cleanHost);

    // 1. Punycode / Unicode homoglyph spoofing
    if (cleanHost.includes('xn--') || hasUnicode) {
      for (const entry of priorityBrands) {
        const officialBase = normalizeHomoglyphs(entry.domain.split('.')[0] ?? '').replace(/-/g, '');
        if (officialBase.length >= 4 && editDistance(normHostBase, officialBase) <= 2) {
          return {
            target: entry,
            kind: 'homoglyph',
            weight: 70,
            detail: `Uses non-ASCII / punycode characters resembling verified brand ${entry.brand} (${entry.domain}).`,
          };
        }
      }
    }

    // 2. Single/double character typosquat (e.g., chatgbt.com vs chatgpt.com)
    for (const entry of priorityBrands) {
      const officialRoot = getEffectiveRoot(entry.domain);
      if (isSubdomainOrExact(cleanHost, officialRoot)) continue;

      const officialLabel = officialRoot.split('.')[0] ?? '';
      const normOfficial = normalizeHomoglyphs(officialLabel).replace(/-/g, '');

      // Compare whole SLD directly
      if (normOfficial.length >= 4 && normHostBase.length >= 4) {
        const dist = editDistance(normHostBase, normOfficial);
        const maxAllowed = normOfficial.length >= 7 ? 2 : 1;
        if (dist > 0 && dist <= maxAllowed) {
          return {
            target: entry,
            kind: 'typosquat',
            weight: 66,
            detail: `Domain "${cleanHost}" is only ${dist} character${dist === 1 ? '' : 's'} away from official ${entry.brand} (${entry.domain}) — strong typosquat/phishing signal.`,
          };
        }
      }

      // Check aliases (e.g., chatgbt)
      for (const alias of entry.aliases) {
        const normAlias = alias.toLowerCase().replace(/-/g, '');
        if (normAlias.length >= 5 && normHostBase === normAlias) {
          return {
            target: entry,
            kind: 'typosquat',
            weight: 66,
            detail: `Domain "${cleanHost}" matches a known lookalike spelling for ${entry.brand} (real domain: ${entry.domain}).`,
          };
        }
      }
    }

    // 3. Official brand keyword embedded inside an unrelated domain (e.g., openai-free-download.xyz, midjourney-apk.net, google-login-free.xyz)
    // For shared multi-tenant hosts (e.g., openai-login.vercel.app), inspect the subdomain labels specifically too!
    const matchedShared = findTrustedPlatformMatch(cleanHost);
    const isSharedSub = Boolean(matchedShared?.entry.isMultiTenantHost && matchedShared.isSubdomain);
    const labelToInspect = isSharedSub
      ? cleanHost.slice(0, -(matchedShared!.entry.domain.length + 1)).replace(/[^a-z0-9]/g, '')
      : cleanHost.replace(/[^a-z0-9]/g, '');

    for (const entry of priorityBrands) {
      const officialRoot = getEffectiveRoot(entry.domain);
      if (!isSharedSub && isSubdomainOrExact(cleanHost, officialRoot)) continue;

      const tokens = new Set<string>([
        (officialRoot.split('.')[0] ?? '').replace(/[^a-z0-9]/g, ''),
        entry.brand.toLowerCase().replace(/[^a-z0-9]/g, ''),
        ...entry.aliases.map((a) => a.toLowerCase().replace(/[^a-z0-9]/g, '')),
      ]);

      for (const token of tokens) {
        // Avoid noisy short tokens like "x", "ai", "yi", "suno" inside unrelated words
        if (token.length < 5) continue;
        if (labelToInspect.includes(token)) {
          return {
            target: entry,
            kind: 'brand-in-domain',
            weight: isSharedSub ? 62 : 48,
            detail: isSharedSub
              ? `Shared hosting subdomain "${cleanHost}" embeds the "${token}" brand name. Real ${entry.brand} is hosted at ${entry.domain}.`
              : `Unofficial domain "${cleanHost}" embeds the "${token}" brand name. Real ${entry.brand} is hosted at ${entry.domain}.`,
          };
        }
      }
    }
  } else {
    // Plain-text query mentioning a major brand alongside risky words
    for (const entry of priorityBrands) {
      const token = (entry.domain.split('.')[0] ?? '').toLowerCase();
      if (token.length >= 4 && rawLower.includes(token)) {
        const hasRiskWord =
          SUSPICIOUS_EXTENSIONS.some((ext) => new RegExp(`\\.${ext}\\b|\\b${ext}\\b`, 'i').test(rawLower)) ||
          LURE_KEYWORDS.some((kw) => kw.pattern.test(rawLower));
        if (hasRiskWord) {
          return {
            target: entry,
            kind: 'brand-in-domain',
            weight: 44,
            detail: `References "${entry.brand}" alongside download/lure keywords. Always get ${entry.brand} exclusively from ${entry.domain}.`,
          };
        }
      }
    }
  }

  return null;
}

function findRelatedWarnings(rawLower: string, hostname: string | null, targetBrand?: string): ThreatPatternEntry[] {
  const haystack = `${rawLower} ${hostname ?? ''} ${targetBrand ?? ''}`.toLowerCase();
  const scored = WARNING_PATTERNS.map((pattern) => {
    let hits = 0;
    for (const tag of pattern.tags) {
      if (haystack.includes(tag.toLowerCase())) hits += 2;
    }
    if (pattern.examplePattern.toLowerCase().includes(hostname ?? '___nohost___')) hits += 4;
    return { pattern, hits };
  })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((x) => x.pattern);
  return scored;
}

/**
 * Pure client-side heuristic & database-backed risk analyzer.
 * Never fetches, resolves, or executes the user's submitted URL or text.
 */
export function analyzeAiSafety(rawInput: string): SafetyScanResult {
  const cleaned = rawInput.trim();
  const parsed = parseUserInput(cleaned);
  const findings: ScanFinding[] = [];
  const passedChecks: string[] = [];

  let riskScore = 0;
  let matchedOfficial: VerifiedOfficialEntry | null = null;
  let matchedTrustedPlatform: TrustedPlatformEntry | null = null;
  let isSharedHostSubdomain = false;
  let isImpersonatingBrand = false;

  // 1. Check exact verified AI host match OR Trusted Major Platform allowlist
  if (parsed.hostname && !parsed.hasAtUserInfo) {
    const exactHost = findVerifiedHostMatch(parsed.hostname);
    if (exactHost) {
      matchedOfficial = exactHost;
    }
    const trustedMatch = findTrustedPlatformMatch(parsed.hostname);
    if (trustedMatch) {
      matchedTrustedPlatform = trustedMatch.entry;
      isSharedHostSubdomain = Boolean(trustedMatch.entry.isMultiTenantHost && trustedMatch.isSubdomain);
    }
  }

  // Or exact brand name match (e.g., typing "ChatGPT" or "Google Antigravity")
  if (!matchedOfficial && parsed.inputKind === 'text') {
    const exactBrand = findExactBrandNameMatch(parsed.rawLower);
    if (exactBrand) {
      matchedOfficial = exactBrand;
    }
  }

  const isTrustedHost = Boolean(matchedOfficial || (matchedTrustedPlatform && !isSharedHostSubdomain));

  // 2. Non-HTTPS check
  if (parsed.protocol === 'http') {
    riskScore += 28;
    findings.push({
      id: 'insecure-http',
      severity: 'high',
      points: 28,
      category: 'Transport Security',
      title: 'Unencrypted HTTP Link',
      detail: 'Uses insecure http:// instead of https://. Never enter passwords, API keys, or personal data over unencrypted connections.',
    });
  } else if (parsed.protocol === 'https') {
    passedChecks.push('Uses encrypted HTTPS transport.');
  }

  // 3. Userinfo '@' redirect obfuscation
  if (parsed.hasAtUserInfo) {
    riskScore += 45;
    findings.push({
      id: 'userinfo-at-trick',
      severity: 'high',
      points: 45,
      category: 'URL Obfuscation',
      title: 'Contains "@" Redirect Trick',
      detail: 'Browsers ignore text before "@" when choosing the real destination host—commonly used to disguise phishing sites as trusted AI labs.',
    });
  } else if (parsed.inputKind !== 'text') {
    passedChecks.push('No "@" URL-spoofing trick detected.');
  }

  // 4. Raw IP host check
  if (parsed.isIpHost) {
    riskScore += 36;
    findings.push({
      id: 'raw-ip-host',
      severity: 'high',
      points: 36,
      category: 'Hosting Anomaly',
      title: 'Raw IP Address Instead of Domain',
      detail: 'Legitimate consumer AI services operate on verified HTTPS domains, not raw IP addresses.',
    });
  }

  // 5. URL shortener check
  if (parsed.hostname && URL_SHORTENERS.has(parsed.hostname)) {
    riskScore += 24;
    findings.push({
      id: 'url-shortener',
      severity: 'caution',
      points: 24,
      category: 'Hidden Destination',
      title: 'Shortened Link Hides True Domain',
      detail: `"${parsed.hostname}" masks the real target website. Avoid entering credentials or downloading files through shortened links.`,
    });
  }

  // 6. Punycode / IDN homoglyph check
  if (parsed.hostname && (parsed.hostname.includes('xn--') || /[^\x00-\x7f]/.test(parsed.hostname))) {
    riskScore += 30;
    findings.push({
      id: 'punycode-domain',
      severity: 'high',
      points: 30,
      category: 'Character Spoofing',
      title: 'Internationalized / Punycode Characters',
      detail: 'Non-ASCII or `xn--` punycode domains can visually imitate trusted brands with lookalike characters.',
    });
  } else if (parsed.hostname) {
    passedChecks.push('Standard ASCII domain characters (no punycode spoofing).');
  }

  // 7. Excessive subdomains check
  if (parsed.hostname && !parsed.isIpHost && !isTrustedHost) {
    const parts = parsed.hostname.split('.').filter(Boolean);
    if (parts.length >= 4) {
      riskScore += 20;
      findings.push({
        id: 'deep-subdomains',
        severity: 'caution',
        points: 20,
        category: 'Structure Anomaly',
        title: 'Unusually Deep Subdomain Chain',
        detail: `Domain has ${parts.length} nested segments (${parsed.hostname}), a frequent trick to hide the real root host.`,
      });
    }
  }

  // 8. Suspicious file extension / unofficial download flag
  const extMatches = new Set<string>();
  const scanTargetForExt = `${parsed.pathname} ${parsed.inputKind === 'text' ? parsed.rawLower : ''} ${parsed.hostname ?? ''}`;
  for (const ext of SUSPICIOUS_EXTENSIONS) {
    const dotRegex = new RegExp(`\\.${ext}(?:$|[?#&/\\s])`, 'i');
    const tokenRegex = new RegExp(`[-_\\s]${ext}(?:$|[.\\-_/\\s])`, 'i');
    if (dotRegex.test(scanTargetForExt) || (['apk', 'xapk', 'exe', 'msi', 'crx', 'keygen'].includes(ext) && tokenRegex.test(scanTargetForExt))) {
      extMatches.add(ext.toUpperCase());
    }
  }
  if (extMatches.size > 0) {
    const extList = Array.from(extMatches).join(', ');
    const weight = isTrustedHost ? 12 : 30;
    riskScore += weight;
    findings.push({
      id: 'risky-download-ext',
      severity: isTrustedHost ? 'caution' : 'high',
      points: weight,
      category: 'Download Risk',
      title: `Executable / Archive Indicator (${extList})`,
      detail: isTrustedHost
        ? `Even on an official domain, verify the file hash/signature before launching ${extList} installers.`
        : `Mentions downloadable binary/archive type (${extList}). Unofficial AI installers and APKs frequently distribute malware.`,
    });
  } else {
    passedChecks.push('No risky installer or APK file extensions detected.');
  }

  // 9. Spammy / high-abuse TLD check (only when not on verified/trusted list)
  if (parsed.tld && !isTrustedHost && !matchedTrustedPlatform && RISKY_TLDS.has(parsed.tld)) {
    riskScore += 20;
    findings.push({
      id: 'risky-tld',
      severity: 'caution',
      points: 20,
      category: 'Domain Reputation',
      title: `High-Abuse Top-Level Domain (.${parsed.tld})`,
      detail: `The ".${parsed.tld}" domain ending is inexpensive and disproportionately used by disposable phishing and fake-download campaigns.`,
    });
  } else if (parsed.tld && !RISKY_TLDS.has(parsed.tld)) {
    passedChecks.push(`Domain ending (.${parsed.tld}) is not on the high-abuse TLD list.`);
  }

  // 10. Lure / cracked / drainer keywords
  const matchedLures = LURE_KEYWORDS.filter((kw) => kw.pattern.test(parsed.rawLower));
  for (const lure of matchedLures) {
    riskScore += lure.weight;
    findings.push({
      id: `lure-${lure.term.replace(/\s+/g, '-')}`,
      severity: lure.weight >= 30 ? 'high' : 'caution',
      points: lure.weight,
      category: 'Scam Keyword',
      title: `Suspicious Phrase: "${lure.term}"`,
      detail: lure.reason,
    });
  }
  if (matchedLures.length === 0) {
    passedChecks.push('No cracked, mod APK, or crypto-drainer keywords found.');
  }

  // 11. Impersonation / typosquat / brand-in-domain check (skip only for genuine non-shared-host trusted matches)
  if (!isTrustedHost) {
    const impersonation = detectImpersonation(parsed.hostname, parsed.rawLower);
    if (impersonation) {
      isImpersonatingBrand = true;
      matchedOfficial = impersonation.target;
      riskScore += impersonation.weight;
      findings.push({
        id: `impersonation-${impersonation.kind}`,
        severity: impersonation.weight >= 48 ? 'high' : 'caution',
        points: impersonation.weight,
        category: 'Brand Impersonation',
        title:
          impersonation.kind === 'typosquat'
            ? `Possible Typosquat of ${impersonation.target.brand}`
            : impersonation.kind === 'homoglyph'
            ? `Possible Homoglyph Spoof of ${impersonation.target.brand}`
            : `Unofficial Use of ${impersonation.target.brand} Name`,
        detail: impersonation.detail,
      });
    } else {
      passedChecks.push('No close typosquat match found against our verified brand & major platform lists.');
    }
  }

  // 12. Verified Official / Trusted Major Platform baseline vs Unverified baseline
  if (matchedOfficial && !isImpersonatingBrand && findings.every((f) => f.severity !== 'high')) {
    if (parsed.protocol !== 'http') {
      findings.unshift({
        id: 'verified-official-match',
        severity: 'pass',
        points: 0,
        category: 'Official Registry',
        title: `Matches Verified Official ${matchedOfficial.brand}`,
        detail: `Confirmed against AI Pulse's curated official domain registry (${matchedOfficial.domain}).`,
      });
    }
  } else if (
    matchedTrustedPlatform &&
    !isImpersonatingBrand &&
    findings.every((f) => f.severity !== 'high') &&
    parsed.protocol !== 'http'
  ) {
    if (isSharedHostSubdomain) {
      riskScore = Math.max(riskScore, 8);
      findings.unshift({
        id: 'trusted-shared-platform',
        severity: 'info',
        points: 8,
        category: 'Trusted Platform',
        title: `Hosted on Trusted Major Platform (${matchedTrustedPlatform.domain})`,
        detail: `No impersonation or lure keywords detected. Because anyone can deploy apps on ${matchedTrustedPlatform.domain} subdomains, still verify the publisher before signing in.`,
      });
    } else {
      findings.unshift({
        id: 'trusted-major-platform',
        severity: 'pass',
        points: 0,
        category: 'Trusted Platform',
        title: `Trusted Major Platform: ${matchedTrustedPlatform.brand}`,
        detail: `Recognized established global domain (${matchedTrustedPlatform.domain}). You can still run a live threat-database check or external scan below.`,
      });
    }
  } else if (!matchedOfficial && !matchedTrustedPlatform && riskScore < 26) {
    // Unknown/unverified site should never pretend to be "Verified Official"
    riskScore = Math.max(riskScore, 26);
    findings.push({
      id: 'unverified-entity',
      severity: 'info',
      points: 26,
      category: 'Registry Status',
      title: 'Not in AI Pulse Verified Official List',
      detail: 'No major red flags were triggered, but this domain/name is not verified by AI Pulse. Research independent reviews before signing in or paying.',
    });
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(riskScore)));

  let verdict: ScanVerdict;
  let verdictLabel: SafetyScanResult['verdictLabel'];
  let summary: string;

  if (matchedOfficial && !isImpersonatingBrand && finalScore < 20) {
    verdict = 'verified';
    verdictLabel = 'Verified Official';
    summary = `Matches AI Pulse's verified official record for ${matchedOfficial.brand} (${matchedOfficial.domain}). Always confirm your browser address bar matches exactly before signing in.`;
  } else if (matchedTrustedPlatform && !isImpersonatingBrand && finalScore <= 10) {
    verdict = 'verified';
    verdictLabel = 'Trusted Major Platform';
    summary = isSharedHostSubdomain
      ? `Hosted on trusted platform ${matchedTrustedPlatform.domain} with no obvious impersonation red flags. Still confirm who published this specific subdomain before signing in.`
      : `Matches AI Pulse's allowlist of established global platforms (${matchedTrustedPlatform.domain}). Run a live threat scan or open external reports below anytime.`;
  } else if (finalScore >= 55) {
    verdict = 'high-risk';
    verdictLabel = 'High Risk / Suspicious';
    summary = isImpersonatingBrand && matchedOfficial
      ? `Multiple red flags suggest potential impersonation of ${matchedOfficial.brand}. Do NOT enter passwords, connect a wallet, or install files from this source.`
      : 'High-risk patterns detected. Do NOT download executables/APKs, sign in, or share API keys until verified independently.';
  } else {
    verdict = 'caution';
    verdictLabel = 'Caution / Unverified';
    summary =
      'Unverified source or minor risk indicators found. Double-check the publisher, privacy policy, and exact HTTPS domain before sharing data.';
  }

  // Sort findings: high first, then caution, info, pass
  const severityOrder: Record<FindingSeverity, number> = {
    high: 0,
    caution: 1,
    info: 2,
    pass: 3,
  };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const relatedWarnings = findRelatedWarnings(
    parsed.rawLower,
    parsed.hostname,
    matchedOfficial?.brand
  );

  return {
    rawInput: cleaned,
    normalizedDisplay: parsed.hostname
      ? `${parsed.protocol ?? 'https'}://${parsed.hostname}${parsed.pathname}`
      : cleaned,
    inputKind: parsed.inputKind,
    detectedProtocol: parsed.protocol,
    detectedHost: parsed.hostname,
    detectedTld: parsed.tld,
    riskScore: finalScore,
    verdict,
    verdictLabel,
    summary,
    matchedOfficial,
    matchedTrustedPlatform,
    isSharedHostSubdomain,
    isImpersonatingBrand,
    findings,
    passedChecks,
    relatedWarnings,
    scannedAt: new Date().toISOString(),
  };
}
