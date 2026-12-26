import { getSupabaseAccessToken } from './deviceTracker';
import { isSupabaseConfigured } from './supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const PROTECTED_OWNER_EMAIL = 'homehouse0923@gmail.com';
const GRANTED_PRO_CACHE_KEY = 'ai_pulse_granted_pro_email_v1';

export interface ProGrantRecord {
  id: string;
  email: string;
  grantedBy: string;
  note: string;
  createdAt: string;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function authHeaders(prefer?: string): Record<string, string> {
  const token = getSupabaseAccessToken();
  return {
    apikey: SUPABASE_ANON_KEY ?? '',
    Authorization: `Bearer ${token || SUPABASE_ANON_KEY || ''}`,
    'Content-Type': 'application/json',
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

/**
 * Synchronous cached check used inside `hasProAccess(user)`.
 */
export function isEmailGrantedProSync(email?: string | null): boolean {
  if (!email) return false;
  const norm = normalizeEmail(email);
  if (norm === PROTECTED_OWNER_EMAIL) return true;
  try {
    return localStorage.getItem(GRANTED_PRO_CACHE_KEY) === norm;
  } catch {
    return false;
  }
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
export async function checkCurrentUserProGrant(email?: string | null): Promise<boolean> {
  if (!email) {
    clearGrantedProCache();
    return false;
  }
  const norm = normalizeEmail(email);
  if (norm === PROTECTED_OWNER_EMAIL) return true;
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return isEmailGrantedProSync(norm);
  }

  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email&email=eq.${encodeURIComponent(norm)}&limit=1`;
    const res = await fetch(url, { method: 'GET', headers: authHeaders() });
    if (!res.ok) return isEmailGrantedProSync(norm);
    const rows = (await res.json()) as Array<{ id: string; email: string }>;
    const granted = Array.isArray(rows) && rows.length > 0;
    try {
      if (granted) localStorage.setItem(GRANTED_PRO_CACHE_KEY, norm);
      else localStorage.removeItem(GRANTED_PRO_CACHE_KEY);
    } catch {
      // Ignore storage limits
    }
    return granted;
  } catch {
    return isEmailGrantedProSync(norm);
  }
}

function mapGrantRow(row: Record<string, unknown>): ProGrantRecord {
  return {
    id: String(row.id ?? ''),
    email: normalizeEmail(String(row.email ?? '')),
    grantedBy: String(row.granted_by ?? PROTECTED_OWNER_EMAIL),
    note: row.note ? String(row.note) : '',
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
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants?select=id,email,granted_by,note,created_at&order=created_at.desc`;
    const res = await fetch(url, { method: 'GET', headers: authHeaders() });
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
  note = ''
): Promise<{ record: ProGrantRecord | null; error: string | null }> {
  const email = normalizeEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { record: null, error: 'Please enter a valid email address.' };
  }
  if (!isSupabaseConfigured() || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { record: null, error: 'Supabase is not configured.' };
  }
  try {
    const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/pro_grants`;
    const res = await fetch(url, {
      method: 'POST',
      headers: authHeaders('return=representation,resolution=merge-duplicates'),
      body: JSON.stringify({
        email,
        granted_by: PROTECTED_OWNER_EMAIL,
        note: note.trim() || null,
      }),
    });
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
    const res = await fetch(url, { method: 'DELETE', headers: authHeaders() });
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
