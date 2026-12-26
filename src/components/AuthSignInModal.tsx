import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  signInWithEmailPassword,
  signInWithGoogleProfile,
  signUpWithEmailPassword,
  USE_CASE_OPTIONS,
  validateEmailAddress,
  validatePasswordStrength,
  type SignInResult,
  type UserUseCase,
} from '../lib/authService';
import { cn } from '../lib/format';
import {
  isSupabaseConfigured,
  startSupabaseGoogleOAuth,
  supabaseSignInWithPassword,
  supabaseSignUpWithPassword,
} from '../lib/supabase';
import { saveSupabaseAccessToken } from '../lib/deviceTracker';
import { TURNSTILE_SITE_KEY, TurnstileWidget } from './TurnstileWidget';

interface AuthSignInModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: (result: SignInResult) => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

type AuthMode = 'signin' | 'signup';
type SignUpStep = 'email' | 'password' | 'profile';
type ViewPanel = 'form' | 'google-bridge';

function GoogleColorLogo({ className = 'h-[18px] w-[18px] shrink-0' }: { className?: string }) {
  return (
    <svg width="18" height="18" className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function AuthSignInModal({
  open,
  onClose,
  onSignedIn,
  onOpenPrivacy,
  onOpenTerms,
}: AuthSignInModalProps) {
  const [panel, setPanel] = useState<ViewPanel>('form');
  const [mode, setMode] = useState<AuthMode>('signin');
  const [signUpStep, setSignUpStep] = useState<SignUpStep>('email');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [useCase, setUseCase] = useState<UserUseCase | ''>('');

  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  const supabaseLive = isSupabaseConfigured();
  const requireTurnstile = Boolean(TURNSTILE_SITE_KEY && supabaseLive);

  const resetCaptcha = () => {
    setCaptchaToken('');
    setTurnstileResetSignal((n) => n + 1);
  };

  useEffect(() => {
    if (!open) return;
    setPanel('form');
    setMode('signin');
    setSignUpStep('email');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setSubmitting(false);
    setCaptchaToken('');
    setTurnstileResetSignal((n) => n + 1);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pwStrength = validatePasswordStrength(password);

  const handleGoogleClick = () => {
    setError(null);
    if (supabaseLive) {
      const res = startSupabaseGoogleOAuth();
      if (res.started) return;
      if (res.reason) setError(res.reason);
    }
    setPanel('google-bridge');
  };

  const handleGoogleBridgeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateEmailAddress(googleEmail);
    if (!check.ok) {
      setError(check.error!);
      return;
    }
    setError(null);
    const result = signInWithGoogleProfile(googleEmail.trim(), googleName.trim() || undefined);
    setGoogleEmail('');
    setGoogleName('');
    onSignedIn(result);
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (requireTurnstile && !captchaToken) {
      setError('Please complete the security check below before signing in.');
      return;
    }
    setSubmitting(true);
    try {
      if (supabaseLive) {
        const sbRes = await supabaseSignInWithPassword({
          email,
          password,
          captchaToken: captchaToken || undefined,
        });
        if (sbRes.ok && sbRes.email) {
          if (sbRes.accessToken) saveSupabaseAccessToken(sbRes.accessToken);
          const localRes = signInWithGoogleProfile(
            sbRes.email,
            sbRes.fullName,
            null,
            sbRes.userId
          );
          setPassword('');
          resetCaptcha();
          onSignedIn(localRes);
          return;
        }
        // Try local account fallback only when Turnstile isn't strictly blocking bad creds
        const res = await signInWithEmailPassword(email, password);
        if (!res.ok) {
          setError(sbRes.error ?? res.error);
          resetCaptcha();
          return;
        }
        setPassword('');
        resetCaptcha();
        onSignedIn(res.result);
        return;
      }

      const res = await signInWithEmailPassword(email, password);
      if (!res.ok) {
        setError(res.error);
        resetCaptcha();
        if (res.needsPasswordSetup) {
          setMode('signup');
          setSignUpStep('password');
        }
        return;
      }
      setPassword('');
      resetCaptcha();
      onSignedIn(res.result);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpEmailNext = (e: FormEvent) => {
    e.preventDefault();
    const check = validateEmailAddress(email);
    if (!check.ok) {
      setError(check.error!);
      return;
    }
    setError(null);
    setSignUpStep('password');
  };

  const handleSignUpPasswordNext = (e: FormEvent) => {
    e.preventDefault();
    const check = validatePasswordStrength(password);
    if (!check.ok) {
      setError(check.error!);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setSignUpStep('profile');
  };

  const handleSignUpProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      setError('Please enter your first name.');
      return;
    }
    if (!username.trim() || username.trim().length < 2) {
      setError('Please pick a username (at least 2 characters).');
      return;
    }
    if (requireTurnstile && !captchaToken) {
      setError('Please complete the security check below before creating your account.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (supabaseLive) {
        const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
        const sbRes = await supabaseSignUpWithPassword({
          email,
          password,
          fullName,
          username: username.trim().replace(/^@+/, '').toLowerCase(),
          captchaToken: captchaToken || undefined,
        });
        if (!sbRes.ok) {
          setError(sbRes.error ?? 'Could not create account.');
          resetCaptcha();
          return;
        }
        if (sbRes.accessToken) saveSupabaseAccessToken(sbRes.accessToken);
        const localRes = signInWithGoogleProfile(
          sbRes.email || email,
          fullName,
          null,
          sbRes.userId
        );
        setPassword('');
        setConfirmPassword('');
        resetCaptcha();
        if (sbRes.needsEmailConfirmation) {
          setError('Account created! Please check your email inbox to confirm your address before signing in.');
          setMode('signin');
          return;
        }
        onSignedIn(localRes);
        return;
      }

      const res = await signUpWithEmailPassword({
        email,
        password,
        firstName,
        lastName,
        username,
        useCase,
      });
      if (!res.ok) {
        setError(res.error);
        resetCaptcha();
        return;
      }
      setPassword('');
      setConfirmPassword('');
      resetCaptcha();
      onSignedIn(res.result);
    } finally {
      setSubmitting(false);
    }
  };

  const stepIndex = signUpStep === 'email' ? 1 : signUpStep === 'password' ? 2 : 3;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in or Create Account"
    >
      <div
        className="fixed inset-0 bg-slate-950/85 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-cinematic-enter relative z-10 grid max-h-[94vh] w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-white/14 bg-[#090b13] text-white shadow-[0_24px_80px_-20px_rgba(124,58,237,0.5)] md:grid-cols-[1.08fr_0.92fr]">
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Sign In"
          className="absolute right-4 top-4 z-20 rounded-full border border-white/15 bg-black/50 p-2 text-slate-300 backdrop-blur-md transition hover:border-white/35 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Column — Auth Form */}
        <div className="flex flex-col justify-between overflow-y-auto p-6 sm:p-9">
          <div className="space-y-5">
            {/* Brand */}
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-500 to-lime-400 text-slate-950 shadow-lg shadow-violet-500/30">
                <Activity className="h-5 w-5" strokeWidth={2.6} />
              </div>
              <span className="font-hero text-lg font-extrabold uppercase tracking-wider text-white">
                AI Pulse
              </span>
            </div>

            {/* Title & Mode Toggle */}
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[1.75rem]">
                {panel === 'google-bridge'
                  ? 'Choose Google Account'
                  : mode === 'signin'
                  ? 'Welcome Back'
                  : 'Create Your Account'}
              </h2>
              <p className="text-xs leading-relaxed text-slate-400">
                {panel === 'google-bridge'
                  ? supabaseLive
                    ? 'Redirecting to Google OAuth.'
                    : 'Local OAuth bridge — ready to connect directly to Supabase Google OAuth once .env keys are added.'
                  : mode === 'signin'
                  ? 'Sign in to access Rankings, Prompt Studio, Safety Radar & more.'
                  : `Step ${stepIndex} of 3 — Set up your AI Pulse account.`}
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {panel === 'google-bridge' ? (
              <form onSubmit={handleGoogleBridgeSubmit} className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setPanel('form');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </button>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Google Email</span>
                  <input
                    type="email"
                    required
                    value={googleEmail}
                    onChange={(e) => setGoogleEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-300">Full Name</span>
                  <input
                    type="text"
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </label>

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2.5 rounded-full bg-white px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-slate-100"
                >
                  <GoogleColorLogo className="h-[18px] w-[18px] shrink-0" />
                  Continue with Google
                </button>
              </form>
            ) : (
              <>
                {/* Mode Tabs */}
                <div className="grid grid-cols-2 rounded-full border border-white/10 bg-white/[0.04] p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                    }}
                    className={cn(
                      'rounded-full py-2 transition',
                      mode === 'signin'
                        ? 'bg-white/12 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    )}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setSignUpStep('email');
                      setError(null);
                    }}
                    className={cn(
                      'rounded-full py-2 transition',
                      mode === 'signup'
                        ? 'bg-white/12 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    )}
                  >
                    Create Account
                  </button>
                </div>

                {/* Official 4-Color Google Button */}
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  className="flex w-full items-center justify-center gap-3 rounded-full bg-white px-4 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-slate-100 active:scale-[0.99]"
                >
                  <GoogleColorLogo className="h-[18px] w-[18px] shrink-0" />
                  <span>Continue with Google</span>
                </button>

                <div className="flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.18em] text-slate-500">
                  <span className="h-px flex-1 bg-white/10" />
                  <span>or continue with email</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>

                {mode === 'signin' ? (
                  <form onSubmit={handleSignInSubmit} className="space-y-3">
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email address"
                        aria-label="Email address"
                        autoComplete="email"
                        className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                      />
                    </div>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        aria-label="Password"
                        autoComplete="current-password"
                        className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    <TurnstileWidget
                      theme="dark"
                      resetSignal={turnstileResetSignal}
                      onVerify={(token) => {
                        setCaptchaToken(token);
                        setError(null);
                      }}
                      onExpire={() => setCaptchaToken('')}
                      onError={() => {
                        setCaptchaToken('');
                        setError('Security check failed to load — please refresh and retry.');
                      }}
                    />

                    <button
                      type="submit"
                      disabled={submitting}
                      className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
                    >
                      <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    {/* Step indicator bar */}
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3].map((s) => (
                        <div
                          key={s}
                          className={cn(
                            'h-1 flex-1 rounded-full transition-colors',
                            s <= stepIndex
                              ? 'bg-gradient-to-r from-violet-500 to-lime-400'
                              : 'bg-white/10'
                          )}
                        />
                      ))}
                    </div>

                    {signUpStep === 'email' && (
                      <form onSubmit={handleSignUpEmailNext} className="space-y-3">
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Enter your email address"
                            aria-label="Sign up email"
                            className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                          />
                        </div>
                        <button
                          type="submit"
                          className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white"
                        >
                          Continue
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>
                    )}

                    {signUpStep === 'password' && (
                      <form onSubmit={handleSignUpPasswordNext} className="space-y-3">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setSignUpStep('email');
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:underline"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          {email}
                        </button>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Create password (min 8 chars)"
                            aria-label="Create password"
                            className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>

                        {password.length > 0 && (
                          <div className="flex items-center justify-between text-[10.5px]">
                            <div className="flex gap-1">
                              {[1, 2, 3, 4].map((lvl) => (
                                <span
                                  key={lvl}
                                  className={cn(
                                    'h-1 w-8 rounded-full',
                                    pwStrength.score >= lvl
                                      ? pwStrength.score >= 3
                                        ? 'bg-emerald-400'
                                        : pwStrength.score === 2
                                        ? 'bg-amber-400'
                                        : 'bg-rose-400'
                                      : 'bg-white/12'
                                  )}
                                />
                              ))}
                            </div>
                            <span className="font-mono text-slate-400">{pwStrength.label}</span>
                          </div>
                        )}

                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm password"
                            aria-label="Confirm password"
                            className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white"
                        >
                          Continue to Profile
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>
                    )}

                    {signUpStep === 'profile' && (
                      <form onSubmit={handleSignUpProfileSubmit} className="space-y-3">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setSignUpStep('password');
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300 hover:underline"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          Back to password
                        </button>
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            placeholder="First Name"
                            aria-label="First name"
                            className="rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            placeholder="Last Name"
                            aria-label="Last name"
                            className="rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
                          />
                        </div>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                            placeholder="Username (e.g., karan_ai)"
                            aria-label="Username"
                            className="w-full rounded-xl border border-white/15 bg-white/[0.05] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/70 focus:outline-none"
                          />
                        </div>
                        <select
                          value={useCase}
                          onChange={(e) => setUseCase(e.target.value as UserUseCase | '')}
                          aria-label="Role or goal"
                          className="w-full rounded-xl border border-white/15 bg-[#121625] px-3.5 py-2.5 text-sm text-white focus:border-violet-400/70 focus:outline-none"
                        >
                          <option value="">Role / Goal (Optional)</option>
                          {USE_CASE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <TurnstileWidget
                          theme="dark"
                          resetSignal={turnstileResetSignal}
                          onVerify={(token) => {
                            setCaptchaToken(token);
                            setError(null);
                          }}
                          onExpire={() => setCaptchaToken('')}
                          onError={() => {
                            setCaptchaToken('');
                            setError('Security check failed to load — please refresh and retry.');
                          }}
                        />

                        <button
                          type="submit"
                          disabled={submitting}
                          className="neon-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {submitting ? 'Creating Account...' : 'Complete Sign Up'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Legal Links */}
          <div className="mt-6 flex items-center justify-center gap-4 border-t border-white/10 pt-4 text-[11px] text-slate-400">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrivacy();
              }}
              className="transition hover:text-white hover:underline"
            >
              Privacy Policy
            </button>
            <span className="h-1 w-1 rounded-full bg-slate-600" />
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTerms();
              }}
              className="transition hover:text-white hover:underline"
            >
              Terms of Service
            </button>
          </div>
        </div>

        {/* Right Column — Full-Bleed Abstract AI Studio Artwork */}
        <div className="relative hidden overflow-hidden border-l border-white/10 bg-[#060711] md:flex md:flex-col md:justify-end">
          <div
            className="animate-orb-slow absolute -left-16 top-6 h-72 w-72 rounded-full bg-violet-600/45 blur-[95px]"
            aria-hidden="true"
          />
          <div
            className="animate-orb-slow absolute -right-10 bottom-10 h-64 w-64 rounded-full bg-lime-400/25 blur-[95px]"
            style={{ animationDelay: '-4s' }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(99,102,241,0.25),transparent_60%)]"
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 400 480"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="pulseAuthGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.9" />
                <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#a3e635" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <circle cx="210" cy="180" r="122" fill="none" stroke="url(#pulseAuthGrad)" strokeWidth="1.2" />
            <circle
              cx="210"
              cy="180"
              r="84"
              fill="none"
              stroke="url(#pulseAuthGrad)"
              strokeWidth="0.9"
              strokeDasharray="6 8"
            />
            <circle cx="210" cy="180" r="48" fill="none" stroke="url(#pulseAuthGrad)" strokeWidth="1.5" />
            <path d="M50 290 Q 190 115 365 245" fill="none" stroke="url(#pulseAuthGrad)" strokeWidth="1.4" />
            <path
              d="M25 340 Q 200 180 395 305"
              fill="none"
              stroke="url(#pulseAuthGrad)"
              strokeWidth="1"
              opacity="0.7"
            />
          </svg>

          <div className="relative z-10 m-7 space-y-3 rounded-2xl border border-white/15 bg-black/50 p-5 backdrop-blur-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-lime-300/35 bg-lime-400/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-lime-200">
              <Sparkles className="h-3 w-3" />
              AI Pulse Studio
            </div>
            <h3 className="font-hero text-xl font-extrabold leading-snug text-white">
              Your command center for the frontier AI era.
            </h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Live model rankings, release radars, master prompt crafting, and real-world threat
              scanning — built dark, fast, and private.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
