import { grantPlanToUser } from './authService';

export const PAYMENT_REQUESTS_KEY = 'ai_pulse_payment_requests_v1';

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequestRecord {
  id: string;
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

export function submitUpiPaymentRequest(input: {
  email: string;
  fullName: string;
  utrId: string;
  amountInr?: number;
  plan?: 'pro' | 'ultra';
  billingCycle?: 'monthly' | 'yearly';
}): { ok: true; record: PaymentRequestRecord; all: PaymentRequestRecord[] } | { ok: false; error: string } {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim() || email.split('@')[0] || 'User';
  const utrId = input.utrId.replace(/\D/g, '');
  const plan: 'pro' | 'ultra' = input.plan === 'ultra' ? 'ultra' : 'pro';
  const billingCycle: 'monthly' | 'yearly' = input.billingCycle === 'yearly' ? 'yearly' : 'monthly';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please sign in or enter a valid account email address.' };
  }
  if (!/^\d{12}$/.test(utrId)) {
    return { ok: false, error: 'Please enter a valid 12-digit numeric UTR / Transaction ID.' };
  }

  const current = loadPaymentRequests();
  const dup = current.find((r) => r.utrId === utrId && r.status !== 'rejected');
  if (dup) {
    return { ok: false, error: 'This 12-digit UTR ID has already been submitted for verification.' };
  }

  const record: PaymentRequestRecord = {
    id: `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    email,
    fullName,
    utrId,
    amountInr: input.amountInr ?? (plan === 'ultra' ? 99 : 49),
    plan,
    billingCycle,
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };

  const next = [record, ...current];
  savePaymentRequests(next);
  return { ok: true, record, all: next };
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
