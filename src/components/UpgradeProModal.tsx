import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Mic,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getEffectivePlan,
  hasUltraAccess,
  isOwnerAccount,
  type UserProfile,
} from '../lib/authService';
import { cn } from '../lib/format';
import { submitUpiPaymentRequestAsync, type PaymentRequestRecord } from '../lib/paymentRequests';
import {
  getTierAmountInr,
  getTierDisplayPriceInr,
  PAYMENT_GATEWAY_ENABLED,
  startCheckout,
  TIER_PRICING_INR,
  UPI_CONFIG,
  type BillingCycle,
  type PaidTierId,
} from '../lib/pricing';

interface UpgradeProModalProps {
  open: boolean;
  user: UserProfile | null;
  initialTier?: PaidTierId;
  onClose: () => void;
  onRequestSignIn: () => void;
  onPaymentSubmitted?: (records: PaymentRequestRecord[]) => void;
}

const COMPARE_BENEFITS: Array<{
  label: string;
  free: boolean | string;
  pro: boolean | string;
  ultra: boolean | string;
}> = [
  { label: 'AI Model Rankings & Live Sync', free: 'Basic', pro: 'Full', ultra: 'Full' },
  { label: 'Free & Paid AI Directory (120+ Tools)', free: false, pro: true, ultra: true },
  { label: 'Master Prompt Studio (BYOK)', free: 'Limited', pro: 'Unlimited', ultra: 'Unlimited' },
  { label: 'Safety Radar & GitHub Repo Checker', free: 'Standard', pro: 'Full', ultra: 'Full' },
  { label: 'Ideas Vault & Priority Updates', free: false, pro: true, ultra: true },
  { label: 'Hybrid Voice Assistant (Hinglish / English)', free: false, pro: false, ultra: true },
  { label: 'Smart BYOK AI Voice Answers', free: false, pro: false, ultra: true },
  { label: 'Spoken Safety Radar Scam Warnings', free: false, pro: false, ultra: true },
  { label: 'Screen-Share Scam Guard (Desktop Web • Android App Soon)', free: false, pro: false, ultra: true },
];

function MatrixCell({ value }: { value: boolean | string }) {
  if (typeof value === 'string') {
    return <span className="font-mono text-[10.5px] font-semibold text-slate-200">{value}</span>;
  }
  return value ? (
    <Check className="mx-auto h-4 w-4 text-[#00E5A0]" />
  ) : (
    <X className="mx-auto h-4 w-4 text-slate-600" />
  );
}

export function UpgradeProModal({
  open,
  user,
  initialTier = 'ultra',
  onClose,
  onRequestSignIn,
  onPaymentSubmitted,
}: UpgradeProModalProps) {
  const [step, setStep] = useState<'plans' | 'payment'>('plans');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [selectedTier, setSelectedTier] = useState<PaidTierId>(initialTier);

  const [qrFailed, setQrFailed] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [payerEmail, setPayerEmail] = useState('');
  const [payerName, setPayerName] = useState('');
  const [utrId, setUtrId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const owner = isOwnerAccount(user);
      setStep('plans');
      setSelectedTier(initialTier);
      setPayerEmail(owner ? '' : (user?.email ?? ''));
      setPayerName(
        owner
          ? 'MR.KARAN'
          : user?.fullName?.trim().toLowerCase() === 'site owner'
          ? 'MR.KARAN'
          : (user?.fullName ?? '')
      );
      setUtrId('');
      setFormError(null);
      setSubmittedSuccess(false);
      setGatewayNotice(null);
      setQrFailed(false);
    }
    wasOpenRef.current = open;
  }, [open, user, initialTier]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const owner = isOwnerAccount(user);
  const effectivePlan = getEffectivePlan(user);
  const isUltra = hasUltraAccess(user);
  const payAmountInr = getTierAmountInr(selectedTier, cycle);
  const tierMeta = TIER_PRICING_INR[selectedTier];

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(UPI_CONFIG.upiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleRazorpayClick = () => {
    const res = startCheckout(selectedTier, 'INR', user);
    setGatewayNotice(res.message);
  };

  const handleSubmitUpi = async () => {
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await submitUpiPaymentRequestAsync({
        userId: user?.id,
        email: payerEmail,
        fullName: payerName,
        utrId,
        amountInr: payAmountInr,
        plan: selectedTier,
        billingCycle: cycle,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setSubmittedSuccess(true);
      setUtrId('');
      onPaymentSubmitted?.(res.all);
    } finally {
      setSubmitting(false);
    }
  };

  const openPaymentFor = (tier: PaidTierId) => {
    setSelectedTier(tier);
    setSubmittedSuccess(false);
    setFormError(null);
    setGatewayNotice(null);
    setStep('payment');
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="AI Pulse Pricing and Upgrade"
    >
      <div
        className="fixed inset-0 bg-[#020205]/85 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-cinematic-enter relative z-10 flex max-h-[93vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#07080f] text-white shadow-[0_24px_90px_-20px_rgba(124,92,252,0.5)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-3">
            {step === 'payment' && (
              <button
                type="button"
                onClick={() => setStep('plans')}
                aria-label="Back to pricing plans"
                className="rounded-xl border border-white/15 bg-white/[0.05] p-2 text-slate-300 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7C5CFC]/30 to-[#00E5A0]/20 text-[#C4B5FD] ring-1 ring-inset ring-[#7C5CFC]/40">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-hero text-lg font-extrabold uppercase tracking-tight text-white sm:text-2xl">
                {step === 'plans'
                  ? 'Unlock the Power of AI Pulse'
                  : `Complete ${tierMeta.name} Payment — ₹${payAmountInr}`}
              </h2>
              <p className="text-xs text-slate-400">
                {step === 'plans'
                  ? 'Choose Free, Pro (₹49/mo), or Ultra (₹99/mo) with Voice & Screen Scam Guard.'
                  : `${cycle === 'yearly' ? 'Yearly (Save 20%)' : 'Monthly'} billing · Activates within 24 hours of UTR verification.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Upgrade modal"
            className="rounded-xl border border-white/12 p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
          {isUltra && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#00E5A0]/35 bg-[#00E5A0]/10 px-4 py-2.5 text-xs font-medium text-[#00E5A0]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {owner
                  ? 'MR.KARAN — every Pro & Ultra feature is unlocked with zero paywall.'
                  : 'Your account already has active AI Pulse Ultra access.'}
              </span>
            </div>
          )}

          {step === 'plans' ? (
            <>
              {/* Billing Cycle Toggle Pill */}
              <div className="flex justify-center">
                <div className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCycle('yearly')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-4 py-2 transition',
                      cycle === 'yearly'
                        ? 'bg-white text-[#050507] shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    )}
                  >
                    <span>Pay Yearly</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase',
                        cycle === 'yearly'
                          ? 'bg-[#00E5A0]/25 text-emerald-950'
                          : 'bg-[#00E5A0]/15 text-[#00E5A0]'
                      )}
                    >
                      Save 20%
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycle('monthly')}
                    className={cn(
                      'rounded-full px-4 py-2 transition',
                      cycle === 'monthly'
                        ? 'bg-white text-[#050507] shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    )}
                  >
                    Pay Monthly
                  </button>
                </div>
              </div>

              {/* 3 Side-by-Side Glass Cards */}
              <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-3">
                {/* FREE */}
                <div className="glass-panel-dark flex flex-col justify-between rounded-3xl p-5">
                  <div className="space-y-4">
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Free
                      </p>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="font-hero text-4xl font-extrabold text-white">₹0</span>
                        <span className="text-xs text-slate-400">/ month</span>
                      </div>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">
                        Essential rankings &amp; standard link safety checks.
                      </p>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-300">
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Basic AI model rankings</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Limited Prompt Studio access</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Standard Safety Radar link scan</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-6 w-full rounded-full border border-white/15 bg-white/[0.06] py-2.5 text-xs font-bold text-white transition hover:bg-white/[0.12]"
                  >
                    {effectivePlan === 'free' ? 'Current Plan' : 'Continue with Free'}
                  </button>
                </div>

                {/* PRO ₹49 */}
                <div className="glass-panel-dark flex flex-col justify-between rounded-3xl p-5">
                  <div className="space-y-4">
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#00E5A0]">
                        Pro
                      </p>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="font-hero text-4xl font-extrabold text-white">
                          {getTierDisplayPriceInr('pro', cycle)}
                        </span>
                        <span className="text-xs text-slate-400">/ month</span>
                      </div>
                      {cycle === 'yearly' && (
                        <p className="font-mono text-[10.5px] text-[#00E5A0]">
                          Billed ₹{TIER_PRICING_INR.pro.yearlyTotal} / year
                        </p>
                      )}
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">
                        {TIER_PRICING_INR.pro.tagline}
                      </p>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-200">
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Full rankings &amp; 120+ audited AI tools</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Unlimited Prompt Studio &amp; Ideas Vault</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Full Safety Radar &amp; priority updates</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => openPaymentFor('pro')}
                    className="mt-6 w-full rounded-full border border-[#00E5A0]/50 bg-[#00E5A0]/15 py-2.5 text-xs font-extrabold text-[#00E5A0] transition hover:bg-[#00E5A0]/25"
                  >
                    {effectivePlan === 'pro' ? 'Extend Pro' : 'Upgrade to Pro'}
                  </button>
                </div>

                {/* ULTRA ₹99 — Highlighted Best Offer */}
                <div className="ultra-glow-border relative flex flex-col justify-between rounded-3xl p-5">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#7C5CFC] via-indigo-500 to-sky-400 px-3.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white shadow-lg shadow-[#7C5CFC]/45">
                    Best Offer
                  </span>
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                          Ultra
                        </p>
                        <Mic className="h-4 w-4 text-[#00E5A0]" />
                      </div>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="font-hero text-4xl font-extrabold text-white">
                          {getTierDisplayPriceInr('ultra', cycle)}
                        </span>
                        <span className="text-xs text-slate-400">/ month</span>
                      </div>
                      {cycle === 'yearly' && (
                        <p className="font-mono text-[10.5px] text-[#00E5A0]">
                          Billed ₹{TIER_PRICING_INR.ultra.yearlyTotal} / year
                        </p>
                      )}
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-300">
                        {TIER_PRICING_INR.ultra.tagline}
                      </p>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-100">
                      <li className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C4B5FD]" />
                        <span>Everything in Pro</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Voice Assistant (Basic + Smart BYOK AI)</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        <span>Screen-Share Scam Guard (Desktop Web • Android App Soon)</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => openPaymentFor('ultra')}
                    className="neon-pill-btn mt-6 w-full rounded-full py-2.5 text-xs font-extrabold text-white"
                  >
                    {effectivePlan === 'ultra' ? 'Extend Ultra' : 'Upgrade to Ultra'}
                  </button>
                </div>
              </div>

              {/* Compare All Benefits Matrix */}
              <div className="glass-panel-dark overflow-hidden rounded-3xl">
                <div className="border-b border-white/[0.08] px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold text-white">
                    Compare all benefits
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                        <th className="px-5 py-3 font-semibold">Feature</th>
                        <th className="px-4 py-3 text-center font-semibold">Free</th>
                        <th className="px-4 py-3 text-center font-semibold text-[#00E5A0]">
                          Pro (₹49)
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-[#C4B5FD]">
                          Ultra (₹99)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {COMPARE_BENEFITS.map((row) => (
                        <tr key={row.label} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-2.5 text-slate-200">{row.label}</td>
                          <td className="px-4 py-2.5 text-center">
                            <MatrixCell value={row.free} />
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <MatrixCell value={row.pro} />
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <MatrixCell value={row.ultra} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Selected Plan Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#7C5CFC]/35 bg-[#7C5CFC]/10 px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Crown className="h-4 w-4 text-[#C4B5FD]" />
                  <div>
                    <p className="font-bold text-white">
                      Selected Plan: AI Pulse {tierMeta.name} ({cycle === 'yearly' ? 'Yearly' : 'Monthly'})
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Switch anytime before submitting your UTR.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['pro', 'ultra'] as PaidTierId[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSelectedTier(t)}
                      className={cn(
                        'rounded-full px-3 py-1 font-mono text-[10.5px] font-bold uppercase transition',
                        selectedTier === t
                          ? 'bg-white text-[#050507]'
                          : 'border border-white/15 text-slate-300 hover:text-white'
                      )}
                    >
                      {t} ₹{getTierAmountInr(t, cycle)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Instant Gateway (Razorpay) */}
              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-slate-400">
                    <CreditCard className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-white">
                        Instant Gateway (Razorpay)
                      </p>
                      {!PAYMENT_GATEWAY_ENABLED && (
                        <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Coming Soon
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Automated Card / UPI / NetBanking checkout with instant unlock.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!PAYMENT_GATEWAY_ENABLED}
                  onClick={handleRazorpayClick}
                  className="shrink-0 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-400 transition disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {PAYMENT_GATEWAY_ENABLED ? `Pay ₹${payAmountInr} Instantly` : 'Coming Soon'}
                </button>
              </div>

              {gatewayNotice && (
                <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2 text-[11px] text-sky-300">
                  {gatewayNotice}
                </div>
              )}

              {/* Pay via UPI QR (Active Now) */}
              <div className="space-y-4 rounded-2xl border border-[#00E5A0]/35 bg-[#00E5A0]/[0.05] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-[18px] w-[18px] text-[#00E5A0]" />
                    <h3 className="font-display text-sm font-bold text-white">
                      Pay via UPI QR — 24-Hour Approval
                    </h3>
                  </div>
                  <span className="rounded-full border border-[#00E5A0]/40 bg-[#00E5A0]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#00E5A0]">
                    Active Now · ₹{payAmountInr}
                  </span>
                </div>

                {submittedSuccess ? (
                  <div className="animate-fade-up space-y-3 rounded-2xl border border-[#00E5A0]/45 bg-[#00E5A0]/12 p-5 text-center">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-[#00E5A0]" />
                    <div className="space-y-1">
                      <p className="font-hero text-lg font-extrabold uppercase tracking-tight text-white">
                        Thank You! Request Received
                      </p>
                      <p className="text-xs font-medium text-[#00E5A0]">
                        Your {tierMeta.name} ({cycle === 'yearly' ? 'Yearly' : 'Monthly'}) payment submission is queued for verification.
                      </p>
                    </div>
                    <ol className="mx-auto max-w-sm space-y-1 rounded-xl border border-white/10 bg-black/35 p-3 text-left text-[11px] text-slate-200">
                      <li>1. MR.KARAN verifies your 12-digit UTR inside the Approval Queue.</li>
                      <li>
                        2. Your account upgrades to <strong>{tierMeta.name}</strong> ({cycle === 'yearly' ? '+365 Days' : '+30 Days'}) within 24 hours.
                      </li>
                      <li>
                        3. Questions? Email{' '}
                        <a
                          href="mailto:contact@aipulseweb.com"
                          className="font-semibold text-[#00E5A0] hover:underline"
                        >
                          contact@aipulseweb.com
                        </a>
                        .
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-[176px_1fr] sm:items-start">
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="flex h-44 w-44 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white p-2 shadow-sm">
                        {!qrFailed ? (
                          <img
                            src={UPI_CONFIG.qrImagePath}
                            alt={`UPI Payment QR Code for ₹${payAmountInr} AI Pulse ${tierMeta.name}`}
                            className="h-full w-full object-contain"
                            onError={() => setQrFailed(true)}
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 p-2 text-center text-slate-600">
                            <QrCode className="h-12 w-12 text-slate-400" />
                            <p className="text-[10px] font-semibold leading-tight">
                              Place QR image at <code className="font-mono text-slate-900">/public/upi-qr.png</code>
                            </p>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="inline-flex w-full items-center justify-between gap-1.5 rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 font-mono text-[10.5px] font-semibold text-white transition hover:border-[#00E5A0]/50"
                      >
                        <span className="truncate">{UPI_CONFIG.upiId}</span>
                        {copiedUpi ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                      </button>
                    </div>

                    <div className="space-y-3">
                      <ol className="space-y-1 text-[11px] text-slate-300">
                        <li>
                          1. Scan the QR or pay{' '}
                          <strong className="text-white">₹{payAmountInr}</strong> to the UPI ID using PhonePe, GPay, or Paytm.
                        </li>
                        <li>
                          2. Copy the{' '}
                          <strong className="text-white">12-digit UTR / Transaction ID</strong> from your receipt.
                        </li>
                        <li>
                          3. Submit below — your account upgrades to{' '}
                          <strong className="text-white">{tierMeta.name}</strong> once verified.
                        </li>
                      </ol>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={payerName}
                          onChange={(e) => setPayerName(e.target.value)}
                          placeholder="Your name"
                          aria-label="Payer name"
                          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5A0]/60 focus:outline-none"
                        />
                        <input
                          type="email"
                          value={payerEmail}
                          onChange={(e) => setPayerEmail(e.target.value)}
                          placeholder="Account email"
                          aria-label="Account email"
                          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5A0]/60 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <label htmlFor="upi-utr-input" className="font-semibold text-slate-300">
                            12-Digit UTR / Transaction ID
                          </label>
                          <span
                            className={cn(
                              'font-mono font-bold',
                              utrId.length === 12 ? 'text-[#00E5A0]' : 'text-slate-500'
                            )}
                          >
                            {utrId.length}/12
                          </span>
                        </div>
                        <input
                          id="upi-utr-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={12}
                          value={utrId}
                          onChange={(e) => {
                            setUtrId(e.target.value.replace(/\D/g, '').slice(0, 12));
                            setFormError(null);
                          }}
                          placeholder="e.g., 435612345678"
                          className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm tracking-wider text-white placeholder:text-slate-500 focus:border-[#00E5A0]/60 focus:outline-none"
                        />
                      </div>

                      {formError && (
                        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formError}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitUpi()}
                        className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {submitting
                          ? 'Submitting...'
                          : `Submit for Verification (₹${payAmountInr})`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="text-center text-[10.5px] text-slate-400">
            No card details are ever stored on AI Pulse. Plans unlock within 24 hours of UTR verification.
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-black/35 px-6 py-3.5">
          {!user ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestSignIn();
              }}
              className="rounded-full border border-sky-500/40 bg-sky-500/10 px-4 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
            >
              Sign In First
            </button>
          ) : owner ? (
            <span className="font-hero text-[11px] font-bold tracking-wider text-amber-300">
              MR.KARAN
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
