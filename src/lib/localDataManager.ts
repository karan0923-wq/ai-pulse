export interface LocalStorageGroupStatus {
  id: string;
  label: string;
  description: string;
  keys: string[];
  presentKeys: string[];
  totalBytes: number;
  sensitive?: boolean;
}

export const AI_PULSE_STORAGE_GROUPS: Array<Omit<LocalStorageGroupStatus, 'presentKeys' | 'totalBytes'>> = [
  {
    id: 'byok',
    label: 'BYOK API Key & Provider Settings',
    description: 'Your personal Gemini, Groq, or OpenAI-compatible API key, selected model, cached model list, and test status.',
    keys: [
      'ai_pulse_byok_key',
      'ai_pulse_byok_provider',
      'ai_pulse_byok_base_url',
      'ai_pulse_byok_model',
      'ai_pulse_byok_models',
      'ai_pulse_byok_connection_status',
    ],
    sensitive: true,
  },
  {
    id: 'threat-intel',
    label: 'Threat Intel API Keys (BYOK)',
    description: 'Optional Google Safe Browsing, VirusTotal, and URLScan.io keys stored strictly for client-side URL scanning.',
    keys: ['ai_pulse_gsb_key', 'ai_pulse_vt_key', 'ai_pulse_urlscan_key'],
    sensitive: true,
  },
  {
    id: 'auth-profile',
    label: 'Account Session & Local Profile',
    description: 'Your signed-in local profile, display name, role, preferred AI focus, and plan preview state (Supabase profiles-ready).',
    keys: ['ai_pulse_auth_session_v1', 'ai_pulse_auth_profiles_v1', 'ai_pulse_region_override_v1', 'ai_pulse_sb_access_token_v1'],
  },
  {
    id: 'payment-requests',
    label: 'UPI Payment Verification Queue',
    description: 'Local pending/approved/rejected UPI UTR submissions awaiting Owner review (Supabase-ready).',
    keys: ['ai_pulse_payment_requests_v1'],
  },
  {
    id: 'dataset',
    label: 'Custom Tools, Imports & Bookmarks',
    description: 'Locally imported CSV/JSON models or updates, custom directory entries, and bookmarked news items.',
    keys: ['ai-pulse:dataset:v2', 'ai-pulse:dataset:v1'],
  },
  {
    id: 'live-sync',
    label: 'Live Sync Cache & Auto-Discovered Models',
    description: 'Cached OpenRouter pricing snapshots, RSS updates, sync interval preferences, and New AI Radar discoveries.',
    keys: [
      'ai_pulse_live_sync_cache_v1',
      'ai_pulse_live_sync_config_v1',
      'ai_pulse_discovered_models_v1',
    ],
  },
  {
    id: 'prompt-history',
    label: 'Prompt Studio Local History',
    description: 'Your last 20 locally saved prompt transformations inside AI Prompt Studio.',
    keys: ['ai-pulse:prompt-history:v1'],
  },
  {
    id: 'quiz-history',
    label: 'AI IQ Quiz History',
    description: 'Your past AI IQ & Reality Check attempt scores saved locally to track progress.',
    keys: ['ai_pulse_quiz_history_v1'],
  },
  {
    id: 'voice-prefs',
    label: 'Voice Assistant Preferences',
    description: 'Per-account toggle, mode, language, and spoken safety alert preferences for the Ultra Voice Assistant.',
    keys: ['ai_pulse_voice_prefs_v1'],
  },
  {
    id: 'device-logs',
    label: 'Local Device Sign-In Logs',
    description: 'Cached device type, OS, browser & last-seen logs for Owner-only analytics.',
    keys: ['ai_pulse_device_logs_v1'],
  },
  {
    id: 'theme',
    label: 'Display Theme Preference',
    description: 'Light or dark mode appearance setting stored in this browser.',
    keys: ['ai-pulse:theme:v1'],
  },
];

export function inspectAiPulseLocalStorage(): LocalStorageGroupStatus[] {
  return AI_PULSE_STORAGE_GROUPS.map((group) => {
    const presentKeys: string[] = [];
    let totalBytes = 0;

    for (const key of group.keys) {
      try {
        const val = localStorage.getItem(key);
        if (val !== null) {
          presentKeys.push(key);
          totalBytes += key.length + val.length;
        }
      } catch {
        // Ignore restricted storage contexts
      }
    }

    return {
      ...group,
      presentKeys,
      totalBytes,
    };
  });
}

export function hasSavedByokKey(): boolean {
  try {
    return Boolean((localStorage.getItem('ai_pulse_byok_key') ?? '').trim());
  } catch {
    return false;
  }
}

export function clearAllAiPulseLocalData(): number {
  let removed = 0;
  for (const group of AI_PULSE_STORAGE_GROUPS) {
    for (const key of group.keys) {
      try {
        if (localStorage.getItem(key) !== null) {
          removed += 1;
        }
        localStorage.removeItem(key);
      } catch {
        // Ignore restricted storage contexts
      }
    }
  }
  return removed;
}
