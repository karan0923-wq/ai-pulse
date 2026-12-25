export type ThreatIntelProviderId = 'gsb' | 'vt' | 'urlscan';

export const THREAT_INTEL_KEYS = {
  gsb: 'ai_pulse_gsb_key',
  vt: 'ai_pulse_vt_key',
  urlscan: 'ai_pulse_urlscan_key',
} as const;

export interface ThreatIntelConfig {
  gsbKey: string;
  vtKey: string;
  urlscanKey: string;
}

export interface ThreatIntelProviderMeta {
  id: ThreatIntelProviderId;
  storageKey: string;
  label: string;
  shortLabel: string;
  endpointLabel: string;
  placeholder: string;
  helpLabel: string;
  helpUrl: string;
  corsNote: string;
}

export const THREAT_INTEL_META: Record<ThreatIntelProviderId, ThreatIntelProviderMeta> = {
  gsb: {
    id: 'gsb',
    storageKey: THREAT_INTEL_KEYS.gsb,
    label: 'Google Safe Browsing API v4',
    shortLabel: 'Google Safe Browsing',
    endpointLabel: 'safebrowsing.googleapis.com/v4/threatMatches:find',
    placeholder: 'AIza...',
    helpLabel: 'Get free key (Google Cloud / Safe Browsing) ↗',
    helpUrl: 'https://developers.google.com/safe-browsing/v4/get-started',
    corsNote: 'Works directly in browsers via CORS. Checks MALWARE, SOCIAL_ENGINEERING, UNWANTED_SOFTWARE & PHA.',
  },
  vt: {
    id: 'vt',
    storageKey: THREAT_INTEL_KEYS.vt,
    label: 'VirusTotal API v3',
    shortLabel: 'VirusTotal',
    endpointLabel: 'virustotal.com/api/v3/urls',
    placeholder: '64-character hex API key',
    helpLabel: 'Get free key at VirusTotal ↗',
    helpUrl: 'https://www.virustotal.com/gui/join-us',
    corsNote: 'Free tier allows 4 lookups/min. If VirusTotal blocks browser CORS, AI Pulse falls back cleanly to the direct report link.',
  },
  urlscan: {
    id: 'urlscan',
    storageKey: THREAT_INTEL_KEYS.urlscan,
    label: 'URLScan.io API',
    shortLabel: 'URLScan.io',
    endpointLabel: 'urlscan.io/api/v1/scan/',
    placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    helpLabel: 'Get free key at URLScan.io ↗',
    helpUrl: 'https://urlscan.io/user/signup',
    corsNote: 'Submits unlisted scans & returns report/screenshot links. Handles CORS or 429 rate limits gracefully.',
  },
};

export type ProviderCheckStatus =
  | 'clean'
  | 'flagged'
  | 'submitted'
  | 'skipped-no-key'
  | 'skipped-cors-or-rate-limit'
  | 'error';

export interface ThreatIntelProviderResult {
  provider: ThreatIntelProviderId;
  label: string;
  status: ProviderCheckStatus;
  summary: string;
  threatTypes?: string[];
  maliciousCount?: number;
  suspiciousCount?: number;
  totalEngines?: number;
  reportUrl?: string;
  screenshotUrl?: string;
  scanUuid?: string;
  checkedAt: string;
}

export interface ExternalReportLinks {
  virusTotalUrl: string;
  googleTransparencyUrl: string;
  urlScanSearchUrl: string;
}

export interface ThreatIntelTestResult {
  ok: boolean;
  message: string;
  corsBlocked?: boolean;
}

export function loadThreatIntelConfig(): ThreatIntelConfig {
  try {
    return {
      gsbKey: (localStorage.getItem(THREAT_INTEL_KEYS.gsb) ?? '').trim(),
      vtKey: (localStorage.getItem(THREAT_INTEL_KEYS.vt) ?? '').trim(),
      urlscanKey: (localStorage.getItem(THREAT_INTEL_KEYS.urlscan) ?? '').trim(),
    };
  } catch {
    return { gsbKey: '', vtKey: '', urlscanKey: '' };
  }
}

export function saveThreatIntelKey(provider: ThreatIntelProviderId, rawKey: string): void {
  try {
    const key = THREAT_INTEL_KEYS[provider];
    const trimmed = rawKey.trim();
    if (trimmed) localStorage.setItem(key, trimmed);
    else localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage contexts
  }
}

export function clearThreatIntelKey(provider: ThreatIntelProviderId): void {
  try {
    localStorage.removeItem(THREAT_INTEL_KEYS[provider]);
  } catch {
    // Ignore restricted storage contexts
  }
}

export function countConfiguredThreatIntelKeys(config: ThreatIntelConfig): number {
  return [config.gsbKey, config.vtKey, config.urlscanKey].filter((k) => k.trim().length > 0).length;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function normalizeUrlForApis(rawInput: string, detectedHost: string | null): string | null {
  const trimmed = rawInput.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).toString();
    } catch {
      return trimmed;
    }
  }
  if (detectedHost) {
    try {
      return new URL(`https://${trimmed}`).toString();
    } catch {
      return `https://${detectedHost}/`;
    }
  }
  return null;
}

export function buildExternalReportLinks(
  rawInput: string,
  detectedHost: string | null
): ExternalReportLinks {
  const normalizedUrl = normalizeUrlForApis(rawInput, detectedHost);
  const queryTarget = normalizedUrl ?? rawInput.trim();

  const virusTotalUrl = normalizedUrl
    ? `https://www.virustotal.com/gui/url/${encodeBase64Url(normalizedUrl)}`
    : detectedHost
    ? `https://www.virustotal.com/gui/domain/${encodeURIComponent(detectedHost)}`
    : `https://www.virustotal.com/gui/search/${encodeURIComponent(queryTarget)}`;

  const googleTransparencyUrl = `https://transparencyreport.google.com/safe-browsing/search?url=${encodeURIComponent(queryTarget)}`;

  const urlScanSearchUrl = detectedHost
    ? `https://urlscan.io/search/#domain:${encodeURIComponent(detectedHost)}`
    : `https://urlscan.io/search/#${encodeURIComponent(queryTarget)}`;

  return {
    virusTotalUrl,
    googleTransparencyUrl,
    urlScanSearchUrl,
  };
}

function isLikelyCorsOrNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    return /failed to fetch|networkerror|cors|load failed|aborted/i.test(err.message);
  }
  return false;
}

async function safeFetch(url: string, init: RequestInit, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkGoogleSafeBrowsing(
  targetUrl: string,
  apiKey: string
): Promise<ThreatIntelProviderResult> {
  const now = new Date().toISOString();
  const label = THREAT_INTEL_META.gsb.shortLabel;
  if (!apiKey.trim()) {
    return {
      provider: 'gsb',
      label,
      status: 'skipped-no-key',
      summary: 'No Google Safe Browsing API key configured.',
      checkedAt: now,
    };
  }

  const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey.trim())}`;
  try {
    const res = await safeFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client: { clientId: 'ai-pulse-dashboard', clientVersion: '1.0.0' },
        threatInfo: {
          threatTypes: [
            'MALWARE',
            'SOCIAL_ENGINEERING',
            'UNWANTED_SOFTWARE',
            'POTENTIALLY_HARMFUL_APPLICATION',
          ],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: [{ url: targetUrl }],
        },
      }),
    });

    if (res.status === 429) {
      return {
        provider: 'gsb',
        label,
        status: 'skipped-cors-or-rate-limit',
        summary: 'Rate limit reached (429) on Google Safe Browsing — open Google Transparency Report below.',
        checkedAt: now,
      };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const errMsg =
        errBody?.error?.message || `HTTP ${res.status} — check that your key has Safe Browsing API enabled.`;
      return {
        provider: 'gsb',
        label,
        status: 'error',
        summary: errMsg,
        checkedAt: now,
      };
    }

    const data = (await res.json()) as {
      matches?: Array<{ threatType?: string; platformType?: string }>;
    };
    const matches = Array.isArray(data.matches) ? data.matches : [];
    const reportUrl = `https://transparencyreport.google.com/safe-browsing/search?url=${encodeURIComponent(targetUrl)}`;

    if (matches.length > 0) {
      const threatTypes = Array.from(
        new Set(matches.map((m) => m.threatType || 'UNKNOWN_THREAT'))
      );
      return {
        provider: 'gsb',
        label,
        status: 'flagged',
        threatTypes,
        maliciousCount: matches.length,
        reportUrl,
        summary: `Flagged by Google Safe Browsing for: ${threatTypes.join(', ')}.`,
        checkedAt: now,
      };
    }

    return {
      provider: 'gsb',
      label,
      status: 'clean',
      threatTypes: [],
      maliciousCount: 0,
      reportUrl,
      summary: 'No matches found across MALWARE, SOCIAL_ENGINEERING, UNWANTED_SOFTWARE, or PHA lists.',
      checkedAt: now,
    };
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      return {
        provider: 'gsb',
        label,
        status: 'skipped-cors-or-rate-limit',
        summary: 'Network/CORS interruption contacting Google Safe Browsing — open full report directly below.',
        checkedAt: now,
      };
    }
    return {
      provider: 'gsb',
      label,
      status: 'error',
      summary: (err as Error).message || 'Unexpected Safe Browsing error.',
      checkedAt: now,
    };
  }
}

export async function checkVirusTotal(
  targetUrl: string,
  apiKey: string
): Promise<ThreatIntelProviderResult> {
  const now = new Date().toISOString();
  const label = THREAT_INTEL_META.vt.shortLabel;
  if (!apiKey.trim()) {
    return {
      provider: 'vt',
      label,
      status: 'skipped-no-key',
      summary: 'No VirusTotal API key configured.',
      checkedAt: now,
    };
  }

  const urlId = encodeBase64Url(targetUrl);
  const reportUrl = `https://www.virustotal.com/gui/url/${urlId}`;

  try {
    const lookupRes = await safeFetch(
      `https://www.virustotal.com/api/v3/urls/${urlId}`,
      {
        method: 'GET',
        headers: {
          'x-apikey': apiKey.trim(),
          Accept: 'application/json',
        },
      }
    );

    if (lookupRes.status === 429) {
      return {
        provider: 'vt',
        label,
        status: 'skipped-cors-or-rate-limit',
        summary: 'VirusTotal rate limit reached (429) — open full report directly below.',
        reportUrl,
        checkedAt: now,
      };
    }

    if (lookupRes.status === 401 || lookupRes.status === 403) {
      return {
        provider: 'vt',
        label,
        status: 'error',
        summary: `VirusTotal rejected API key (HTTP ${lookupRes.status}). Verify your key in Threat Intel APIs.`,
        reportUrl,
        checkedAt: now,
      };
    }

    if (lookupRes.status === 404) {
      // Submit URL to VirusTotal for fresh analysis
      const submitRes = await safeFetch('https://www.virustotal.com/api/v3/urls', {
        method: 'POST',
        headers: {
          'x-apikey': apiKey.trim(),
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({ url: targetUrl }).toString(),
      });

      if (submitRes.status === 429) {
        return {
          provider: 'vt',
          label,
          status: 'skipped-cors-or-rate-limit',
          summary: 'VirusTotal rate limit reached (429) during submission — open full report below.',
          reportUrl,
          checkedAt: now,
        };
      }

      if (submitRes.ok) {
        return {
          provider: 'vt',
          label,
          status: 'submitted',
          reportUrl,
          summary: 'Submitted URL to VirusTotal for fresh analysis. Open the report link in a moment for vendor results.',
          checkedAt: now,
        };
      }

      return {
        provider: 'vt',
        label,
        status: 'error',
        reportUrl,
        summary: `VirusTotal submission returned HTTP ${submitRes.status}. Open full report below.`,
        checkedAt: now,
      };
    }

    if (!lookupRes.ok) {
      return {
        provider: 'vt',
        label,
        status: 'error',
        reportUrl,
        summary: `VirusTotal lookup failed (HTTP ${lookupRes.status}).`,
        checkedAt: now,
      };
    }

    const payload = (await lookupRes.json()) as {
      data?: {
        attributes?: {
          last_analysis_stats?: {
            malicious?: number;
            suspicious?: number;
            harmless?: number;
            undetected?: number;
            timeout?: number;
          };
        };
      };
    };

    const stats = payload?.data?.attributes?.last_analysis_stats;
    const malicious = stats?.malicious ?? 0;
    const suspicious = stats?.suspicious ?? 0;
    const harmless = stats?.harmless ?? 0;
    const undetected = stats?.undetected ?? 0;
    const timeout = stats?.timeout ?? 0;
    const total = malicious + suspicious + harmless + undetected + timeout;
    const flagged = malicious + suspicious;

    if (flagged > 0) {
      return {
        provider: 'vt',
        label,
        status: 'flagged',
        maliciousCount: malicious,
        suspiciousCount: suspicious,
        totalEngines: total || flagged,
        reportUrl,
        summary: `Flagged by ${flagged}/${total || flagged} engines (${malicious} malicious, ${suspicious} suspicious).`,
        checkedAt: now,
      };
    }

    return {
      provider: 'vt',
      label,
      status: 'clean',
      maliciousCount: 0,
      suspiciousCount: 0,
      totalEngines: total,
      reportUrl,
      summary: `${total > 0 ? `0/${total}` : '0'} security vendors flagged this URL.`,
      checkedAt: now,
    };
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      return {
        provider: 'vt',
        label,
        status: 'skipped-cors-or-rate-limit',
        reportUrl,
        summary: 'CORS blocked by provider in browser or rate limit reached — open full report directly below.',
        checkedAt: now,
      };
    }
    return {
      provider: 'vt',
      label,
      status: 'error',
      reportUrl,
      summary: (err as Error).message || 'Unexpected VirusTotal error.',
      checkedAt: now,
    };
  }
}

export async function checkUrlScan(
  targetUrl: string,
  detectedHost: string | null,
  apiKey: string
): Promise<ThreatIntelProviderResult> {
  const now = new Date().toISOString();
  const label = THREAT_INTEL_META.urlscan.shortLabel;
  const fallbackSearch = detectedHost
    ? `https://urlscan.io/search/#domain:${encodeURIComponent(detectedHost)}`
    : `https://urlscan.io/search/#${encodeURIComponent(targetUrl)}`;

  if (!apiKey.trim()) {
    return {
      provider: 'urlscan',
      label,
      status: 'skipped-no-key',
      summary: 'No URLScan.io API key configured.',
      checkedAt: now,
    };
  }

  try {
    const res = await safeFetch('https://urlscan.io/api/v1/scan/', {
      method: 'POST',
      headers: {
        'API-Key': apiKey.trim(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        visibility: 'unlisted',
      }),
    });

    if (res.status === 429) {
      return {
        provider: 'urlscan',
        label,
        status: 'skipped-cors-or-rate-limit',
        reportUrl: fallbackSearch,
        summary: 'URLScan.io rate limit reached (429) — open full report directly below.',
        checkedAt: now,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        provider: 'urlscan',
        label,
        status: 'error',
        reportUrl: fallbackSearch,
        summary: `URLScan.io rejected API key (HTTP ${res.status}).`,
        checkedAt: now,
      };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      return {
        provider: 'urlscan',
        label,
        status: 'error',
        reportUrl: fallbackSearch,
        summary: errBody?.message || `URLScan.io returned HTTP ${res.status}.`,
        checkedAt: now,
      };
    }

    const data = (await res.json()) as {
      uuid?: string;
      result?: string;
      message?: string;
    };

    const reportUrl = data.result || (data.uuid ? `https://urlscan.io/result/${data.uuid}/` : fallbackSearch);
    const screenshotUrl = data.uuid ? `https://urlscan.io/screenshots/${data.uuid}.png` : undefined;

    return {
      provider: 'urlscan',
      label,
      status: 'submitted',
      reportUrl,
      screenshotUrl,
      scanUuid: data.uuid,
      summary: 'Unlisted scan started on URLScan.io. Report & screenshot are usually ready in 10–15 seconds.',
      checkedAt: now,
    };
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      return {
        provider: 'urlscan',
        label,
        status: 'skipped-cors-or-rate-limit',
        reportUrl: fallbackSearch,
        summary: 'CORS blocked by provider in browser or rate limit reached — open full report directly below.',
        checkedAt: now,
      };
    }
    return {
      provider: 'urlscan',
      label,
      status: 'error',
      reportUrl: fallbackSearch,
      summary: (err as Error).message || 'Unexpected URLScan.io error.',
      checkedAt: now,
    };
  }
}

export async function fetchUrlScanResult(uuid: string): Promise<ThreatIntelProviderResult> {
  const now = new Date().toISOString();
  const label = THREAT_INTEL_META.urlscan.shortLabel;
  const reportUrl = `https://urlscan.io/result/${uuid}/`;
  const screenshotUrl = `https://urlscan.io/screenshots/${uuid}.png`;

  try {
    const res = await safeFetch(`https://urlscan.io/api/v1/result/${uuid}/`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) {
      return {
        provider: 'urlscan',
        label,
        status: 'submitted',
        reportUrl,
        screenshotUrl,
        scanUuid: uuid,
        summary: 'Scan is still processing on URLScan.io — check again in a few seconds.',
        checkedAt: now,
      };
    }
    if (!res.ok) {
      return {
        provider: 'urlscan',
        label,
        status: 'error',
        reportUrl,
        scanUuid: uuid,
        summary: `URLScan.io result lookup returned HTTP ${res.status}.`,
        checkedAt: now,
      };
    }
    const data = (await res.json()) as {
      verdicts?: {
        overall?: {
          malicious?: boolean;
          score?: number;
          categories?: string[];
        };
      };
      task?: {
        screenshotURL?: string;
      };
    };
    const overall = data.verdicts?.overall;
    const isMalicious = Boolean(overall?.malicious) || (overall?.score ?? 0) >= 50;
    const shot = data.task?.screenshotURL || screenshotUrl;

    return {
      provider: 'urlscan',
      label,
      status: isMalicious ? 'flagged' : 'clean',
      threatTypes: overall?.categories,
      reportUrl,
      screenshotUrl: shot,
      scanUuid: uuid,
      summary: isMalicious
        ? `URLScan.io verdict: malicious/suspicious (score: ${overall?.score ?? 'flagged'}).`
        : `URLScan.io verdict: clean (score: ${overall?.score ?? 0}).`,
      checkedAt: now,
    };
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      return {
        provider: 'urlscan',
        label,
        status: 'skipped-cors-or-rate-limit',
        reportUrl,
        scanUuid: uuid,
        summary: 'CORS blocked result fetch in browser — open the URLScan.io report directly.',
        checkedAt: now,
      };
    }
    return {
      provider: 'urlscan',
      label,
      status: 'error',
      reportUrl,
      scanUuid: uuid,
      summary: (err as Error).message || 'Could not retrieve URLScan.io result.',
      checkedAt: now,
    };
  }
}

export async function testThreatIntelKey(
  provider: ThreatIntelProviderId,
  apiKey: string
): Promise<ThreatIntelTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Paste an API key first.' };
  }

  if (provider === 'gsb') {
    const result = await checkGoogleSafeBrowsing('https://example.com/', trimmed);
    if (result.status === 'clean' || result.status === 'flagged') {
      return { ok: true, message: 'Connected! Google Safe Browsing API v4 responded cleanly.' };
    }
    return {
      ok: false,
      corsBlocked: result.status === 'skipped-cors-or-rate-limit',
      message: result.summary,
    };
  }

  if (provider === 'vt') {
    const result = await checkVirusTotal('https://example.com/', trimmed);
    if (result.status === 'clean' || result.status === 'flagged' || result.status === 'submitted') {
      return { ok: true, message: 'Connected! VirusTotal API v3 accepted your key.' };
    }
    return {
      ok: false,
      corsBlocked: result.status === 'skipped-cors-or-rate-limit',
      message: result.summary,
    };
  }

  // URLScan.io lightweight quota check
  try {
    const res = await safeFetch('https://urlscan.io/user/quotas/', {
      method: 'GET',
      headers: {
        'API-Key': trimmed,
        Accept: 'application/json',
      },
    });
    if (res.status === 429) {
      return { ok: false, corsBlocked: true, message: 'Rate limit reached (429) on URLScan.io.' };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: `URLScan.io rejected this key (HTTP ${res.status}).` };
    }
    if (res.ok) {
      return { ok: true, message: 'Connected! URLScan.io API key verified.' };
    }
    return { ok: false, message: `URLScan.io returned HTTP ${res.status}.` };
  } catch (err) {
    if (isLikelyCorsOrNetworkError(err)) {
      return {
        ok: false,
        corsBlocked: true,
        message: 'Key saved locally, but browser CORS blocked direct test against URLScan.io. Use one-click search reports anytime.',
      };
    }
    return { ok: false, message: (err as Error).message || 'Could not verify URLScan.io key.' };
  }
}

export async function runHybridThreatIntelChecks(
  rawInput: string,
  detectedHost: string | null,
  config: ThreatIntelConfig
): Promise<ThreatIntelProviderResult[]> {
  const targetUrl = normalizeUrlForApis(rawInput, detectedHost);
  if (!targetUrl) {
    return [];
  }

  const tasks: Array<Promise<ThreatIntelProviderResult>> = [];
  if (config.gsbKey.trim()) {
    tasks.push(checkGoogleSafeBrowsing(targetUrl, config.gsbKey));
  }
  if (config.vtKey.trim()) {
    tasks.push(checkVirusTotal(targetUrl, config.vtKey));
  }
  if (config.urlscanKey.trim()) {
    tasks.push(checkUrlScan(targetUrl, detectedHost, config.urlscanKey));
  }

  if (tasks.length === 0) return [];
  return Promise.all(tasks);
}
