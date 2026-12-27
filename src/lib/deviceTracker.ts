import {
  getStoredSupabaseAccessToken,
  isSupabaseConfigured,
  saveSupabaseSessionTokens,
  SESSION_EXPIRED_MESSAGE,
  supabaseAuthFetch,
} from './supabase';

export type DeviceType = 'Mobile' | 'Tablet' | 'Desktop';

export interface DeviceSignInRecord {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  deviceType: DeviceType;
  deviceModel: string | null;
  os: string;
  browser: string;
  location: string | null;
  countryCode: string | null;
  locationSource: 'gps' | 'ip' | null;
  userAgent: string;
  lastSeenAt: string;
  createdAt: string;
  source?: 'supabase' | 'local';
}

export const DEVICE_LOGS_STORAGE_KEY = 'ai_pulse_device_logs_v1';
export const LOCATION_DISMISSED_KEY = 'location_permission_dismissed';

export function isLocationPromptDismissed(): boolean {
  try {
    return localStorage.getItem(LOCATION_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markLocationPromptDismissed(): void {
  try {
    localStorage.setItem(LOCATION_DISMISSED_KEY, 'true');
  } catch {
    // Ignore storage limits
  }
}

export function hasLocalGpsLocationForCurrentDevice(email?: string | null): boolean {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  const info = parseDeviceInfo();
  const logs = loadLocalDeviceLogs();
  return logs.some(
    (l) =>
      l.email.toLowerCase() === norm &&
      l.userAgent === info.userAgent &&
      l.locationSource === 'gps' &&
      Boolean(l.location)
  );
}

/**
 * Requests optional browser GPS permission and reverse-geocodes exact City/District, State, Country
 * via OpenStreetMap Nominatim (free, HTTPS, no API key), then updates `public.user_signins`.
 */
export async function requestAndSaveGpsLocation(user: {
  id: string;
  email: string;
  fullName?: string;
}): Promise<{ ok: boolean; location: string | null; error?: string }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, location: null, error: 'Geolocation is not supported on this device.' };
  }

  let coords: GeolocationCoordinates;
  try {
    coords = await new Promise<GeolocationCoordinates>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos.coords),
        (err) => reject(err),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 }
      );
    });
  } catch {
    markLocationPromptDismissed();
    return { ok: false, location: null, error: 'Location permission declined.' };
  }

  const lat = coords.latitude;
  const lon = coords.longitude;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);

  let location: string | null = null;
  let countryCode: string | null = null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=10&addressdetails=1`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!res.ok) return { ok: false, location: null, error: 'Reverse geocoding failed.' };
    const data = (await res.json()) as {
      address?: {
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        county?: string;
        state?: string;
        country?: string;
        country_code?: string;
      };
    };
    const addr = data?.address ?? {};
    const place = (
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      addr.county ||
      ''
    ).trim();
    const state = (addr.state || '').trim();
    const country = (addr.country || '').trim();
    if (!place && !state) {
      return { ok: false, location: null, error: 'Could not determine city from coordinates.' };
    }
    const parts = [place, state, country].filter(Boolean);
    location = parts.join(', ');
    countryCode = addr.country_code ? addr.country_code.trim().toUpperCase() : null;
  } catch {
    return { ok: false, location: null, error: 'Network error reverse-geocoding location.' };
  } finally {
    window.clearTimeout(timeoutId);
  }

  const info = parseDeviceInfo();
  const now = new Date().toISOString();
  const email = user.email.trim().toLowerCase();
  const fullName = (user.fullName ?? '').trim() || email.split('@')[0];

  // Update local log cache
  const logs = loadLocalDeviceLogs();
  const idx = logs.findIndex(
    (l) => l.email.toLowerCase() === email && l.userAgent === info.userAgent
  );
  if (idx >= 0) {
    logs[idx] = {
      ...logs[idx],
      location,
      countryCode,
      locationSource: 'gps',
      lastSeenAt: now,
    };
    saveLocalDeviceLogs(logs);
  }

  const token = getSupabaseAccessToken();
  if (isSupabaseConfigured() && SUPABASE_URL && SUPABASE_ANON_KEY && token) {
    try {
      await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/user_signins?on_conflict=user_id,device_type,os,browser`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            user_id: String(user.id),
            email,
            full_name: fullName,
            device_type: info.deviceType,
            device_model: info.deviceModel,
            os: info.os,
            browser: info.browser,
            location,
            country_code: countryCode,
            location_source: 'gps',
            user_agent: info.userAgent,
            last_seen_at: now,
          }),
        }
      );
    } catch {
      // Non-fatal
    }
  }

  return { ok: true, location };
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function saveSupabaseAccessToken(token: string | null): void {
  saveSupabaseSessionTokens(token);
}

export function getSupabaseAccessToken(): string | null {
  return getStoredSupabaseAccessToken();
}

export function parseDeviceInfo(uaRaw?: string): {
  deviceType: DeviceType;
  deviceModel: string | null;
  os: string;
  browser: string;
  userAgent: string;
} {
  const ua = uaRaw ?? (typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown');
  const lower = ua.toLowerCase();
  const maxTouchPoints =
    typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0;
  const minScreen =
    typeof window !== 'undefined' && window.screen
      ? Math.min(window.screen.width || 0, window.screen.height || 0)
      : 0;

  // Detect Mobile-in-Desktop-Site (e.g., Android Chrome sending "X11; Linux x86_64" with touch screen)
  const isLinuxDesktopSpoof =
    /linux/i.test(ua) && !/android|cros/i.test(ua) && maxTouchPoints > 1;

  let deviceType: DeviceType = 'Desktop';
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    deviceType = 'Mobile';
  } else if (isLinuxDesktopSpoof) {
    deviceType = minScreen >= 600 ? 'Tablet' : 'Mobile';
  }

  let os = 'Other';
  if (/android/i.test(ua)) os = 'Android';
  else if (isLinuxDesktopSpoof) os = 'Android (Desktop Mode)';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/cros/i.test(ua)) os = 'ChromeOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('samsungbrowser')) browser = 'Samsung';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('firefox')) browser = 'Firefox';
  else if (lower.includes('safari') && !lower.includes('chrome')) browser = 'Safari';

  // Extract real device model where exposed in the User-Agent string
  let deviceModel: string | null = null;
  if (/iphone/i.test(ua)) {
    deviceModel = 'iPhone';
  } else if (/ipad/i.test(ua)) {
    deviceModel = 'iPad';
  } else if (/android/i.test(ua)) {
    const match = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const candidate = match?.[1]?.trim();
    if (candidate && candidate !== 'K' && candidate.length >= 2) {
      deviceModel = candidate;
    } else {
      deviceModel = deviceType === 'Tablet' ? 'Android Tablet' : 'Android Phone';
    }
  } else if (isLinuxDesktopSpoof) {
    deviceModel = deviceType === 'Tablet' ? 'Tablet (Desktop Mode)' : 'Phone (Desktop Mode)';
  } else if (/macintosh|mac os x/i.test(ua)) {
    deviceModel = 'Mac';
  } else if (/windows/i.test(ua)) {
    deviceModel = 'Windows PC';
  } else if (/cros/i.test(ua)) {
    deviceModel = 'Chromebook';
  }

  return { deviceType, deviceModel, os, browser, userAgent: ua.slice(0, 320) };
}

/**
 * Fetches approximate IP-based location via https://ipwho.is/ with a strict 3s timeout.
 * Never returns fake or hardcoded fallback locations — returns null if blocked or failed.
 */
async function fetchApproxLocation(): Promise<{
  location: string | null;
  countryCode: string | null;
}> {
  if (typeof fetch === 'undefined') return { location: null, countryCode: null };
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('https://ipwho.is/', {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return { location: null, countryCode: null };
    const data = (await res.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
    };
    if (data?.success !== true) {
      return { location: null, countryCode: null };
    }
    const city = typeof data.city === 'string' ? data.city.trim() : '';
    const region = typeof data.region === 'string' ? data.region.trim() : '';
    const country = typeof data.country === 'string' ? data.country.trim() : '';
    if (!city && !region) {
      return { location: null, countryCode: null };
    }
    const parts = [city, region, country].filter(Boolean);
    const countryCode =
      typeof data.country_code === 'string' && data.country_code.trim()
        ? data.country_code.trim().toUpperCase()
        : null;
    return {
      location: parts.length > 0 ? parts.join(', ') : null,
      countryCode,
    };
  } catch {
    return { location: null, countryCode: null };
  } finally {
    window.clearTimeout(timeoutId);
  }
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
  const { location, countryCode } = await fetchApproxLocation();
  const now = new Date().toISOString();
  const email = user.email.trim().toLowerCase();
  const fullName = (user.fullName ?? '').trim() || email.split('@')[0];

  const logs = loadLocalDeviceLogs();
  const existingIdx = logs.findIndex(
    (l) => l.email.toLowerCase() === email && l.userAgent === info.userAgent
  );

  const existingLocation = existingIdx >= 0 ? logs[existingIdx].location : null;
  const existingSource = existingIdx >= 0 ? logs[existingIdx].locationSource : null;
  const keepGps = existingSource === 'gps' && Boolean(existingLocation);
  const finalLocation = keepGps ? existingLocation : (location ?? existingLocation ?? null);
  const finalCountryCode = keepGps
    ? (logs[existingIdx]?.countryCode ?? countryCode ?? null)
    : (countryCode ?? logs[existingIdx]?.countryCode ?? null);
  const finalLocationSource: 'gps' | 'ip' | null = keepGps
    ? 'gps'
    : location
    ? 'ip'
    : existingSource ?? null;

  let localRecord: DeviceSignInRecord;
  if (existingIdx >= 0) {
    localRecord = {
      ...logs[existingIdx],
      userId: user.id,
      fullName,
      deviceType: info.deviceType,
      deviceModel: info.deviceModel,
      os: info.os,
      browser: info.browser,
      location: finalLocation,
      countryCode: finalCountryCode,
      locationSource: finalLocationSource,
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
      deviceModel: info.deviceModel,
      os: info.os,
      browser: info.browser,
      location: finalLocation,
      countryCode: finalCountryCode,
      locationSource: finalLocationSource,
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
      const { response: res } = await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/user_signins?on_conflict=user_id,device_type,os,browser`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            user_id: String(user.id),
            email,
            full_name: fullName,
            device_type: info.deviceType,
            device_model: info.deviceModel,
            os: info.os,
            browser: info.browser,
            location: finalLocation,
            country_code: finalCountryCode,
            location_source: finalLocationSource,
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
      const { response: res, sessionExpired } = await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/user_signins?select=*&order=last_seen_at.desc&limit=200`
      );
      if (sessionExpired) {
        return { source: 'supabase', rows: [], error: SESSION_EXPIRED_MESSAGE };
      }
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
            deviceModel: r.device_model ? String(r.device_model) : null,
            os: String(r.os ?? 'Other'),
            browser: String(r.browser ?? 'Other'),
            location: r.location ? String(r.location) : null,
            countryCode: r.country_code ? String(r.country_code) : null,
            locationSource:
              r.location_source === 'gps' || r.location_source === 'ip'
                ? r.location_source
                : null,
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
        error: 'Network Error: Unable to load device logs right now.',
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
