import { hasProAccess, hasUltraAccess, type UserPlan, type UserProfile } from './authService';

export type PricingCurrency = 'INR' | 'USD';
export type RegionOverride = 'auto' | 'india' | 'global';
export type BillingCycle = 'monthly' | 'yearly';
export type PaidTierId = 'pro' | 'ultra';

/**
 * Toggle to `true` once your live Razorpay backend order + webhook endpoint is deployed.
 * When `false`, the Upgrade Modal displays Razorpay as Disabled / "Coming Soon"
 * and keeps Pay via UPI QR active as the primary payment method.
 */
export const PAYMENT_GATEWAY_ENABLED = false;

export const UPI_CONFIG = {
  upiId: 'aipulsepatel@fam',
  payeeName: 'AI Pulse',
  qrImagePath: '/upi-qr.png', // Served from public/upi-qr.png -> dist/upi-qr.png
  amountInr: 49,
  amountLabel: '₹49 / month',
} as const;

export const TIER_PRICING_INR: Record<
  PaidTierId,
  {
    id: PaidTierId;
    name: string;
    monthly: number;
    yearlyPerMonth: number;
    yearlyTotal: number;
    tagline: string;
    badge?: string;
  }
> = {
  pro: {
    id: 'pro',
    name: 'Pro',
    monthly: 49,
    yearlyPerMonth: 39,
    yearlyTotal: 468,
    tagline: 'Full AI rankings, unlimited Prompt Studio, full Safety Radar & Ideas Vault.',
  },
  ultra: {
    id: 'ultra',
    name: 'Ultra',
    monthly: 99,
    yearlyPerMonth: 79,
    yearlyTotal: 948,
    tagline: 'Everything in Pro + Hybrid Voice Assistant & Screen-Share Scam Guard.',
    badge: 'Best Offer',
  },
};

export function getTierAmountInr(tier: PaidTierId, cycle: BillingCycle): number {
  const spec = TIER_PRICING_INR[tier];
  return cycle === 'yearly' ? spec.yearlyTotal : spec.monthly;
}

export function getTierDisplayPriceInr(tier: PaidTierId, cycle: BillingCycle): string {
  const spec = TIER_PRICING_INR[tier];
  return cycle === 'yearly' ? `₹${spec.yearlyPerMonth}` : `₹${spec.monthly}`;
}

export function canAccessUltraFeatures(user: UserProfile | null): boolean {
  return hasUltraAccess(user);
}

export const REGION_OVERRIDE_KEY = 'ai_pulse_region_override_v1';

export interface GeoPricingInfo {
  currency: PricingCurrency;
  amount: number;
  symbol: string;
  formatted: string;
  period: string;
  label: string;
  regionLabel: 'India' | 'International';
  gatewayLabel: string;
  isIndiaDetected: boolean;
}

export const PRO_PRICING: Record<
  PricingCurrency,
  {
    amount: number;
    symbol: string;
    formatted: string;
    period: string;
    label: string;
    regionLabel: 'India' | 'International';
    gatewayLabel: string;
  }
> = {
  INR: {
    amount: 49,
    symbol: '₹',
    formatted: '₹49',
    period: '/ month',
    label: '₹49 / month',
    regionLabel: 'India',
    gatewayLabel: 'Razorpay / UPI QR',
  },
  USD: {
    amount: 2,
    symbol: '$',
    formatted: '$2',
    period: '/ month',
    label: '$2 / month',
    regionLabel: 'International',
    gatewayLabel: 'Standard Access',
  },
};

export function isLikelyIndiaUser(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return true;
  } catch {
    // Ignore Intl errors
  }

  try {
    const locales = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ].filter(Boolean);
    if (locales.some((loc) => /^en-IN$/i.test(loc) || /^hi-IN$/i.test(loc) || /-IN$/i.test(loc))) {
      return true;
    }
  } catch {
    // Ignore navigator errors
  }

  return false;
}

export function loadRegionOverride(): RegionOverride {
  try {
    const raw = localStorage.getItem(REGION_OVERRIDE_KEY);
    if (raw === 'india' || raw === 'global' || raw === 'auto') return raw;
  } catch {
    // Ignore
  }
  return 'auto';
}

export function saveRegionOverride(mode: RegionOverride): void {
  try {
    if (mode === 'auto') localStorage.removeItem(REGION_OVERRIDE_KEY);
    else localStorage.setItem(REGION_OVERRIDE_KEY, mode);
  } catch {
    // Ignore
  }
}

export function isIndiaRegionActive(override?: RegionOverride): boolean {
  const effective = override ?? loadRegionOverride();
  if (effective === 'india') return true;
  if (effective === 'global') return false;
  return isLikelyIndiaUser();
}

/**
 * Unified access rule for Free & Paid AI and Safety Radar:
 * - Pro / Owner accounts ALWAYS have access.
 * - International (outside India) visitors automatically get free access.
 * - India visitors without Pro / Owner access see the ₹49/month Upgrade flow.
 */
export function canAccessProTabs(
  user: UserProfile | null,
  regionOverride?: RegionOverride
): boolean {
  if (hasProAccess(user)) return true;
  return !isIndiaRegionActive(regionOverride);
}

/**
 * Lightweight client-side geo-pricing helper.
 * Detects India via browser timezone/locale with zero external tracking or paid APIs.
 */
export function getPricingForUser(
  overrideCurrency?: PricingCurrency,
  regionOverride?: RegionOverride
): GeoPricingInfo {
  const isIndiaDetected = isIndiaRegionActive(regionOverride);
  const currency: PricingCurrency = overrideCurrency ?? (isIndiaDetected ? 'INR' : 'USD');
  const spec = PRO_PRICING[currency];
  return {
    currency,
    ...spec,
    isIndiaDetected,
  };
}

export interface CheckoutResult {
  ok: boolean;
  gateway: string;
  message: string;
}

/**
 * Payment-ready checkout placeholder handler.
 * Plug in live Razorpay order creation + webhook when PAYMENT_GATEWAY_ENABLED becomes true.
 */
export function startCheckout(
  plan: UserPlan,
  currency: PricingCurrency,
  user: UserProfile | null
): CheckoutResult {
  const spec = PRO_PRICING[currency];
  const account = user?.email ?? 'your account';

  if (currency === 'INR') {
    if (!PAYMENT_GATEWAY_ENABLED) {
      return {
        ok: false,
        gateway: 'Razorpay',
        message: 'Instant Razorpay gateway is coming soon. Please use Pay via UPI QR below for 24-hour manual activation.',
      };
    }
    return {
      ok: false,
      gateway: 'Razorpay',
      message: `Razorpay checkout ready for ${plan.toUpperCase()} (${spec.label}) on ${account}. Connect your backend order endpoint & webhook before accepting live payments.`,
    };
  }

  return {
    ok: false,
    gateway: 'Stripe / Lemon Squeezy',
    message: 'Checkout is not required in your region.',
  };
}
