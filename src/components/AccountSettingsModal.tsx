import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Globe,
  LogOut,
  MapPin,
  Mic,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Upload,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AI_FOCUS_OPTIONS,
  canAccessAdminControls,
  getEffectivePlan,
  getPlanDisplayLabel,
  hasProAccess,
  hasUltraAccess,
  isOwnerAccount,
  USE_CASE_OPTIONS,
  type AiFocusArea,
  type UserPlan,
  type UserProfile,
  type UserUseCase,
} from '../lib/authService';
import { cn } from '../lib/format';
import {
  fetchPaymentRequestsFromSupabase,
  reviewPaymentRequestAsync,
  type PaymentRequestRecord,
} from '../lib/paymentRequests';
import { isIndiaRegionActive, type PaidTierId, type RegionOverride } from '../lib/pricing';
import {
  fetchAllDeviceSignIns,
  type DeviceSignInRecord,
} from '../lib/deviceTracker';
import {
  fetchAllProGrants,
  formatGrantCountdown,
  grantProByEmail,
  isGrantActive,
  PRO_GRANT_DURATIONS,
  PROTECTED_OWNER_EMAIL,
  revokeProGrant,
  type GrantPlanType,
  type ProGrantDurationId,
  type ProGrantRecord,
} from '../lib/proGrants';
import type { VoiceAssistantPrefs } from '../lib/voiceAssistant';
import { VoiceSettingsPanel } from './VoiceSettingsPanel';

interface AccountSettingsModalProps {
  open: boolean;
  user: UserProfile | null;
  initialSection?: 'profile' | 'voice' | 'owner';
  onClose: () => void;
  onSaveProfile: (patch: {
    fullName: string;
    useCase: UserUseCase | '';
    focusAreas: AiFocusArea[];
  }) => void;
  onChangeOwnerPreviewPlan: (plan: UserPlan) => void;
  regionOverride: RegionOverride;
  onChangeRegionOverride: (mode: RegionOverride) => void;
  paymentRequests: PaymentRequestRecord[];
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string) => void;
  onOpenUpgrade: (tier?: PaidTierId) => void;
  onOpenApiSettings: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
  voicePrefs: VoiceAssistantPrefs;
  onChangeVoicePrefs: (next: VoiceAssistantPrefs) => void;
  alertsEnabled?: boolean;
  onToggleAlerts?: () => void;
  onUpdateGpsLocation?: () => void;
  gpsBusy?: boolean;
  screenSharing: boolean;
  screenStatus: string | null;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

export function AccountSettingsModal({
  open,
  user,
  initialSection = 'profile',
  onClose,
  onSaveProfile,
  onChangeOwnerPreviewPlan,
  regionOverride,
  onChangeRegionOverride,
  paymentRequests,
  onApproveRequest,
  onRejectRequest,
  onOpenUpgrade,
  onOpenApiSettings,
  onOpenAdmin,
  onSignOut,
  voicePrefs,
  onChangeVoicePrefs,
  alertsEnabled = false,
  onToggleAlerts,
  onUpdateGpsLocation,
  gpsBusy = false,
  screenSharing,
  screenStatus,
  onStartScreenShare,
  onStopScreenShare,
}: AccountSettingsModalProps) {
  const [section, setSection] = useState<'profile' | 'voice' | 'owner'>('profile');
  const [fullName, setFullName] = useState('');
  const [useCase, setUseCase] = useState<UserUseCase | ''>('');
  const [focusAreas, setFocusAreas] = useState<AiFocusArea[]>([]);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [deviceRows, setDeviceRows] = useState<DeviceSignInRecord[]>([]);
  const [deviceSource, setDeviceSource] = useState<'supabase' | 'local'>('local');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [grantRows, setGrantRows] = useState<ProGrantRecord[]>([]);
  const [loadingGrants, setLoadingGrants] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [grantEmailInput, setGrantEmailInput] = useState('');
  const [grantNoteInput, setGrantNoteInput] = useState('');
  const [grantDuration, setGrantDuration] = useState<ProGrantDurationId>('1mo');
  const [grantPlan, setGrantPlan] = useState<GrantPlanType>('pro');
  const [subscriberFilter, setSubscriberFilter] = useState<'all' | 'pro' | 'ultra_pro'>('all');
  const [grantBusy, setGrantBusy] = useState(false);
  const [revokingGrantId, setRevokingGrantId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [livePayments, setLivePayments] = useState<PaymentRequestRecord[] | null>(null);
  const [paymentSource, setPaymentSource] = useState<'supabase' | 'local'>('local');
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);

  const owner = isOwnerAccount(user);

  // Reset draft fields & active tab only when modal transitions closed -> open
  // so Save Profile feedback and Owner Panel mode switches stay visible.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current && user) {
      setSection(initialSection);
      setFullName(user.fullName || '');
      setUseCase(user.useCase || '');
      setFocusAreas(user.focusAreas || []);
      setSavedNote(null);
    }
    wasOpenRef.current = open;
  }, [open, user, initialSection]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !user || !owner || section !== 'owner') return;
    let cancelled = false;
    setLoadingDevices(true);
    setDeviceError(null);
    setLoadingPayments(true);
    setPaymentError(null);

    void fetchAllDeviceSignIns()
      .then((res) => {
        if (cancelled) return;
        setDeviceRows(Array.isArray(res?.rows) ? res.rows : []);
        setDeviceSource(res?.source === 'supabase' ? 'supabase' : 'local');
        if (res?.error) setDeviceError(res.error);
      })
      .catch(() => {
        if (cancelled) return;
        setDeviceRows([]);
        setDeviceError('Could not load sign-in logs right now.');
      })
      .finally(() => {
        if (!cancelled) setLoadingDevices(false);
      });

    void fetchPaymentRequestsFromSupabase()
      .then((res) => {
        if (cancelled) return;
        setPaymentSource(res?.source === 'supabase' ? 'supabase' : 'local');
        if (res?.source === 'supabase') {
          setLivePayments(Array.isArray(res.rows) ? res.rows : []);
        } else {
          setLivePayments(null);
        }
        if (res?.error) setPaymentError(res.error);
      })
      .catch(() => {
        if (cancelled) return;
        setPaymentError('Could not load payment requests right now.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPayments(false);
      });

    setLoadingGrants(true);
    setGrantError(null);
    void fetchAllProGrants()
      .then((res) => {
        if (cancelled) return;
        setGrantRows(Array.isArray(res.rows) ? res.rows : []);
        if (res.error) setGrantError(res.error);
      })
      .catch(() => {
        if (cancelled) return;
        setGrantError('Could not load free Pro grants right now.');
      })
      .finally(() => {
        if (!cancelled) setLoadingGrants(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, user, owner, section, refreshTick]);

  // Live 1s countdown ticker while Owner Pro Grants panel is open
  useEffect(() => {
    if (!open || !owner || section !== 'owner' || grantRows.length === 0) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open, owner, section, grantRows.length]);

  if (!open || !user) return null;

  const effectivePlan = getEffectivePlan(user);
  const planLabel = getPlanDisplayLabel(effectivePlan);
  const proEnabled = hasProAccess(user);
  const ultraEnabled = hasUltraAccess(user);
  const adminEnabled = canAccessAdminControls(user);
  const indiaActive = isIndiaRegionActive(regionOverride);
  const displayedPayments = paymentSource === 'supabase' && livePayments ? livePayments : (paymentRequests ?? []);
  const pendingCount = displayedPayments.filter((r) => r.status === 'pending').length;
  const uniqueUsersCount = new Set(
    (deviceRows ?? []).map((r) => (r?.email ?? '').toLowerCase()).filter(Boolean)
  ).size;

  const handleReviewPayment = async (req: PaymentRequestRecord, status: 'approved' | 'rejected') => {
    setPaymentError(null);
    setBusyPaymentId(req.id);
    try {
      if (req.source === 'supabase') {
        const res = await reviewPaymentRequestAsync(req, status);
        if (!res.ok) {
          setPaymentError(res.error ?? 'Could not update payment request.');
          return;
        }
        if (res.updated) {
          setLivePayments((prev) =>
            (prev ?? []).map((item) => (item.id === req.id ? res.updated! : item))
          );
        }
      } else {
        if (status === 'approved') onApproveRequest(req.id);
        else onRejectRequest(req.id);
      }
    } finally {
      setBusyPaymentId(null);
    }
  };

  const toggleFocus = (area: AiFocusArea) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area]
    );
    setSavedNote(null);
  };

  const handleSave = () => {
    onSaveProfile({
      fullName: fullName.trim() || user.email.split('@')[0],
      useCase,
      focusAreas,
    });
    setSavedNote('Profile preferences saved locally.');
  };

  return (
    <div
      className="fixed inset-0 z-[10000] flex h-screen w-screen flex-col overflow-hidden bg-[color:var(--bg-canvas)]"
      role="dialog"
      aria-modal="true"
      aria-label="Account Settings"
    >
      <div className="glass-modal flex h-full w-full flex-col overflow-hidden border-0">
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-subtle bg-[color:var(--bg-surface)]">
          <div className="mx-auto flex w-full max-w-7xl items-start justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/20 to-violet-500/20 font-display text-sm font-extrabold text-primary ring-1 ring-inset ring-sky-500/30">
              {(user.fullName || user.email).slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-primary">Account Settings</h2>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                    effectivePlan === 'owner'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : effectivePlan === 'ultra'
                      ? 'border-[#7C5CFC]/50 bg-[#7C5CFC]/15 text-[#7C5CFC] dark:text-[#C4B5FD]'
                      : effectivePlan === 'pro'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary'
                  )}
                >
                  {planLabel}
                </span>
              </div>
              <p className="truncate font-mono text-[11px] text-muted">
                {user.email} ·{' '}
                {user.authProvider === 'google'
                  ? 'Google'
                  : user.authProvider === 'password'
                  ? 'Email & Password'
                  : 'Legacy Session'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account Settings"
            className="rounded-xl border border-subtle p-2 text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
          </div>
        </div>

        {/* Sticky Section Tabs */}
        <div className="shrink-0 border-b border-subtle bg-[color:var(--bg-elevated)]/45">
          <div className="mx-auto flex w-full max-w-7xl gap-1.5 overflow-x-auto px-4 py-2 sm:px-8">
          <button
            type="button"
            onClick={() => setSection('profile')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              section === 'profile'
                ? 'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300'
                : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
            )}
          >
            <User className="h-3.5 w-3.5" />
            Profile
          </button>
          <button
            type="button"
            onClick={() => setSection('voice')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              section === 'voice'
                ? 'bg-[#7C5CFC]/18 text-[#7C5CFC] ring-1 ring-inset ring-[#7C5CFC]/35 dark:text-[#C4B5FD]'
                : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
            )}
          >
            <Mic className="h-3.5 w-3.5" />
            Voice Assistant
            {!ultraEnabled && (
              <span className="rounded-full bg-[#7C5CFC]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#C4B5FD]">
                ₹99
              </span>
            )}
          </button>
          {owner && (
            <button
              type="button"
              onClick={() => setSection('owner')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                section === 'owner'
                  ? 'bg-amber-500/15 text-amber-700 ring-1 ring-inset ring-amber-500/35 dark:text-amber-300'
                  : 'text-secondary hover:bg-[color:var(--bg-hover)] hover:text-primary'
              )}
            >
              <Crown className="h-3.5 w-3.5" />
              Owner Panel
              {pendingCount > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-white">
                  {pendingCount}
                </span>
              )}
            </button>
          )}
          </div>
        </div>

        {/* Scrollable Full-Width Body */}
        <div className="flex-1 overflow-y-auto text-xs">
          <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-8">
          {section === 'profile' ? (
            <>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Full Name / Display Name
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setSavedNote(null);
                  }}
                  aria-label="Edit display name"
                  className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] px-3 py-2.5 text-sm text-primary focus:border-sky-500/60 focus:outline-none"
                />
              </label>

              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Role / Use Case
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {USE_CASE_OPTIONS.map((option) => {
                    const active = useCase === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setUseCase(option);
                          setSavedNote(null);
                        }}
                        className={cn(
                          'rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition',
                          active
                            ? 'border-sky-500/55 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Preferred AI Focus
                </span>
                <div className="flex flex-wrap gap-2">
                  {AI_FOCUS_OPTIONS.map((area) => {
                    const active = focusAreas.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleFocus(area)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                          active
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Plan Summary */}
              <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5">
                <div>
                  <p className="font-bold text-primary">Active Plan: {planLabel}</p>
                  <p className="text-[11px] text-muted">
                    {proEnabled
                      ? 'All Pro features unlocked on this account.'
                      : !indiaActive
                      ? 'All standard features are active on this account.'
                      : 'Free tier active — upgrade anytime for ₹49/mo.'}
                  </p>
                </div>
                {effectivePlan === 'free' && indiaActive && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUpgrade('pro');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7C5CFC] to-sky-500 px-3 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Upgrade Now
                  </button>
                )}
                {effectivePlan === 'pro' && indiaActive && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUpgrade('ultra');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7C5CFC] to-[#00E5A0] px-3 py-1.5 text-[11px] font-bold text-slate-950 transition hover:brightness-110"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Upgrade to Ultra (₹99)
                  </button>
                )}
              </div>

              {onToggleAlerts && (
                <div className="surface-elevated flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-primary">AI Update Alerts</p>
                    <p className="text-[11px] text-muted">
                      Get instant in-app &amp; browser alerts when new AI models or updates launch.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={alertsEnabled}
                    onClick={onToggleAlerts}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      alertsEnabled ? 'bg-[#00E5A0]' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        alertsEnabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {onUpdateGpsLocation && (
                <div className="surface-elevated flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-primary">Device Location (GPS)</p>
                    <p className="text-[11px] text-muted">
                      Replace approximate IP city with your exact city/district in security logs.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={gpsBusy}
                    onClick={onUpdateGpsLocation}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#00E5A0]/45 bg-[#00E5A0]/15 px-3 py-1.5 text-[11px] font-bold text-[#00E5A0] transition hover:bg-[#00E5A0]/25 disabled:opacity-60"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {gpsBusy ? 'Detecting…' : 'Update Exact Location (GPS)'}
                  </button>
                </div>
              )}

              {savedNote && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{savedNote}</span>
                </div>
              )}
            </>
          ) : section === 'voice' ? (
            <VoiceSettingsPanel
              hasUltra={ultraEnabled}
              hasPro={proEnabled}
              isOwner={owner}
              userEmail={user?.email ?? null}
              prefs={voicePrefs}
              screenSharing={screenSharing}
              screenStatus={screenStatus}
              onChangePrefs={onChangeVoicePrefs}
              onStartScreenShare={onStartScreenShare}
              onStopScreenShare={onStopScreenShare}
              onOpenUltraPricing={() => {
                onClose();
                onOpenUpgrade('ultra');
              }}
              onOpenApiSettings={() => {
                onClose();
                onOpenApiSettings();
              }}
            />
          ) : (
            <div className="space-y-4">
              {/* Plan Test View Mode */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Test View Mode (UI Preview)
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {(['free', 'pro', 'ultra', 'owner'] as UserPlan[]).map((mode) => {
                    const active = effectivePlan === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onChangeOwnerPreviewPlan(mode)}
                        className={cn(
                          'rounded-xl border px-2 py-2 text-center text-xs font-bold capitalize transition',
                          active
                            ? mode === 'owner'
                              ? 'border-amber-500/55 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : mode === 'ultra'
                              ? 'border-[#7C5CFC]/60 bg-[#7C5CFC]/20 text-[#7C5CFC] dark:text-[#C4B5FD]'
                              : mode === 'pro'
                              ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-sky-500/55 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                        )}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Manual Region Toggle (India | Global) */}
              <div className="space-y-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <Globe className="h-3.5 w-3.5 text-sky-500" />
                  Region Debug Toggle (Active: {indiaActive ? 'India' : 'Global'})
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'india', label: 'India (₹49 Pro)' },
                      { id: 'global', label: 'Global (Free)' },
                      { id: 'auto', label: 'Auto Detect' },
                    ] as Array<{ id: RegionOverride; label: string }>
                  ).map((opt) => {
                    const active = regionOverride === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeRegionOverride(opt.id)}
                        className={cn(
                          'rounded-xl border px-2.5 py-2 text-center text-[11px] font-bold transition',
                          active
                            ? opt.id === 'global'
                              ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-sky-500/55 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:text-primary'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                    hasProAccess(user)
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 font-mono text-sm font-bold',
                      proEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                    )}
                  >
                    {String(proEnabled)}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                    Admin / Import
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 font-mono text-sm font-bold',
                      adminEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'
                    )}
                  >
                    {adminEnabled ? 'Unlocked' : 'Hidden'}
                  </p>
                </div>
              </div>

              {/* Clean Session Expired Banner (when refresh token is missing/invalid) */}
              {(deviceError?.includes('Session expired') ||
                paymentError?.includes('Session expired') ||
                grantError?.includes('Session expired')) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-3.5 py-2.5 text-[11px] text-amber-200">
                  <span>Session expired — please sign in again.</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-400"
                  >
                    <LogOut className="h-3 w-3" />
                    Sign Out
                  </button>
                </div>
              )}

              {/* Owner-Only: Users & Devices Card */}
              <div className="space-y-2.5 border-t border-subtle pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                    <Users className="h-3.5 w-3.5 text-[#00E5A0]" />
                    Users &amp; Devices
                  </h3>
                  <div className="flex items-center gap-2">
                    {deviceSource === 'supabase' && (
                      <span className="rounded-full border border-[#00E5A0]/40 bg-[#00E5A0]/12 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#00E5A0]">
                        Supabase Live
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={loadingDevices}
                      onClick={() => setRefreshTick((n) => n + 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-[color:var(--bg-elevated)] px-2 py-1 text-[10px] font-semibold text-secondary transition hover:text-primary disabled:opacity-50"
                    >
                      <RefreshCw className={cn('h-3 w-3', loadingDevices && 'animate-spin')} />
                      Refresh
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="surface-elevated rounded-xl p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Unique Users
                    </p>
                    <p className="mt-0.5 font-hero text-xl font-extrabold text-[#00E5A0]">
                      {uniqueUsersCount}
                    </p>
                  </div>
                  <div className="surface-elevated rounded-xl p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Total Devices / Sessions
                    </p>
                    <p className="mt-0.5 font-hero text-xl font-extrabold text-[#A78BFA]">
                      {deviceRows.length}
                    </p>
                  </div>
                </div>

                {loadingDevices ? (
                  <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/40 p-3 text-center text-[11px] text-muted">
                    Loading sign-in logs...
                  </div>
                ) : deviceError ? (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center text-[11px] text-rose-500 dark:text-rose-300">
                    {deviceError}
                  </div>
                ) : deviceRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-subtle bg-[color:var(--bg-elevated)]/40 p-3 text-center text-[11px] text-muted">
                    No device sign-ins recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/40">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-subtle bg-[color:var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-muted">
                        <tr>
                          <th className="px-3 py-2 font-semibold">User</th>
                          <th className="px-2 py-2 font-semibold">Device</th>
                          <th className="px-2 py-2 font-semibold">OS / Browser</th>
                          <th className="px-2 py-2 font-semibold">Location</th>
                          <th className="px-3 py-2 text-right font-semibold">Last Seen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[color:var(--border-subtle)]">
                        {deviceRows.map((row) => {
                          const DevIcon =
                            row.deviceType === 'Mobile'
                              ? Smartphone
                              : row.deviceType === 'Tablet'
                              ? Tablet
                              : Monitor;
                          return (
                            <tr key={row.id}>
                              <td className="px-3 py-2">
                                <p className="max-w-[240px] truncate font-semibold text-primary">
                                  {row.fullName}
                                </p>
                                <p className="max-w-[240px] truncate font-mono text-[10.5px] text-muted">
                                  {row.email}
                                </p>
                              </td>
                              <td className="px-2 py-2 text-secondary">
                                <span className="inline-flex items-center gap-1">
                                  <DevIcon className="h-3 w-3 shrink-0 text-sky-400" />
                                  {row.deviceType}
                                </span>
                                {row.deviceModel && (
                                  <p className="max-w-[120px] truncate font-mono text-[9.5px] text-muted">
                                    {row.deviceModel}
                                  </p>
                                )}
                              </td>
                              <td className="px-2 py-2 text-secondary">
                                {row.os} · {row.browser}
                              </td>
                              <td className="px-2 py-2 text-secondary">
                                {row.location ? (
                                  <div className="flex max-w-[280px] items-center gap-1.5">
                                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#00E5A0]" />
                                    <span className="truncate" title={row.location}>
                                      {row.location}
                                    </span>
                                    {row.locationSource && (
                                      <span
                                        className={cn(
                                          'shrink-0 rounded px-1 py-0.2 font-mono text-[8.5px] font-bold uppercase',
                                          row.locationSource === 'gps'
                                            ? 'bg-emerald-500/20 text-emerald-400'
                                            : 'bg-sky-500/15 text-sky-400'
                                        )}
                                      >
                                        {row.locationSource}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-[10px] text-muted">
                                {new Date(row.lastSeenAt).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Owner Approval Queue: Payment Requests */}
              <div className="space-y-2.5 border-t border-subtle pt-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    Payment Requests ({pendingCount} pending)
                  </h3>
                  {paymentSource === 'supabase' ? (
                    <span className="rounded-full border border-[#00E5A0]/40 bg-[#00E5A0]/12 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#00E5A0]">
                      Supabase Live
                    </span>
                  ) : (
                    <span className="text-[10.5px] text-muted">24-hour UPI approval queue</span>
                  )}
                </div>

                {paymentError && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center text-[11px] text-rose-500 dark:text-rose-300">
                    {paymentError}
                  </div>
                )}

                {loadingPayments ? (
                  <div className="rounded-xl border border-subtle bg-[color:var(--bg-elevated)]/40 p-4 text-center text-[11px] text-muted">
                    Loading payment requests...
                  </div>
                ) : displayedPayments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-subtle bg-[color:var(--bg-elevated)]/40 p-4 text-center text-[11px] text-muted">
                    No UPI payment requests submitted yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {displayedPayments.map((req) => (
                      <div
                        key={req.id}
                        className="surface-elevated space-y-2 rounded-xl p-3 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-primary">
                              {req.fullName}{' '}
                              <span className="font-mono font-normal text-muted">
                                ({req.email})
                              </span>
                            </p>
                            <p className="font-mono text-[10.5px] text-secondary">
                              UTR: <strong className="text-primary">{req.utrId}</strong> ·{' '}
                              <span className="uppercase font-bold text-[#7C5CFC] dark:text-[#C4B5FD]">
                                {req.plan ?? 'pro'}
                              </span>{' '}
                              · ₹{req.amountInr} ·{' '}
                              {new Date(req.submittedAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider',
                              req.status === 'approved'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : req.status === 'rejected'
                                ? 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            )}
                          >
                            {req.status}
                          </span>
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={busyPaymentId === req.id}
                              onClick={() => void handleReviewPayment(req, 'approved')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve (
                              {req.billingCycle === 'yearly' ? '+365 Days' : '+30 Days'}{' '}
                              {(req.plan ?? 'pro').toUpperCase()})
                            </button>
                            <button
                              type="button"
                              disabled={busyPaymentId === req.id}
                              onClick={() => void handleReviewPayment(req, 'rejected')}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Owner Panel — Subscribers Overview (Pro vs Ultra Pro, Supabase pro_grants) */}
              <div className="space-y-3 border-t border-subtle pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                    Subscribers Overview (Pro vs Ultra Pro)
                  </p>
                  <button
                    type="button"
                    onClick={() => setRefreshTick((n) => n + 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-subtle px-2 py-0.5 text-[10px] font-semibold text-secondary transition hover:text-primary"
                  >
                    <RefreshCw className={cn('h-3 w-3', loadingGrants && 'animate-spin')} />
                    Refresh
                  </button>
                </div>

                {/* Live Summary Counts: Total Pro vs Total Ultra Pro */}
                {(() => {
                  const totalProActive = grantRows.filter(
                    (g) => g.plan === 'pro' && (g.email.toLowerCase() === PROTECTED_OWNER_EMAIL || isGrantActive(g.expiresAt, nowMs))
                  ).length;
                  const totalUltraActive = grantRows.filter(
                    (g) => g.plan === 'ultra_pro' && (g.email.toLowerCase() === PROTECTED_OWNER_EMAIL || isGrantActive(g.expiresAt, nowMs))
                  ).length;
                  return (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="surface-elevated rounded-xl border border-sky-500/30 p-3">
                        <p className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-sky-400">
                          Total Pro Users
                        </p>
                        <p className="mt-1 font-display text-2xl font-extrabold text-primary">
                          {totalProActive}
                        </p>
                      </div>
                      <div className="surface-elevated rounded-xl border border-[#7C5CFC]/35 p-3">
                        <p className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                          Total Ultra Pro Users
                        </p>
                        <p className="mt-1 font-display text-2xl font-extrabold text-primary">
                          {totalUltraActive}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="surface-elevated space-y-2 rounded-xl p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="email"
                      value={grantEmailInput}
                      onChange={(e) => setGrantEmailInput(e.target.value)}
                      placeholder="user@gmail.com"
                      className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs text-primary outline-none focus:border-[#00E5A0]"
                    />
                    <select
                      value={grantPlan}
                      onChange={(e) => setGrantPlan(e.target.value as GrantPlanType)}
                      aria-label="Subscription tier"
                      className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1.5 text-xs text-primary outline-none focus:border-[#00E5A0]"
                    >
                      <option value="pro">Pro</option>
                      <option value="ultra_pro">Ultra Pro</option>
                    </select>
                    <select
                      value={grantDuration}
                      onChange={(e) => setGrantDuration(e.target.value as ProGrantDurationId)}
                      aria-label="Subscription duration"
                      className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-2.5 py-1.5 text-xs text-primary outline-none focus:border-[#00E5A0]"
                    >
                      {PRO_GRANT_DURATIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={grantNoteInput}
                      onChange={(e) => setGrantNoteInput(e.target.value)}
                      placeholder="Note (optional)"
                      className="rounded-lg border border-subtle bg-[color:var(--bg-surface)] px-3 py-1.5 text-xs text-primary outline-none focus:border-[#00E5A0]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={grantBusy || !grantEmailInput.trim()}
                    onClick={async () => {
                      setGrantError(null);
                      setGrantBusy(true);
                      const res = await grantProByEmail(
                        grantEmailInput,
                        grantNoteInput,
                        grantDuration,
                        grantPlan
                      );
                      setGrantBusy(false);
                      if (res.error) {
                        setGrantError(res.error);
                        return;
                      }
                      setGrantEmailInput('');
                      setGrantNoteInput('');
                      setRefreshTick((n) => n + 1);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#00E5A0] px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {grantBusy ? 'Granting…' : `Grant ${grantPlan === 'ultra_pro' ? 'Ultra Pro' : 'Pro'}`}
                  </button>
                </div>

                {/* Filter Tabs: All / Pro / Ultra Pro */}
                <div className="flex items-center gap-1.5">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'pro', label: 'Pro' },
                    { id: 'ultra_pro', label: 'Ultra Pro' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubscriberFilter(tab.id)}
                      className={cn(
                        'rounded-lg border px-3 py-1 text-[10.5px] font-bold transition',
                        subscriberFilter === tab.id
                          ? 'border-[#7C5CFC]/60 bg-[#7C5CFC]/20 text-primary'
                          : 'border-subtle bg-[color:var(--bg-elevated)] text-muted hover:text-primary'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {grantError && (
                  <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-400">
                    {grantError}
                  </p>
                )}

                {loadingGrants ? (
                  <p className="text-[11px] text-muted">Loading subscribers…</p>
                ) : (() => {
                  const filtered = grantRows.filter((row) =>
                    subscriberFilter === 'all' ? true : row.plan === subscriberFilter
                  );
                  if (filtered.length === 0) {
                    return (
                      <div className="surface-elevated rounded-xl p-3 text-center text-[11px] text-muted">
                        No {subscriberFilter === 'all' ? '' : subscriberFilter === 'ultra_pro' ? 'Ultra Pro ' : 'Pro '}subscribers found.
                      </div>
                    );
                  }
                  return (
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {filtered.map((row) => {
                        const isProtectedOwner =
                          row.email.toLowerCase() === PROTECTED_OWNER_EMAIL;
                        const active = isProtectedOwner || isGrantActive(row.expiresAt, nowMs);
                        const countdown = !isProtectedOwner
                          ? formatGrantCountdown(row.expiresAt, nowMs)
                          : null;
                        const expiresFormatted = row.expiresAt
                          ? new Date(row.expiresAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })
                          : 'Lifetime';
                        return (
                          <div
                            key={row.id}
                            className="surface-elevated flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate font-mono font-semibold text-primary">
                                  {row.email}
                                </p>
                                <span
                                  className={cn(
                                    'rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                    row.plan === 'ultra_pro'
                                      ? 'border-[#7C5CFC]/45 bg-[#7C5CFC]/20 text-[#C4B5FD]'
                                      : 'border-sky-500/40 bg-sky-500/15 text-sky-400'
                                  )}
                                >
                                  {row.plan === 'ultra_pro' ? 'Ultra Pro' : 'Pro'}
                                </span>
                                <span
                                  className={cn(
                                    'rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                    active
                                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                                      : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                                  )}
                                >
                                  {active ? 'Active' : 'Expired'}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate font-mono text-[10px] text-muted">
                                Expires: {expiresFormatted}
                                {countdown && active ? ` · ${countdown}` : ''}
                                {row.note ? ` · ${row.note}` : ''}
                              </p>
                            </div>
                            {isProtectedOwner ? (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold uppercase text-amber-300">
                                Protected Owner
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={revokingGrantId === row.id}
                                onClick={async () => {
                                  setGrantError(null);
                                  setRevokingGrantId(row.id);
                                  const res = await revokeProGrant(row);
                                  setRevokingGrantId(null);
                                  if (!res.ok) {
                                    setGrantError(res.error);
                                    return;
                                  }
                                  setGrantRows((prev) => prev.filter((g) => g.id !== row.id));
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 py-1 text-[10.5px] font-semibold text-rose-400 transition hover:bg-rose-500/10 disabled:opacity-50"
                              >
                                <XCircle className="h-3 w-3" />
                                Remove / Revoke
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {adminEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/12 px-4 py-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
                >
                  <Upload className="h-4 w-4" />
                  Open Admin / Import Panel
                </button>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-subtle bg-[color:var(--bg-elevated)]/50 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-subtle bg-[color:var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-secondary hover:text-primary"
            >
              Close
            </button>
            {section === 'profile' && (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Save Profile
              </button>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
