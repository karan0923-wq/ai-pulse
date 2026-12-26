import type { AIModel, ChangelogUpdate } from '../types/aiPulse';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const SUPABASE_ACCESS_TOKEN_KEY = 'ai_pulse_sb_access_token_v1';
export const SUPABASE_REFRESH_TOKEN_KEY = 'ai_pulse_sb_refresh_token_v1';
export const SESSION_EXPIRED_MESSAGE = 'Session expired — please sign in again';

export function saveSupabaseSessionTokens(
  accessToken: string | null | undefined,
  refreshToken?: string | null
): void {
  try {
    if (!accessToken) {
      localStorage.removeItem(SUPABASE_ACCESS_TOKEN_KEY);
      localStorage.removeItem(SUPABASE_REFRESH_TOKEN_KEY);
      return;
    }
    localStorage.setItem(SUPABASE_ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) {
      localStorage.setItem(SUPABASE_REFRESH_TOKEN_KEY, refreshToken);
    }
  } catch {
    // Ignore storage limits
  }
}

export function getStoredSupabaseAccessToken(): string | null {
  try {
    return localStorage.getItem(SUPABASE_ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredSupabaseRefreshToken(): string | null {
  try {
    return localStorage.getItem(SUPABASE_REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function isJwtExpiringSoon(token: string, skewSeconds = 60): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return false;
  }
}

let inFlightRefresh: Promise<string | null> | null = null;

/**
 * Refreshes the expired Supabase access token using the stored refresh_token
 * (`POST /auth/v1/token?grant_type=refresh_token`). Deduplicates concurrent calls.
 */
export async function refreshSupabaseAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const refreshToken = getStoredSupabaseRefreshToken();
  if (!refreshToken) return null;

  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY!,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
      };
      if (!data.access_token) return null;
      saveSupabaseSessionTokens(data.access_token, data.refresh_token ?? refreshToken);
      return data.access_token;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

/**
 * Returns a fresh Supabase access token, proactively refreshing if expired or expiring within 60s.
 */
export async function getFreshSupabaseAccessToken(): Promise<string | null> {
  const token = getStoredSupabaseAccessToken();
  if (!token) return null;
  if (!isJwtExpiringSoon(token, 60)) return token;
  const refreshed = await refreshSupabaseAccessToken();
  return refreshed ?? token;
}

export interface SupabaseAuthFetchResult {
  response: Response;
  sessionExpired: boolean;
}

/**
 * Authenticated Supabase REST fetch wrapper:
 * 1. Fetches a fresh access token before calling (auto-refresh if expiring soon).
 * 2. If the response returns 401 or PGRST303 ("JWT expired"), refreshes the session once
 *    and retries the request automatically with the new Bearer token.
 */
export async function supabaseAuthFetch(
  url: string,
  init: RequestInit = {}
): Promise<SupabaseAuthFetchResult> {
  const buildHeaders = (bearer: string | null) => {
    const base = new Headers(init.headers ?? {});
    if (!base.has('apikey')) base.set('apikey', SUPABASE_ANON_KEY ?? '');
    base.set('Authorization', `Bearer ${bearer || SUPABASE_ANON_KEY || ''}`);
    return base;
  };

  let token = await getFreshSupabaseAccessToken();
  let res = await fetch(url, { ...init, headers: buildHeaders(token) });

  if (res.status === 401) {
    const cloneText = await res.clone().text().catch(() => '');
    const isJwtError =
      res.status === 401 || /PGRST303|JWT expired|invalid jwt/i.test(cloneText);
    if (isJwtError) {
      const refreshed = await refreshSupabaseAccessToken();
      if (refreshed) {
        token = refreshed;
        res = await fetch(url, { ...init, headers: buildHeaders(token) });
      } else {
        return { response: res, sessionExpired: true };
      }
    }
  }

  if (res.status === 401) {
    return { response: res, sessionExpired: true };
  }
  return { response: res, sessionExpired: false };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseStatusLabel(): string {
  return isSupabaseConfigured()
    ? `Supabase Connected (${new URL(SUPABASE_URL!).host})`
    : 'Local Seed JSON + Browser Storage';
}

/**
 * Initiates real Google OAuth via Supabase GoTrue (`signInWithOAuth({ provider: 'google' })` equivalent).
 * Returns `{ started: true }` when Supabase keys are configured and redirects the browser
 * to Google's official Account Chooser; otherwise returns `{ started: false }` so the UI can
 * show the clearly labeled local OAuth preview bridge.
 */
export function startSupabaseGoogleOAuth(): { started: boolean; reason?: string } {
  if (!isSupabaseConfigured()) {
    return {
      started: false,
      reason: 'Supabase OAuth keys (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not configured yet.',
    };
  }
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const authUrl = new URL('/auth/v1/authorize', SUPABASE_URL!);
    authUrl.searchParams.set('provider', 'google');
    authUrl.searchParams.set('redirect_to', redirectTo);
    authUrl.searchParams.set('prompt', 'select_account');
    window.location.assign(authUrl.toString());
    return { started: true };
  } catch (err) {
    return { started: false, reason: (err as Error).message };
  }
}

/**
 * Parses an incoming Supabase OAuth redirect fragment (`#access_token=...`) if present
 * and fetches the authenticated user's real Google email & profile metadata.
 */
export interface SupabaseAuthResponse {
  ok: boolean;
  accessToken?: string;
  userId?: string;
  email?: string;
  fullName?: string;
  error?: string;
  needsEmailConfirmation?: boolean;
}

/**
 * Supabase GoTrue email+password sign-in (`options: { captchaToken }` equivalent).
 * Sends `gotrue_meta_security.captcha_token` when Turnstile token is provided.
 */
export async function supabaseSignInWithPassword(input: {
  email: string;
  password: string;
  captchaToken?: string;
}): Promise<SupabaseAuthResponse> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  try {
    const body: Record<string, unknown> = {
      email: input.email.trim().toLowerCase(),
      password: input.password,
    };
    if (input.captchaToken) {
      body.gotrue_meta_security = { captcha_token: input.captchaToken };
    }
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: String(data.error_description ?? data.msg ?? data.message ?? 'Invalid email or password.'),
      };
    }
    const userObj = (data.user as Record<string, unknown> | undefined) ?? {};
    const meta = (userObj.user_metadata as Record<string, unknown> | undefined) ?? {};
    const accessToken = typeof data.access_token === 'string' ? data.access_token : undefined;
    const refreshToken = typeof data.refresh_token === 'string' ? data.refresh_token : undefined;
    if (accessToken) saveSupabaseSessionTokens(accessToken, refreshToken);
    return {
      ok: true,
      accessToken,
      userId: typeof userObj.id === 'string' ? userObj.id : undefined,
      email: typeof userObj.email === 'string' ? userObj.email : input.email,
      fullName: typeof meta.full_name === 'string' ? meta.full_name : undefined,
    };
  } catch {
    return { ok: false, error: 'Network error connecting to authentication server.' };
  }
}

/**
 * Supabase GoTrue email+password sign-up (`options: { captchaToken }` equivalent).
 */
export async function supabaseSignUpWithPassword(input: {
  email: string;
  password: string;
  fullName?: string;
  username?: string;
  captchaToken?: string;
}): Promise<SupabaseAuthResponse> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase not configured.' };
  try {
    const body: Record<string, unknown> = {
      email: input.email.trim().toLowerCase(),
      password: input.password,
      data: {
        full_name: input.fullName ?? '',
        username: input.username ?? '',
      },
    };
    if (input.captchaToken) {
      body.gotrue_meta_security = { captcha_token: input.captchaToken };
    }
    const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: String(data.error_description ?? data.msg ?? data.message ?? 'Could not create account.'),
      };
    }
    const userObj = (data.user as Record<string, unknown> | undefined) ?? data;
    const accessToken = typeof data.access_token === 'string' ? data.access_token : undefined;
    const refreshToken = typeof data.refresh_token === 'string' ? data.refresh_token : undefined;
    if (accessToken) saveSupabaseSessionTokens(accessToken, refreshToken);
    return {
      ok: true,
      accessToken,
      userId: typeof userObj.id === 'string' ? userObj.id : undefined,
      email: typeof userObj.email === 'string' ? userObj.email : input.email,
      fullName: input.fullName,
      needsEmailConfirmation: !accessToken,
    };
  } catch {
    return { ok: false, error: 'Network error connecting to authentication server.' };
  }
}

export async function consumeSupabaseOAuthCallback(): Promise<{
  email: string;
  userId?: string;
  accessToken?: string;
  fullName?: string;
  avatarUrl?: string | null;
} | null> {
  if (!isSupabaseConfigured() || typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash || !hash.includes('access_token=')) return null;
  try {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (!accessToken) return null;
    saveSupabaseSessionTokens(accessToken, refreshToken);
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: string;
      email?: string;
      user_metadata?: { full_name?: string; name?: string; avatar_url?: string };
    };
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!data.email) return null;
    return {
      email: data.email,
      userId: data.id,
      accessToken,
      fullName: data.user_metadata?.full_name || data.user_metadata?.name,
      avatarUrl: data.user_metadata?.avatar_url ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight PostgREST read helper — requires zero extra runtime SDK.
 * Activate by adding VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local
 * after running supabase/schema.sql in your Supabase project.
 */
export async function fetchModelsFromSupabase(): Promise<AIModel[] | null> {
  if (!isSupabaseConfigured()) return null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/v_latest_model_rankings?select=*`, {
    headers: {
      apikey: SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${SUPABASE_ANON_KEY!}`,
    },
  });
  if (!res.ok) throw new Error(`Supabase models fetch failed (${res.status})`);
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    apiId: String(r.api_id),
    provider: String(r.provider_name ?? r.provider_id),
    providerId: r.provider_id as AIModel['providerId'],
    family: String(r.family),
    releaseDate:
      r.release_date && typeof r.release_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.release_date)
        ? r.release_date.slice(0, 10)
        : '',
    intelligenceIndex: r.intelligence_index === null ? null : Number(r.intelligence_index),
    arenaElo: r.arena_elo === null ? null : Number(r.arena_elo),
    codingScore: r.coding_score === null ? null : Number(r.coding_score),
    codingBenchmarkLabel: String(r.coding_benchmark_label ?? 'Benchmark'),
    visionScore: r.vision_score === null ? null : Number(r.vision_score),
    visionBenchmarkLabel: String(r.vision_benchmark_label ?? 'Multimodal'),
    contextWindow: Number(r.context_window),
    maxOutputTokens: Number(r.max_output_tokens ?? 32768),
    ttftSeconds: Number(r.ttft_seconds ?? 1.0),
    throughputTps: Number(r.throughput_tps ?? 100),
    pricingTier: r.pricing_tier as AIModel['pricingTier'],
    inputPricePer1M: Number(r.input_price_per_1m ?? 0),
    outputPricePer1M: Number(r.output_price_per_1m ?? 0),
    cachedInputPricePer1M:
      r.cached_input_price_per_1m === null ? null : Number(r.cached_input_price_per_1m),
    pricingNote: r.pricing_note ? String(r.pricing_note) : undefined,
    licenseType: r.license_type as AIModel['licenseType'],
    licenseName: String(r.license_name),
    parameters: r.parameters ? String(r.parameters) : undefined,
    modalities: (r.modalities as AIModel['modalities']) ?? ['Text'],
    bestFor: (r.best_for as string[]) ?? [],
    strengths: (r.strengths as string[]) ?? [],
    limitations: (r.limitations as string[]) ?? [],
    sourceTag: String(r.source_tag),
    confidence: (r.confidence as AIModel['confidence']) ?? 'verified',
    lastVerified: String(r.last_verified),
    officialUrl: String(r.official_url),
  }));
}

export async function fetchUpdatesFromSupabase(): Promise<ChangelogUpdate[] | null> {
  if (!isSupabaseConfigured()) return null;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/changelog_updates?select=*&order=published_date.desc`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${SUPABASE_ANON_KEY!}`,
      },
    }
  );
  if (!res.ok) throw new Error(`Supabase updates fetch failed (${res.status})`);
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    provider: String(r.provider_id),
    providerId: r.provider_id as ChangelogUpdate['providerId'],
    categories: (r.categories as ChangelogUpdate['categories']) ?? [],
    date: String(r.published_date),
    impact: (r.impact as ChangelogUpdate['impact']) ?? 'Standard',
    summary: String(r.summary),
    affectedModels: (r.affected_models as string[]) ?? [],
    metricBadge: r.metric_badge ? String(r.metric_badge) : undefined,
    officialUrl: String(r.official_url),
    sourceTag: String(r.source_tag),
  }));
}
