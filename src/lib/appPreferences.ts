export type DefaultLandingPage =
  | 'overview'
  | 'rankings'
  | 'updates'
  | 'prompt-studio'
  | 'free-tools'
  | 'safety';

export type AccentColorId = 'indigo' | 'cyan' | 'emerald' | 'violet';

export interface AppPreferences {
  defaultPage: DefaultLandingPage;
  regionDisplay: 'auto' | 'india' | 'global';
  cardDensity: 'comfortable' | 'compact';
  reduceMotion: boolean;
  themeMode: 'dark' | 'light' | 'system';
  accentColor: AccentColorId;
  glassBlurPx: number;
  showIntroOnStartup: boolean;
  localCacheEnabled: boolean;
}

export const APP_PREFS_STORAGE_KEY = 'ai_pulse_app_preferences_v1';

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  defaultPage: 'overview',
  regionDisplay: 'auto',
  cardDensity: 'comfortable',
  reduceMotion: false,
  themeMode: 'dark',
  accentColor: 'indigo',
  glassBlurPx: 24,
  showIntroOnStartup: true,
  localCacheEnabled: true,
};

export const ACCENT_SWATCHES: Array<{ id: AccentColorId; label: string; hex: string }> = [
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'cyan', label: 'Cyan', hex: '#0ea5e9' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
];

export function loadAppPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(APP_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      defaultPage: parsed.defaultPage ?? DEFAULT_APP_PREFERENCES.defaultPage,
      regionDisplay: parsed.regionDisplay ?? DEFAULT_APP_PREFERENCES.regionDisplay,
      cardDensity: parsed.cardDensity === 'compact' ? 'compact' : 'comfortable',
      reduceMotion: Boolean(parsed.reduceMotion),
      themeMode:
        parsed.themeMode === 'light' || parsed.themeMode === 'system'
          ? parsed.themeMode
          : 'dark',
      accentColor:
        parsed.accentColor === 'cyan' ||
        parsed.accentColor === 'emerald' ||
        parsed.accentColor === 'violet'
          ? parsed.accentColor
          : 'indigo',
      glassBlurPx: Math.max(10, Math.min(32, Number(parsed.glassBlurPx) || 24)),
      showIntroOnStartup: parsed.showIntroOnStartup !== false,
      localCacheEnabled: parsed.localCacheEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_APP_PREFERENCES };
  }
}

export function saveAppPreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(APP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage limits
  }
}

export function applyAppPreferencesToDom(prefs: AppPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--glass-blur', `${prefs.glassBlurPx}px`);
  root.style.setProperty('--glass-blur-elevated', `${Math.min(36, prefs.glassBlurPx + 4)}px`);
  const swatch = ACCENT_SWATCHES.find((s) => s.id === prefs.accentColor) ?? ACCENT_SWATCHES[0];
  root.style.setProperty('--accent-primary', swatch.hex);
  root.dataset.density = prefs.cardDensity;
  root.dataset.reduceMotion = prefs.reduceMotion ? 'true' : 'false';
}

export function resolveEffectiveTheme(
  mode: AppPreferences['themeMode']
): 'dark' | 'light' {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}
