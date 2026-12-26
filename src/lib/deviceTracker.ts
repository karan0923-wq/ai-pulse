import { isSupabaseConfigured } from './supabase';

export type DeviceType = 'Mobile' | 'Tablet' | 'Desktop';

export interface DeviceSignInRecord {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  deviceType: DeviceType;
  os: string;
  browser: string;
  userAgent: string;
  lastSeenAt: string;
  createdAt: string;
  source?: 'supabase' | 'local';
}

export const DEVICE_LOGS_STORAGE_KEY = 'ai_pulse_device_logs_v1';
const SUPABASE_TOKEN_STORAGE_KEY = 'ai_pulse_sb_access_token_v1';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function saveSupabaseAccessToken(token: string | null): void {
  try {
    if (!token) localStorage.removeItem(SUPABASE_TOKEN_STORAGE_KEY);
    else localStorage.setItem(SUPABASE_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore
  }
}

export function getSupabaseAccessToken(): string | null {
  try {
    return localStorage.getItem(SUPABASE_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function parseDeviceInfo(uaRaw?: string): {
  deviceType: DeviceType;
  os: string;
  browser: string;
  userAgent: string;
} {
  const ua = uaRaw ?? (typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown');
  const lower = ua.toLowerCase();

  let deviceType: DeviceType = 'Desktop';
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    deviceType = 'Mobile';
  }

  let os = 'Other';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('samsungbrowser')) browser = 'Samsung';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('firefox')) browser = 'Firefox';
  else if (lower.includes('safari') && !lower.includes('chrome')) browser = 'Safari';

  return { deviceType, os, browser, userAgent: ua.slice(0, 320) };
}

function loadLocalDeviceLogs(): DeviceSignInRecord[] {
  try {
    const raw = localStorage.getItem(DEVICE_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DeviceSignInRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalDeviceLogs(logs: DeviceSignInRecord[]): void {
  try {
    localStorage.setItem(DEVICE_LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 200)));
  } catch {
    // Ignore storage limits
  }
}

/**
 * Records a user sign-in or session restore locally AND upserts into Supabase `public.user_signins`
 * when Supabase is configured and an authenticated access token is available.
 */
export async function recordUserSignInDevice(user: {
  id: string;
  email: string;
  fullName?: string;
}): Promise<DeviceSignInRecord> {
  const info = parseDeviceInfo();
  const now = new Date().toISOString();
  const email = user.email.trim().toLowerCase();
  const fullName = (user.fullName ?? '').trim() || email.split('@')[0];

  const logs = loadLocalDeviceLogs();
  const existingIdx = logs.findIndex(
    (l) => l.email.toLowerCase() === email && l.userAgent === info.userAgent
  );

  let localRecord: DeviceSignInRecord;
  if (existingIdx >= 0) {
    localRecord = {
      ...logs[existingIdx],
      userId: user.id,
      fullName,
      deviceType: info.deviceType,
      os: info.os,
      browser: info.browser,
      lastSeenAt: now,
      source: 'local',
    };
    logs.splice(existingIdx, 1);
  } else {
    localRecord = {
      id: `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      email,
      fullName,
      deviceType: info.deviceType,
      os: info.os,
      browser: info.browser,
      userAgent: info.userAgent,
      lastSeenAt: now,
      createdAt: now,
      source: 'local',
    };
  }
  logs.unshift(localRecord);
  saveLocalDeviceLogs(logs);

  const token = getSupabaseAccessToken();
  if (isSupabaseConfigured() && SUPABASE_URL && SUPABASE_ANON_KEY && token) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/user_signins?on_conflict=user_id,device_type,os,browser`,
        {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            user_id: String(user.id),
            email,
            full_name: fullName,
            device_type: info.deviceType,
            os: info.os,
            browser: info.browser,
            user_agent: info.userAgent,
            last_seen_at: now,
          }),
        }
      );
      if (res.ok) {
        return { ...localRecord, source: 'supabase' };
      }
      const errBody = await res.text().catch(() => '');
      console.error('[deviceTracker] Supabase user_signins upsert failed:', res.status, errBody);
    } catch (err) {
      console.error('[deviceTracker] Supabase user_signins upsert network error:', err);
    }
  } else if (isSupabaseConfigured() && !token) {
    console.warn('[deviceTracker] Skipped Supabase user_signins upsert: no active access token.');
  }

  return localRecord;
}

/**
 * Fetches all sign-in / device logs for the Owner Panel.
 * Queries Supabase `public.user_signins` first when Owner access token exists,
 * falling back cleanly to localStorage logs.
 */
export async function fetchAllDeviceSignIns(): Promise<{
  rows: DeviceSignInRecord[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  const token = getSupabaseAccessToken();
  if (isSupabaseConfigured() && SUPABASE_URL && SUPABASE_ANON_KEY && token) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/user_signins?select=*&order=last_seen_at.desc&limit=200`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (res.ok) {
        const data = (await res.json()) as Array<Record<string, unknown>>;
        return {
          source: 'supabase',
          rows: data.map((r) => ({
            id: String(r.id),
            userId: String(r.user_id ?? ''),
            email: String(r.email ?? ''),
            fullName: String(r.full_name ?? r.email ?? 'User'),
            deviceType: (r.device_type as DeviceType) || 'Desktop',
            os: String(r.os ?? 'Other'),
            browser: String(r.browser ?? 'Other'),
            userAgent: String(r.user_agent ?? ''),
            lastSeenAt: String(r.last_seen_at ?? new Date().toISOString()),
            createdAt: String(r.created_at ?? new Date().toISOString()),
            source: 'supabase',
          })),
        };
      }
      const errBody = await res.text().catch(() => '');
      console.error('[deviceTracker] Supabase user_signins fetch failed:', res.status, errBody);
      return {
        source: 'supabase',
        rows: [],
        error: `Supabase user_signins error (${res.status}): ${errBody.slice(0, 140) || 'Check RLS policies & re-sign in.'}`,
      };
    } catch (err) {
      console.error('[deviceTracker] Supabase user_signins fetch network error:', err);
      return {
        source: 'supabase',
        rows: [],
        error: 'Network error fetching user_signins from Supabase.',
      };
    }
  }
  if (isSupabaseConfigured() && !token) {
    return {
      source: 'supabase',
      rows: [],
      error: 'No active Supabase session token found. Please sign out and sign in with Google again.',
    };
  }
  return { source: 'local', rows: loadLocalDeviceLogs() };
}
