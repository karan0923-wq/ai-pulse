import { grantPlanToUser } from './authService';
import { getSupabaseAccessToken } from './deviceTracker';
import {
  isSupabaseConfigured,
  SESSION_EXPIRED_MESSAGE,
  supabaseAuthFetch,
} from './supabase';

export const PAYMENT_REQUESTS_KEY = 'ai_pulse_payment_requests_v1';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequestRecord {
  id: string;
  userId?: string;
  email: string;
  fullName: string;
  utrId: string;
  amountInr: number;
  plan?: 'pro' | 'ultra';
  billingCycle?: 'monthly' | 'yearly';
  status: PaymentRequestStatus;
  submittedAt: string;
  reviewedAt?: string;
  expiresAt?: string;
  source?: 'supabase' | 'local';
}

export function loadPaymentRequests(): PaymentRequestRecord[] {
  try {
    const raw = localStorage.getItem(PAYMENT_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PaymentRequestRecord[]) : [];
  } catch {
    return [];
  }
}

function savePaymentRequests(items: PaymentRequestRecord[]): void {
  try {
    localStorage.setItem(PAYMENT_REQUESTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage limits
  }
}

function mapSupabaseRow(r: Record<string, unknown>): PaymentRequestRecord {
  const planRaw = String(r.plan_name ?? 'pro').toLowerCase();
  const cycleRaw = String(r.billing_cycle ?? 'monthly').toLowerCase();
  const statusRaw = String(r.status ?? 'pending').toLowerCase();
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : undefined,
    email: String(r.email ?? ''),
    fullName: String(r.full_name ?? r.email ?? 'User'),
    utrId: String(r.utr_number ?? ''),
    amountInr: Number(r.amount_inr ?? 49),
    plan: planRaw === 'ultra' ? 'ultra' : 'pro',
    billingCycle: cycleRaw === 'yearly' ? 'yearly' : 'monthly',
    status:
      statusRaw === 'approved' || statusRaw === 'rejected'
        ? statusRaw
        : 'pending',
    submittedAt: String(r.created_at ?? new Date().toISOString()),
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : undefined,
    source: 'supabase',
  };
}

/**
 * Fetches payment requests from Supabase `public.payment_requests` (RLS-protected).
 * Falls back cleanly to local records if Supabase is not configured or unauthenticated.
 */
export async function fetchPaymentRequestsFromSupabase(): Promise<{
  rows: PaymentRequestRecord[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  const token = getSupabaseAccessToken();
  if (isSupabaseConfigured() && SUPABASE_URL && SUPABASE_ANON_KEY && token) {
    try {
      const { response: res, sessionExpired } = await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/payment_requests?select=*&order=created_at.desc&limit=200`
      );
      if (sessionExpired) {
        return { source: 'supabase', rows: [], error: SESSION_EXPIRED_MESSAGE };
      }
      if (res.ok) {
        const data = (await res.json()) as Array<Record<string, unknown>>;
        return {
          source: 'supabase',
          rows: Array.isArray(data) ? data.map(mapSupabaseRow) : [],
        };
      }
      return {
        source: 'supabase',
        rows: [],
        error: `Could not load payment requests (${res.status}).`,
      };
    } catch {
      return {
        source: 'supabase',
        rows: [],
        error: 'Network Error: Unable to load payment requests right now.',
      };
    }
  }
  return { source: 'local', rows: loadPaymentRequests() };
}

/**
 * Submits a UPI payment request to Supabase `public.payment_requests` when signed in with Supabase,
 * or falls back cleanly to localStorage in offline/local preview mode.
 */
export async function submitUpiPaymentRequestAsync(input: {
  userId?: string;
  email: string;
  fullName: string;
  utrId: string;
  amountInr?: number;
  plan?: 'pro' | 'ultra';
  billingCycle?: 'monthly' | 'yearly';
}): Promise<
  | { ok: true; record: PaymentRequestRecord; all: PaymentRequestRecord[]; source: 'supabase' | 'local' }
  | { ok: false; error: string }
> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim() || email.split('@')[0] || 'User';
  const utrId = input.utrId.replace(/\D/g, '');
  const plan: 'pro' | 'ultra' = input.plan === 'ultra' ? 'ultra' : 'pro';
  const billingCycle: 'monthly' | 'yearly' = input.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const amountInr = input.amountInr ?? (plan === 'ultra' ? 99 : 49);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please sign in or enter a valid account email address.' };
  }
  if (!/^\d{12}$/.test(utrId)) {
    return { ok: false, error: 'Please enter a valid 12-digit numeric UTR / Transaction ID.' };
  }

  const token = getSupabaseAccessToken();
  const isUuid = Boolean(
    input.userId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.userId)
  );

  if (isSupabaseConfigured() && SUPABASE_URL && SUPABASE_ANON_KEY && token && isUuid) {
    try {
      const { response: res, sessionExpired } = await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/payment_requests`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            user_id: input.userId,
            email,
            full_name: fullName,
            plan_name: plan,
            billing_cycle: billingCycle,
            amount_inr: amountInr,
            utr_number: utrId,
            status: 'pending',
          }),
        }
      );
      if (sessionExpired) {
        return { ok: false, error: SESSION_EXPIRED_MESSAGE };
      }

      if (res.status === 409) {
        return {
          ok: false,
          error: 'This 12-digit UTR ID has already been submitted for verification.',
        };
      }
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        if (/23505|duplicate/i.test(errBody)) {
          return {
            ok: false,
            error: 'This 12-digit UTR ID has already been submitted for verification.',
          };
        }
        return {
          ok: false,
          error: 'Could not save payment request right now. Please sign in with Google and try again.',
        };
      }

      const inserted = (await res.json()) as Array<Record<string, unknown>>;
      const record = inserted[0]
        ? mapSupabaseRow(inserted[0])
        : {
            id: `pay_${Date.now().toString(36)}`,
            userId: input.userId,
            email,
            fullName,
            utrId,
            amountInr,
            plan,
            billingCycle,
            status: 'pending' as const,
            submittedAt: new Date().toISOString(),
            source: 'supabase' as const,
          };
      return { ok: true, record, all: [record, ...loadPaymentRequests()], source: 'supabase' };
    } catch {
      return {
        ok: false,
        error: 'Network error submitting payment request. Please check your connection and retry.',
      };
    }
  }

  // Fallback for local / offline preview when Supabase session is not active
  const current = loadPaymentRequests();
  const dup = current.find((r) => r.utrId === utrId && r.status !== 'rejected');
  if (dup) {
    return { ok: false, error: 'This 12-digit UTR ID has already been submitted for verification.' };
  }

  const record: PaymentRequestRecord = {
    id: `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId: input.userId,
    email,
    fullName,
    utrId,
    amountInr,
    plan,
    billingCycle,
    status: 'pending',
    submittedAt: new Date().toISOString(),
    source: 'local',
  };

  const next = [record, ...current];
  savePaymentRequests(next);
  return { ok: true, record, all: next, source: 'local' };
}

/**
 * Updates a payment request status (`approved` / `rejected`) in Supabase `public.payment_requests`
 * (Owner-only via RLS) and falls back to localStorage for local preview rows.
 */
export async function reviewPaymentRequestAsync(
  request: PaymentRequestRecord,
  newStatus: 'approved' | 'rejected'
): Promise<{
  ok: boolean;
  updated?: PaymentRequestRecord;
  error?: string;
  daysGranted?: number;
}> {
  const nowIso = new Date().toISOString();
  const daysGranted = request.billingCycle === 'yearly' ? 365 : 30;
  const expiresAt = new Date(Date.now() + daysGranted * 86_400_000).toISOString();

  const token = getSupabaseAccessToken();
  if (
    request.source === 'supabase' &&
    isSupabaseConfigured() &&
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    token
  ) {
    try {
      const { response: res, sessionExpired } = await supabaseAuthFetch(
        `${SUPABASE_URL}/rest/v1/payment_requests?id=eq.${encodeURIComponent(request.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            status: newStatus,
            reviewed_at: nowIso,
          }),
        }
      );
      if (sessionExpired) {
        return { ok: false, error: SESSION_EXPIRED_MESSAGE };
      }
      if (!res.ok) {
        return { ok: false, error: `Update failed (${res.status}). Check Owner RLS policy.` };
      }
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      if (newStatus === 'approved') {
        grantPlanToUser(request.email, request.plan === 'ultra' ? 'ultra' : 'pro', expiresAt);
      }
      return {
        ok: true,
        daysGranted,
        updated: rows[0]
          ? mapSupabaseRow(rows[0])
          : { ...request, status: newStatus, reviewedAt: nowIso },
      };
    } catch {
      return { ok: false, error: 'Network error updating payment request in Supabase.' };
    }
  }

  // Local fallback
  const current = loadPaymentRequests();
  const next = current.map((item) =>
    item.id === request.id
      ? {
          ...item,
          status: newStatus,
          reviewedAt: nowIso,
          expiresAt: newStatus === 'approved' ? expiresAt : item.expiresAt,
        }
      : item
  );
  savePaymentRequests(next);
  if (newStatus === 'approved') {
    grantPlanToUser(request.email, request.plan === 'ultra' ? 'ultra' : 'pro', expiresAt);
  }
  return {
    ok: true,
    daysGranted,
    updated: { ...request, status: newStatus, reviewedAt: nowIso },
  };
}

export function approvePaymentRequest(requestId: string): {
  requests: PaymentRequestRecord[];
  approvedEmail: string | null;
  approvedPlan: 'pro' | 'ultra';
  daysGranted: number;
} {
  const current = loadPaymentRequests();
  const now = new Date();
  let approvedEmail: string | null = null;
  let approvedPlan: 'pro' | 'ultra' = 'pro';
  let daysGranted = 30;
  let targetExpiry = new Date(now.getTime() + 30 * 86_400_000).toISOString();

  const next = current.map((item) => {
    if (item.id !== requestId) return item;
    approvedEmail = item.email;
    approvedPlan = item.plan === 'ultra' ? 'ultra' : 'pro';
    daysGranted = item.billingCycle === 'yearly' ? 365 : 30;
    targetExpiry = new Date(now.getTime() + daysGranted * 86_400_000).toISOString();
    return {
      ...item,
      status: 'approved' as const,
      reviewedAt: now.toISOString(),
      expiresAt: targetExpiry,
    };
  });

  savePaymentRequests(next);
  if (approvedEmail) {
    grantPlanToUser(approvedEmail, approvedPlan, targetExpiry);
  }
  return { requests: next, approvedEmail, approvedPlan, daysGranted };
}

export function rejectPaymentRequest(requestId: string): PaymentRequestRecord[] {
  const current = loadPaymentRequests();
  const next = current.map((item) =>
    item.id === requestId
      ? { ...item, status: 'rejected' as const, reviewedAt: new Date().toISOString() }
      : item
  );
  savePaymentRequests(next);
  return next;
}
