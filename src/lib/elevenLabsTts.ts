/**
 * ElevenLabs 4-Voice TTS Client (Single Shared API Key + 4 Voice IDs)
 * Model: eleven_multilingual_v2
 * Falls back cleanly to browser speechSynthesis whenever unconfigured or unavailable.
 */

export type VoicePresetKey = 'hi-female' | 'hi-male' | 'en-female' | 'en-male';

export interface VoicePresetMeta {
  id: VoicePresetKey;
  label: string;
  shortLabel: string;
  language: 'hinglish' | 'english';
  gender: 'female' | 'male';
  envVarName: string;
}

export const VOICE_PRESETS: VoicePresetMeta[] = [
  {
    id: 'hi-female',
    label: 'Hindi (Female)',
    shortLabel: 'HI · F',
    language: 'hinglish',
    gender: 'female',
    envVarName: 'VITE_ELEVENLABS_VOICE_HI_FEMALE',
  },
  {
    id: 'hi-male',
    label: 'Hindi (Male)',
    shortLabel: 'HI · M',
    language: 'hinglish',
    gender: 'male',
    envVarName: 'VITE_ELEVENLABS_VOICE_HI_MALE',
  },
  {
    id: 'en-female',
    label: 'English (Female)',
    shortLabel: 'EN · F',
    language: 'english',
    gender: 'female',
    envVarName: 'VITE_ELEVENLABS_VOICE_EN_FEMALE',
  },
  {
    id: 'en-male',
    label: 'English (Male)',
    shortLabel: 'EN · M',
    language: 'english',
    gender: 'male',
    envVarName: 'VITE_ELEVENLABS_VOICE_EN_MALE',
  },
];

const API_KEY = (import.meta.env.VITE_ELEVENLABS_API_KEY ?? '').trim();
const FALLBACK_VOICE_ID = (import.meta.env.VITE_ELEVENLABS_VOICE_ID ?? '').trim();

const VOICE_ID_MAP: Record<VoicePresetKey, string> = {
  'hi-female': (import.meta.env.VITE_ELEVENLABS_VOICE_HI_FEMALE ?? '').trim(),
  'hi-male': (import.meta.env.VITE_ELEVENLABS_VOICE_HI_MALE ?? '').trim(),
  'en-female': (import.meta.env.VITE_ELEVENLABS_VOICE_EN_FEMALE ?? '').trim(),
  'en-male': (import.meta.env.VITE_ELEVENLABS_VOICE_EN_MALE ?? '').trim(),
};

export function toVoicePresetKey(
  language: 'hinglish' | 'english',
  gender: 'female' | 'male'
): VoicePresetKey {
  if (language === 'hinglish') return gender === 'male' ? 'hi-male' : 'hi-female';
  return gender === 'male' ? 'en-male' : 'en-female';
}

export function getElevenLabsVoiceId(preset: VoicePresetKey): string {
  return VOICE_ID_MAP[preset] || FALLBACK_VOICE_ID;
}

export function isElevenLabsConfigured(preset?: VoicePresetKey): boolean {
  if (!API_KEY) return false;
  if (preset) return Boolean(getElevenLabsVoiceId(preset));
  return Boolean(
    FALLBACK_VOICE_ID ||
      VOICE_ID_MAP['hi-female'] ||
      VOICE_ID_MAP['hi-male'] ||
      VOICE_ID_MAP['en-female'] ||
      VOICE_ID_MAP['en-male']
  );
}

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeAbortController: AbortController | null = null;

export function stopElevenLabsPlayback(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.src = '';
    activeAudio = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore
    }
    activeObjectUrl = null;
  }
}

/**
 * Attempts to synthesize and play text via ElevenLabs `eleven_multilingual_v2`.
 * Resolves `true` if ElevenLabs audio successfully started & finished playing,
 * or `false` if unconfigured / errored so caller can fall back to browser `speechSynthesis`.
 */
export async function playElevenLabsTts(
  text: string,
  preset: VoicePresetKey,
  onEnd?: () => void
): Promise<boolean> {
  const voiceId = getElevenLabsVoiceId(preset);
  if (!API_KEY || !voiceId || !text.trim()) {
    return false;
  }

  stopElevenLabsPlayback();
  const controller = new AbortController();
  activeAbortController = controller;

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'xi-api-key': API_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: text.trim(),
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.48,
            similarity_boost: 0.78,
          },
        }),
      }
    );

    if (!res.ok) {
      return false;
    }

    const blob = await res.blob();
    if (controller.signal.aborted) {
      return true;
    }

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeObjectUrl = url;
    activeAudio = audio;

    await new Promise<void>((resolve) => {
      const cleanup = () => {
        if (activeAudio === audio) activeAudio = null;
        if (activeObjectUrl === url) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore
          }
          activeObjectUrl = null;
        }
        onEnd?.();
        resolve();
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      audio.play().catch(cleanup);
    });

    return true;
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return true;
    }
    return false;
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}
