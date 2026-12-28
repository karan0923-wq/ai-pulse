/**
 * AI Pulse Authentication, Profile & Entitlement Service
 *
 * Currently persists profiles cleanly in browser `localStorage` so the entire app
 * stays 100% client-side until Supabase Auth is connected.
 * Every field maps 1:1 to a future Supabase `public.profiles` table.
 *
 * IMPORTANT SECURITY NOTE:
 * Client-side `OWNER_EMAILS`, `role`, and `plan` checks are for UI gating and
 * local testing only. Real production Owner/Admin enforcement and Pro entitlements
 * MUST also be verified server-side (e.g., via Supabase Row Level Security policies,
 * signed JWT claims, and verified payment webhooks) before public launch.
 */

export type UserPlan = 'free' | 'pro' | 'ultra' | 'owner';
export type UserRole = 'user' | 'owner';
export type AuthProvider = 'google' | 'password' | 'magic-link';

export type UserUseCase =
  | 'Developer'
  | 'Content Creator'
  | 'Student'
  | 'Founder / Business'
  | 'AI Enthusiast'
  | 'Other';

export type AiFocusArea =
  | 'Coding'
  | 'Image/Video'
  | 'Writing'
  | 'Research'
  | 'Safety & News';

export const USE_CASE_OPTIONS: UserUseCase[] = [
  'Developer',
  'Content Creator',
  'Student',
  'Founder / Business',
  'AI Enthusiast',
  'Other',
];

export const AI_FOCUS_OPTIONS: AiFocusArea[] = [
  'Coding',
  'Image/Video',
  'Writing',
  'Research',
  'Safety & News',
];

/**
 * Replace placeholder with your own owner email address(es).
 * Matching accounts automatically receive `role: 'owner'` and `plan: 'owner'`.
 *
 * SECURITY: Always enforce owner/admin permissions server-side (e.g., Supabase RLS)
 * in production — never rely solely on a client-side email list.
 */
export const OWNER_EMAILS: string[] = [
  'homehouse0923@gmail.com',
];

export const AUTH_STORAGE_KEYS = {
  session: 'ai_pulse_auth_session_v1',
  profiles: 'ai_pulse_auth_profiles_v1',
} as const;

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  passwordHash?: string | null;
  passwordSalt?: string | null;
  avatarUrl: string | null;
  authProvider: AuthProvider;
  role: UserRole;
  plan: UserPlan;
  useCase: UserUseCase | '';
  focusAreas: AiFocusArea[];
  onboardingCompleted: boolean;
  /** Owner-only local UI testing override (never alters real server entitlement). */
  previewPlanOverride: UserPlan | null;
  /** Optional ISO expiry set when Owner approves a +30 Days Pro UPI payment. */
  proExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  lastSignInAt: string;
}

/** Supabase `public.profiles` row mapping helper for drop-in backend migration. */
export interface SupabaseProfileRow {
  id: string;
  email: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  role: UserRole;
  plan: UserPlan;
  use_case: string | null;
  focus_areas: string[];
  onboarding_completed: boolean;
  updated_at: string;
}

export function toSupabaseProfileRow(profile: UserProfile): SupabaseProfileRow {
  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.fullName,
    username: profile.username || null,
    avatar_url: profile.avatarUrl,
    role: profile.role,
    plan: profile.plan,
    use_case: profile.useCase || null,
    focus_areas: profile.focusAreas,
    onboarding_completed: profile.onboardingCompleted,
    updated_at: profile.updatedAt,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isOwnerEmail(email: string): boolean {
  const norm = normalizeEmail(email);
  return OWNER_EMAILS.some((entry) => normalizeEmail(entry) === norm);
}

/**
 * Returns the active plan used for UI badges & testing.
 * Owners may preview 'free' | 'pro' | 'owner' states from the Owner Panel.
 */
export function getEffectivePlan(user: UserProfile | null): UserPlan {
  if (!user) return 'free';
  if (user.role === 'owner' && user.previewPlanOverride) {
    return user.previewPlanOverride;
  }
  return user.plan;
}

export function getPlanDisplayLabel(plan: UserPlan): 'Free' | 'Pro' | 'Ultra' | 'Owner' {
  if (plan === 'owner') return 'Owner';
  if (plan === 'ultra') return 'Ultra';
  if (plan === 'pro') return 'Pro';
  return 'Free';
}

/**
 * Reusable single-line entitlement gate for Pro tier features.
 * Returns `true` for `pro`, `ultra`, and `owner` plans.
 */
export function hasProAccess(user: UserProfile | null): boolean {
  if (!user) return false;
  const plan = getEffectivePlan(user);
  if (plan === 'pro' || plan === 'ultra' || plan === 'owner') return true;
  try {
    const raw = localStorage.getItem('ai_pulse_granted_pro_email_v1');
    if (!raw) return false;
    const norm = normalizeEmail(user.email);
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as { email?: string; expiresAt?: string | null };
      if (!parsed.email || normalizeEmail(parsed.email) !== norm) return false;
      if (!parsed.expiresAt) return true;
      const expMs = Date.parse(parsed.expiresAt);
      return !Number.isNaN(expMs) && expMs > Date.now();
    }
    return normalizeEmail(raw) === norm;
  } catch {
    return false;
  }
}

/**
 * Reusable single-line entitlement gate for Ultra tier features
 * (AI Pulse Voice Assistant + Screen-Share Scam Guard).
 * Returns `true` ONLY for `ultra` and `owner` plans.
 */
export function hasUltraAccess(user: UserProfile | null): boolean {
  if (!user) return false;
  const plan = getEffectivePlan(user);
  if (plan === 'ultra' || plan === 'owner') return true;
  // Also honor active Supabase `pro_grants` rows where `plan === 'ultra_pro'`
  try {
    const raw = localStorage.getItem('ai_pulse_granted_pro_email_v1');
    if (!raw || !raw.startsWith('{')) return false;
    const parsed = JSON.parse(raw) as {
      email?: string;
      plan?: string;
      expiresAt?: string | null;
    };
    if (!parsed.email || normalizeEmail(parsed.email) !== normalizeEmail(user.email)) return false;
    if (String(parsed.plan || '').toLowerCase() !== 'ultra_pro') return false;
    if (!parsed.expiresAt) return true;
    const expMs = Date.parse(parsed.expiresAt);
    return !Number.isNaN(expMs) && expMs > Date.now();
  } catch {
    return false;
  }
}

export function isOwnerAccount(user: UserProfile | null): boolean {
  return Boolean(user && user.role === 'owner');
}

/**
 * Checks whether Admin / Import controls should be unlocked for the current user.
 * When signed out (anonymous local mode), Admin remains accessible unless the user
 * signs in as a non-owner (or an owner previews Free/Pro mode).
 *
 * SECURITY: Production admin writes MUST also be protected server-side (Supabase RLS).
 */
export function canAccessAdminControls(user: UserProfile | null): boolean {
  if (!user) return true;
  return user.role === 'owner' && getEffectivePlan(user) === 'owner';
}

function readProfilesMap(): Record<string, UserProfile> {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEYS.profiles);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UserProfile>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProfilesMap(map: Record<string, UserProfile>): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEYS.profiles, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function applyOwnerElevation(profile: UserProfile): UserProfile {
  const owner = isOwnerEmail(profile.email);
  if (owner) {
    return { ...profile, role: 'owner', plan: 'owner' };
  }
  // Demote stale owner flag if email was removed from OWNER_EMAILS
  if (profile.role === 'owner' || profile.plan === 'owner') {
    return { ...profile, role: 'user', plan: 'free', previewPlanOverride: null };
  }
  // Expire temporary Pro/Ultra grants once past expiry date
  if (
    (profile.plan === 'pro' || profile.plan === 'ultra') &&
    profile.proExpiresAt &&
    !Number.isNaN(Date.parse(profile.proExpiresAt)) &&
    Date.parse(profile.proExpiresAt) < Date.now()
  ) {
    return { ...profile, plan: 'free', proExpiresAt: null };
  }
  return profile;
}

export function loadCurrentUser(): UserProfile | null {
  try {
    const sessionEmail = localStorage.getItem(AUTH_STORAGE_KEYS.session);
    if (!sessionEmail) return null;
    const norm = normalizeEmail(sessionEmail);
    const map = readProfilesMap();
    const found = map[norm];
    if (!found) return null;
    const synced = applyOwnerElevation(found);
    if (synced.role !== found.role || synced.plan !== found.plan) {
      map[norm] = synced;
      writeProfilesMap(map);
    }
    return synced;
  } catch {
    return null;
  }
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'User';
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export interface SignInResult {
  user: UserProfile;
  isFirstSignIn: boolean;
}

function upsertSignIn(
  emailRaw: string,
  provider: AuthProvider,
  suggestedName?: string,
  avatarUrl?: string | null,
  supabaseUserId?: string
): SignInResult {
  const email = normalizeEmail(emailRaw);
  const now = new Date().toISOString();
  const map = readProfilesMap();
  const existing = map[email];
  const owner = isOwnerEmail(email);

  if (existing) {
    const updated: UserProfile = {
      ...existing,
      id: supabaseUserId || existing.id,
      authProvider: provider,
      fullName: existing.fullName || suggestedName?.trim() || deriveNameFromEmail(email),
      avatarUrl: avatarUrl ?? existing.avatarUrl,
      role: owner ? 'owner' : 'user',
      plan: owner ? 'owner' : existing.plan === 'owner' ? 'free' : existing.plan,
      lastSignInAt: now,
      updatedAt: now,
    };
    map[email] = updated;
    writeProfilesMap(map);
    try {
      localStorage.setItem(AUTH_STORAGE_KEYS.session, email);
    } catch {
      // Ignore
    }
    return { user: updated, isFirstSignIn: !updated.onboardingCompleted };
  }

  const created: UserProfile = {
    id: supabaseUserId || `usr_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
    email,
    fullName: suggestedName?.trim() || (provider === 'google' ? deriveNameFromEmail(email) : ''),
    avatarUrl: avatarUrl ?? null,
    authProvider: provider,
    role: owner ? 'owner' : 'user',
    plan: owner ? 'owner' : 'free',
    useCase: '',
    focusAreas: [],
    onboardingCompleted: false,
    previewPlanOverride: null,
    createdAt: now,
    updatedAt: now,
    lastSignInAt: now,
  };

  map[email] = created;
  writeProfilesMap(map);
  try {
    localStorage.setItem(AUTH_STORAGE_KEYS.session, email);
  } catch {
    // Ignore
  }
  return { user: created, isFirstSignIn: true };
}

export function validateEmailAddress(raw: string): { ok: boolean; error?: string } {
  const email = raw.trim().toLowerCase();
  if (!email) return { ok: false, error: 'Please enter your email address.' };
  if (email.includes(' ') || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address (e.g., name@domain.com).' };
  }
  const [local, domain] = email.split('@');
  if (!local || local.length < 2 || !domain || domain.startsWith('.') || domain.includes('..')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const blockedDomains = new Set(['test.com', 'example.test', 'fake.com', 'asdf.com']);
  if (blockedDomains.has(domain)) {
    return { ok: false, error: 'Please use a real email address.' };
  }
  return { ok: true };
}

export function validatePasswordStrength(password: string): {
  ok: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  error?: string;
} {
  if (password.length < 8) {
    return {
      ok: false,
      score: password.length > 0 ? 1 : 0,
      label: password.length > 0 ? 'Too short' : '',
      error: 'Password must be at least 8 characters.',
    };
  }
  let score = 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score++;
  const clamped = Math.min(4, score) as 1 | 2 | 3 | 4;
  const labels = ['', 'Weak', 'Fair', 'Strong', 'Very strong'];
  return { ok: true, score: clamped, label: labels[clamped] };
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const payload = `ai-pulse::${saltHex}::${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback for restricted non-secure origins
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}

export function profileExists(emailRaw: string): boolean {
  const email = normalizeEmail(emailRaw);
  const map = readProfilesMap();
  return Boolean(map[email]);
}

export function signInWithEmailMagicLink(email: string): SignInResult {
  return upsertSignIn(email, 'magic-link');
}

export function signInWithGoogleProfile(
  email: string,
  fullName?: string,
  avatarUrl?: string | null,
  supabaseUserId?: string
): SignInResult {
  return upsertSignIn(email, 'google', fullName, avatarUrl, supabaseUserId);
}

export async function signUpWithEmailPassword(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  username: string;
  useCase?: UserUseCase | '';
}): Promise<{ ok: true; result: SignInResult } | { ok: false; error: string }> {
  const emailCheck = validateEmailAddress(input.email);
  if (!emailCheck.ok) return { ok: false, error: emailCheck.error! };
  const pwCheck = validatePasswordStrength(input.password);
  if (!pwCheck.ok) return { ok: false, error: pwCheck.error! };

  const email = normalizeEmail(input.email);
  const map = readProfilesMap();
  const existing = map[email];
  if (existing && existing.passwordHash) {
    return {
      ok: false,
      error: 'An account with this email already exists. Switch to Sign In instead.',
    };
  }

  const salt = generateSaltHex();
  const hash = await hashPassword(input.password, salt);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${firstName} ${lastName}`.trim() || deriveNameFromEmail(email);
  const username = input.username.trim().replace(/^@+/, '').toLowerCase();
  const now = new Date().toISOString();
  const owner = isOwnerEmail(email);

  const profile: UserProfile = {
    ...(existing ?? {
      id: `usr_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
      avatarUrl: null,
      focusAreas: [],
      previewPlanOverride: null,
      createdAt: now,
    }),
    email,
    firstName,
    lastName,
    username,
    fullName,
    passwordSalt: salt,
    passwordHash: hash,
    authProvider: 'password',
    role: owner ? 'owner' : 'user',
    plan: owner ? 'owner' : existing?.plan === 'pro' ? 'pro' : 'free',
    useCase: input.useCase ?? existing?.useCase ?? '',
    onboardingCompleted: true,
    updatedAt: now,
    lastSignInAt: now,
  };

  map[email] = profile;
  writeProfilesMap(map);
  try {
    localStorage.setItem(AUTH_STORAGE_KEYS.session, email);
  } catch {
    // Ignore
  }

  return { ok: true, result: { user: profile, isFirstSignIn: false } };
}

export async function signInWithEmailPassword(
  emailRaw: string,
  password: string
): Promise<
  | { ok: true; result: SignInResult }
  | { ok: false; error: string; needsPasswordSetup?: boolean }
> {
  const emailCheck = validateEmailAddress(emailRaw);
  if (!emailCheck.ok) return { ok: false, error: emailCheck.error! };
  if (!password) return { ok: false, error: 'Please enter your password.' };

  const email = normalizeEmail(emailRaw);
  const map = readProfilesMap();
  const existing = map[email];
  if (!existing) {
    return {
      ok: false,
      error: 'No account found for this email. Create an account to get started.',
    };
  }

  if (!existing.passwordHash || !existing.passwordSalt) {
    return {
      ok: false,
      needsPasswordSetup: true,
      error: 'This account does not have a password yet. Switch to Create Account to set one.',
    };
  }

  const candidate = await hashPassword(password, existing.passwordSalt);
  if (candidate !== existing.passwordHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const owner = isOwnerEmail(email);
  const now = new Date().toISOString();
  const updated: UserProfile = {
    ...existing,
    authProvider: 'password',
    role: owner ? 'owner' : 'user',
    plan: owner ? 'owner' : existing.plan === 'owner' ? 'free' : existing.plan,
    lastSignInAt: now,
    updatedAt: now,
  };
  map[email] = updated;
  writeProfilesMap(map);
  try {
    localStorage.setItem(AUTH_STORAGE_KEYS.session, email);
  } catch {
    // Ignore
  }
  return { ok: true, result: { user: updated, isFirstSignIn: false } };
}

export function updateUserProfile(
  emailRaw: string,
  patch: Partial<
    Pick<
      UserProfile,
      'fullName' | 'useCase' | 'focusAreas' | 'onboardingCompleted' | 'previewPlanOverride'
    >
  >
): UserProfile | null {
  const email = normalizeEmail(emailRaw);
  const map = readProfilesMap();
  const existing = map[email];
  if (!existing) return null;

  const updated: UserProfile = {
    ...existing,
    ...patch,
    // Ensure non-owners can never spoof previewPlanOverride
    previewPlanOverride:
      existing.role === 'owner'
        ? patch.previewPlanOverride !== undefined
          ? patch.previewPlanOverride
          : existing.previewPlanOverride
        : null,
    updatedAt: new Date().toISOString(),
  };

  map[email] = updated;
  writeProfilesMap(map);
  return updated;
}

export function setOwnerPreviewPlan(
  emailRaw: string,
  plan: UserPlan | null
): UserProfile | null {
  const email = normalizeEmail(emailRaw);
  const map = readProfilesMap();
  const existing = map[email];
  if (!existing || existing.role !== 'owner') return existing ?? null;
  return updateUserProfile(email, {
    previewPlanOverride: plan === 'owner' ? null : plan,
  });
}

/**
 * Grants a Pro or Ultra plan to an account after Owner approves a UPI payment request.
 * In production, execute this server-side via Supabase Admin / RLS.
 */
export function grantPlanToUser(
  emailRaw: string,
  plan: 'pro' | 'ultra',
  expiresAtIso: string
): UserProfile | null {
  const email = normalizeEmail(emailRaw);
  const map = readProfilesMap();
  const existing = map[email];
  const now = new Date().toISOString();

  if (!existing) {
    const created: UserProfile = {
      id: `usr_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
      email,
      fullName: deriveNameFromEmail(email),
      avatarUrl: null,
      authProvider: 'password',
      role: isOwnerEmail(email) ? 'owner' : 'user',
      plan: isOwnerEmail(email) ? 'owner' : plan,
      useCase: '',
      focusAreas: [],
      onboardingCompleted: false,
      previewPlanOverride: null,
      proExpiresAt: expiresAtIso,
      createdAt: now,
      updatedAt: now,
      lastSignInAt: now,
    };
    map[email] = created;
    writeProfilesMap(map);
    return created;
  }

  const updated: UserProfile = {
    ...existing,
    plan: existing.role === 'owner' ? 'owner' : plan,
    proExpiresAt: expiresAtIso,
    updatedAt: now,
  };
  map[email] = updated;
  writeProfilesMap(map);
  return updated;
}

export function grantProToUser(emailRaw: string, expiresAtIso: string): UserProfile | null {
  return grantPlanToUser(emailRaw, 'pro', expiresAtIso);
}

/**
 * Payment-ready checkout hook placeholder for future Razorpay / Stripe integration.
 * In production, verify webhooks server-side before setting `profiles.plan = 'pro'`.
 */
export function startProCheckoutPlaceholder(
  provider: 'razorpay' | 'stripe',
  user: UserProfile | null
): { ok: false; message: string } {
  const target = user?.email ?? 'guest';
  return {
    ok: false,
    message: `${provider === 'razorpay' ? 'Razorpay' : 'Stripe'} checkout hook is ready for ${target}. Connect your backend webhook before accepting live payments.`,
  };
}

export function signOutCurrentUser(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEYS.session);
  } catch {
    // Ignore
  }
}

export function clearAllAuthData(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEYS.session);
    localStorage.removeItem(AUTH_STORAGE_KEYS.profiles);
  } catch {
    // Ignore
  }
}
