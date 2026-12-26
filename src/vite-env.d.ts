declare module '*?raw' {
  const content: string;
  export default content;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_ELEVENLABS_API_KEY?: string;
  readonly VITE_ELEVENLABS_VOICE_ID?: string;
  readonly VITE_ELEVENLABS_VOICE_HI_FEMALE?: string;
  readonly VITE_ELEVENLABS_VOICE_HI_MALE?: string;
  readonly VITE_ELEVENLABS_VOICE_EN_FEMALE?: string;
  readonly VITE_ELEVENLABS_VOICE_EN_MALE?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  __AI_PULSE_PRELOAD__?: import('./types/aiPulse').LiveSyncPayload;
}
