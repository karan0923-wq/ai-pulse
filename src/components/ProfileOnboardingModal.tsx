import { useEffect, useState, type FormEvent } from 'react';
import { Check, Sparkles, User } from 'lucide-react';
import {
  AI_FOCUS_OPTIONS,
  getEffectivePlan,
  getPlanDisplayLabel,
  USE_CASE_OPTIONS,
  type AiFocusArea,
  type UserProfile,
  type UserUseCase,
} from '../lib/authService';
import { cn } from '../lib/format';

interface ProfileOnboardingModalProps {
  open: boolean;
  user: UserProfile | null;
  onComplete: (patch: {
    fullName: string;
    useCase: UserUseCase | '';
    focusAreas: AiFocusArea[];
    onboardingCompleted: boolean;
  }) => void;
  onSkip: () => void;
}

export function ProfileOnboardingModal({
  open,
  user,
  onComplete,
  onSkip,
}: ProfileOnboardingModalProps) {
  const [fullName, setFullName] = useState('');
  const [useCase, setUseCase] = useState<UserUseCase | ''>('');
  const [focusAreas, setFocusAreas] = useState<AiFocusArea[]>([]);

  useEffect(() => {
    if (open && user) {
      setFullName(user.fullName || '');
      setUseCase(user.useCase || '');
      setFocusAreas(user.focusAreas || []);
    }
  }, [open, user]);

  if (!open || !user) return null;

  const toggleFocus = (area: AiFocusArea) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onComplete({
      fullName: fullName.trim() || user.fullName || user.email.split('@')[0],
      useCase,
      focusAreas,
      onboardingCompleted: true,
    });
  };

  const effectivePlan = getEffectivePlan(user);
  const planLabel = getPlanDisplayLabel(effectivePlan);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Complete Your Profile"
    >
      <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm" aria-hidden="true" />
      <form
        onSubmit={handleSubmit}
        className="animate-fade-up relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-subtle bg-[color:var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="border-b border-subtle px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/20 to-emerald-500/20 text-sky-500 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-primary">
                  Complete Your Profile
                </h2>
                <p className="text-xs text-muted">
                  Personalize AI Pulse for how you work. You can edit this anytime.
                </p>
              </div>
            </div>
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                effectivePlan === 'owner'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : effectivePlan === 'pro'
                  ? 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                  : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary'
              )}
            >
              {planLabel}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {/* Full Name */}
          <label className="block space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Full Name / Display Name
            </span>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="How should we greet you?"
                aria-label="Full Name / Display Name"
                className="w-full rounded-xl border border-subtle bg-[color:var(--bg-elevated)] py-2.5 pl-9 pr-3 text-sm text-primary placeholder:text-muted focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </label>

          {/* Role / Use Case */}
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
                    onClick={() => setUseCase(option)}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-center text-xs font-medium transition',
                      active
                        ? 'border-sky-500/55 bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/25 dark:text-sky-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                    )}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred AI Focus */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Preferred AI Focus (select one or more)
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
                      'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition',
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-subtle bg-[color:var(--bg-elevated)] text-secondary hover:border-strong hover:text-primary'
                    )}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                    {area}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-subtle bg-[color:var(--bg-elevated)]/50 px-6 py-4">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-medium text-muted hover:text-primary"
          >
            Skip for now
          </button>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:brightness-110"
          >
            Save &amp; Enter Dashboard
          </button>
        </div>
      </form>
    </div>
  );
}
