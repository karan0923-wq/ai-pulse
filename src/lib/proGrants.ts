import {
  isSupabaseConfigured,
  SESSION_EXPIRED_MESSAGE,
  supabaseAuthFetch,
} from './supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const PROTECTED_OWNER_EMAIL = 'homehouse0923@gmail.com';
export const GRANTED_PRO_CACHE_KEY = 'ai_pulse_granted_pro_email_v1';

export type ProGrantDurationId = '1m' | '1h' | '1w' | '2w' | '1mo' | '1y';
export type GrantPlanType = 'pro' | 'ultra_pro';

export const PRO_GRANT_DURATIONS: Array<{
  id: ProGrantDurationId;
  label: string;
  durationMs: number;
}> = [
  { id: '1m', label: '1 Minute', durationMs: 60 * 1000 },
  { id: '1h', label: '1 Hour', durationMs: 60 * 60 * 1000 },
  { id: '1w', label: '1 Week (7 days)', durationMs: 7 * 24 * 60 * 60 * 1000 },
  { id: '2w', label: '2 Weeks (14 days)', durationMs: 14 * 24 * 60 * 60 * 1000 },
  { id: '1mo', label: '1 Month (30 days)', durationMs: 30 * 24 * 60 * 60 * 1000 },
  { id: '1y', label: '1 Year (365 days)', durationMs: 365 * 24 * 60 * 60 * 1000 },
];

export interface ProGrantRecord {
  id: string;
  email: string;
  grantedBy: string;
  plan: GrantPlanType;
  note: string;
  expiresAt: string | null;
  createdAt: string;
}

interface CachedProGrant {
  email: string;
  plan: GrantPlanType;
  expiresAt: string | null;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isGrantActive(expiresAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiresAt) return true; // Lifetime grant (null)
  const expMs = Date.parse(expiresAt);
  if (Number.isNaN(expMs)) return false;
  return expMs > nowMs;
}

export function formatGrantCountdown(expiresAt: string | null, nowMs = Date.now()): string | null {
  if (!expiresAt) return null;
  const remainingMs = Date.parse(expiresAt) - nowMs;
  if (Number.isNaN(remainingMs) || remainingMs <= 0) return 'Expired';
  if (remainingMs >= 24 * 60 * 60 * 1000) return null; // Show date+time for >=24h
  const totalSec = Math.ceil(remainingMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s left`;
  if (mins > 0) return `${mins}m ${secs}s left`;
  return `${secs}s left`;
}

function normalizeGrantPlan(raw: unknown): GrantPlanType {
  return String(raw ?? '').toLowerCase() === 'ultra_pro' ? 'ultra_pro' : 'pro';
}

function readCachedGrant(): CachedProGrant | null {
  try {
    const raw = localStorage.getItem(GRANTED_PRO_CACHE_KEY);
    if (!raw) return null;
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as Partial<CachedProGrant>;
      if (parsed && typeof parsed.email === 'string') {
        return {
          email: normalizeEmail(parsed.email),
          plan: normalizeGrantPlan(parsed.plan),
          expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
        };
      }
      return null;
    }
    return { email: normalizeEmail(raw), plan: 'pro', expiresAt: null };
  } catch {
    return null;
  }
}

export function getCachedProGrantExpiry(email?: string | null): string | null {
  if (!email) return null;
  const cached = readCachedGrant();
  if (!cached || cached.email !== normalizeEmail(email)) return null;
  return cached.expiresAt;
}

function jsonHeaders(prefer?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

/**
 * Synchronous cached check used inside `hasProAccess(user)`.
 * Requires email match AND `expires_at` strictly in the future (or null lifetime).
 */
export function isEmailGrantedProSync(email?: string | null): boolean {
  if (!email) return false;
  const norm = normalizeEmail(email);
  if (norm === PROTECTED_OWNER_EMAIL) return true;
  const cached = readCachedGrant();
  if (!cached || cached.email !== norm) return false;
  return isGrantActive(cached.expiresAt);
}

/**
 * Synchronous cached check for active Ultra Pro grant (`plan === 'ultra_pro'`).
 */
export function isEmailGrantedUltraSync(email?: string | null): boolean {
  if (!email) return false;
  const norm = normalizeEmail(email);
  if (norm === PROTECTED_OWNER_EMAIL) return true;
  const cached = readCachedGrant();
  if (!cached || cached.email !== norm) return false;
  return cached.plan === 'ultra_pro' && isGrantActive(cached.expiresAt);
}

export function clearGrantedProCache(): void {
  try {
    localStorage.removeItem(GRANTED_PRO_CACHE_KEY);
  } catch {
    // Ignore storage limits
  }
}

/**
 * Checks Supabase `public.pro_grants` for the signed-in user's own email (RLS-safe).
 */
export async function checkCurrentUserProGrant(email?: string | null): Promise<{
  active: boolean;
  expiresAt: string | null;
}> {
  if (!email) {
    clearGrantedProCache();
    return { active: false, expiresAt: null };
  }
  const norm = normalizeEmail(email);
  if (norm === PROTECTED_OWNER_EMAIL) return { active: true, expiresAt: null };
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    const cached = readCachedGrant();
    const active = Boolean(cached && cached.email === norm && isGrantActive(cached.expiresAt));
    return { active, expiresAt: active ? cached?.expiresAt ?? null : null };
  }

  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email,plan,expires_at&email=eq.${encodeURIComponent(norm)}&limit=1`;
    let { response: res } = await supabaseAuthFetch(url, { method: 'GET' });
    if (!res.ok && res.status === 400) {
      // Fallback if DB hasn't run the `plan` column migration yet
      const fallbackUrl = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email,expires_at&email=eq.${encodeURIComponent(norm)}&limit=1`;
      res = (await supabaseAuthFetch(fallbackUrl, { method: 'GET' })).response;
    }
    if (!res.ok) {
      const cached = readCachedGrant();
      const active = Boolean(cached && cached.email === norm && isGrantActive(cached.expiresAt));
      return { active, expiresAt: active ? cached?.expiresAt ?? null : null };
    }
    const rows = (await res.json()) as Array<{
      id: string;
      email: string;
      plan?: string | null;
      expires_at?: string | null;
    }>;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    const plan = normalizeGrantPlan(row?.plan);
    const expiresAt = row?.expires_at ? String(row.expires_at) : null;
    const active = Boolean(row && isGrantActive(expiresAt));
    try {
      if (active) {
        const payload: CachedProGrant = { email: norm, plan, expiresAt };
        localStorage.setItem(GRANTED_PRO_CACHE_KEY, JSON.stringify(payload));
      } else {
        localStorage.removeItem(GRANTED_PRO_CACHE_KEY);
      }
    } catch {
      // Ignore storage limits
    }
    return { active, expiresAt: active ? expiresAt : null };
  } catch {
    const cached = readCachedGrant();
    const active = Boolean(cached && cached.email === norm && isGrantActive(cached.expiresAt));
    return { active, expiresAt: active ? cached?.expiresAt ?? null : null };
  }
}

function mapGrantRow(row: Record<string, unknown>): ProGrantRecord {
  return {
    id: String(row.id ?? ''),
    email: normalizeEmail(String(row.email ?? '')),
    grantedBy: String(row.granted_by ?? PROTECTED_OWNER_EMAIL),
    plan: normalizeGrantPlan(row.plan),
    note: row.note ? String(row.note) : '',
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchAllProGrants(): Promise<{
  rows: ProGrantRecord[];
  error: string | null;
}> {
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { rows: [], error: 'Supabase is not configured.' };
  }
  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email,granted_by,plan,note,expires_at,created_at&order=created_at.desc`;
    let { response: res, sessionExpired } = await supabaseAuthFetch(url, { method: 'GET' });
    if (sessionExpired) {
      return { rows: [], error: SESSION_EXPIRED_MESSAGE };
    }
    if (!res.ok && res.status === 400) {
      // Graceful fallback if DB table hasn't added the `plan` column yet
      const fallbackUrl = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email,granted_by,note,expires_at,created_at&order=created_at.desc`;
      const fb = await supabaseAuthFetch(fallbackUrl, { method: 'GET' });
      res = fb.response;
      sessionExpired = fb.sessionExpired;
      if (sessionExpired) return { rows: [], error: SESSION_EXPIRED_MESSAGE };
    }
    if (!res.ok) {
      const text = await res.text();
      return { rows: [], error: `Could not load pro_grants (${res.status}): ${text.slice(0, 120)}` };
    }
    const json = (await res.json()) as Array<Record<string, unknown>>;
    return { rows: Array.isArray(json) ? json.map(mapGrantRow) : [], error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : 'Network error loading granted emails.',
    };
  }
}

export async function grantProByEmail(
  rawEmail: string,
  note = '',
  durationId: ProGrantDurationId = '1mo',
  plan: GrantPlanType = 'pro'
): Promise<{ record: ProGrantRecord | null; error: string | null }> {
  const email = normalizeEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { record: null, error: 'Please enter a valid email address.' };
  }
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { record: null, error: 'Supabase is not configured.' };
  }
  const durationMeta =
    PRO_GRANT_DURATIONS.find((d) => d.id === durationId) ?? PRO_GRANT_DURATIONS[4];
  const expiresAt = new Date(Date.now() + durationMeta.durationMs).toISOString();

  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?on_conflict=email`;
    let { response: res, sessionExpired } = await supabaseAuthFetch(url, {
      method: 'POST',
      headers: jsonHeaders('return=representation,resolution=merge-duplicates'),
      body: JSON.stringify({
        email,
        granted_by: PROTECTED_OWNER_EMAIL,
        plan,
        note: note.trim() || null,
        expires_at: expiresAt,
      }),
    });
    if (sessionExpired) {
      return { record: null, error: SESSION_EXPIRED_MESSAGE };
    }
    if (!res.ok && res.status === 400) {
      // Fallback if DB hasn't added the `plan` column yet
      const fb = await supabaseAuthFetch(url, {
        method: 'POST',
        headers: jsonHeaders('return=representation,resolution=merge-duplicates'),
        body: JSON.stringify({
          email,
          granted_by: PROTECTED_OWNER_EMAIL,
          note: note.trim() || null,
          expires_at: expiresAt,
        }),
      });
      res = fb.response;
      sessionExpired = fb.sessionExpired;
      if (sessionExpired) return { record: null, error: SESSION_EXPIRED_MESSAGE };
    }
    if (!res.ok) {
      const text = await res.text();
      return { record: null, error: `Failed to grant Pro (${res.status}): ${text.slice(0, 120)}` };
    }
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return { record: rows[0] ? mapGrantRow(rows[0]) : null, error: null };
  } catch (err) {
    return {
      record: null,
      error: err instanceof Error ? err.message : 'Network error granting Pro access.',
    };
  }
}

export async function revokeProGrant(
  record: ProGrantRecord
): Promise<{ ok: boolean; error: string | null }> {
  // Permanent Owner protection
  if (normalizeEmail(record.email) === PROTECTED_OWNER_EMAIL) {
    return { ok: false, error: 'The Owner account cannot be revoked.' };
  }
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?id=eq.${encodeURIComponent(record.id)}`;
    const { response: res, sessionExpired } = await supabaseAuthFetch(url, { method: 'DELETE' });
    if (sessionExpired) {
      return { ok: false, error: SESSION_EXPIRED_MESSAGE };
    }
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `Failed to revoke (${res.status}): ${text.slice(0, 120)}` };
    }
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error revoking access.',
    };
  }
}
