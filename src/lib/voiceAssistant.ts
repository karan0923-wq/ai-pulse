import type { AIModel, FreeTool } from '../types/aiPulse';

export type VoiceLanguage = 'hinglish' | 'english';
export type VoiceGender = 'female' | 'male';
export type VoiceMode = 'basic' | 'ai';

export interface VoiceAssistantPrefs {
  enabled: boolean; // Always OFF by default until Ultra/Owner user enables it
  mode: VoiceMode;
  language: VoiceLanguage;
  gender: VoiceGender;
  spokenSafetyAlerts: boolean;
}

export const VOICE_PREFS_STORAGE_KEY = 'ai_pulse_voice_prefs_v1';

export const DEFAULT_VOICE_PREFS: VoiceAssistantPrefs = {
  enabled: false,
  mode: 'basic',
  language: 'english', // English (Female) default for all new users/devices
  gender: 'female',
  spokenSafetyAlerts: true,
};

export const OUT_OF_SCOPE_API_PROMPT =
  'Iske liye aapko apni Gemini ya Groq API key connect karni hogi — ek baar key daal dijiye, phir kuchh bhi poochiye main turant jawab dunga!';

export function getOutOfScopePrompt(gender: VoiceGender): string {
  return gender === 'female'
    ? 'Iske liye aapko apni Gemini ya Groq API key connect karni hogi — ek baar key daal dijiye, phir kuchh bhi poochiye main turant jawab dungi!'
    : OUT_OF_SCOPE_API_PROMPT;
}

function readAllVoicePrefs(): Record<string, VoiceAssistantPrefs> {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VoiceAssistantPrefs>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadVoicePrefsForUser(userKey: string | undefined | null): VoiceAssistantPrefs {
  if (!userKey) return { ...DEFAULT_VOICE_PREFS };
  const map = readAllVoicePrefs();
  const saved = map[userKey.trim().toLowerCase()];
  if (!saved) return { ...DEFAULT_VOICE_PREFS };
  return {
    enabled: Boolean(saved.enabled),
    mode: saved.mode === 'ai' ? 'ai' : 'basic',
    language: saved.language === 'hinglish' ? 'hinglish' : 'english',
    gender: saved.gender === 'male' ? 'male' : 'female',
    spokenSafetyAlerts: saved.spokenSafetyAlerts !== false,
  };
}

export function saveVoicePrefsForUser(
  userKey: string | undefined | null,
  prefs: VoiceAssistantPrefs
): void {
  if (!userKey) return;
  try {
    const map = readAllVoicePrefs();
    map[userKey.trim().toLowerCase()] = prefs;
    localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage limits
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function isScreenShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')
  );
}

// ---------------------------------------------------------------------------
// Smart Natural/Neural Browser Voice Picker (No API Key Needed)
// ---------------------------------------------------------------------------

const NEURAL_HINT = /\b(natural|online|neural|google)\b/i;

const FEMALE_HINT =
  /swara|neerja|heera|kalpana|google हिन्दी|google hindi|google english \(india\)|google uk english female|priya|veena|lekha|meera|zira|samantha|aria|jenny|sonia|natasha|libby|tessa|moira|karen|hazel|susan|female|woman/i;

const MALE_HINT =
  /madhur|prabhat|ravi|hemant|rishi|google uk english male|google us english male|david|mark|daniel|george|james|ryan|guy|andrew|brian|eric|alex|oliver|thomas|paul|arthur|gordon|male|man/i;

function normalizeLangTag(lang: string): string {
  return (lang || '').trim().replace(/_/g, '-').toLowerCase();
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

function refreshVoiceCache(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) cachedVoices = list;
  } catch {
    // Ignore
  }
  return cachedVoices;
}

export function ensureVoicesLoaded(
  onLoaded?: (voices: SpeechSynthesisVoice[]) => void
): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const existing = refreshVoiceCache();
  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    try {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        const updated = refreshVoiceCache();
        onLoaded?.(updated);
      });
    } catch {
      window.speechSynthesis.onvoiceschanged = () => {
        const updated = refreshVoiceCache();
        onLoaded?.(updated);
      };
    }
  } else if (onLoaded) {
    try {
      window.speechSynthesis.addEventListener(
        'voiceschanged',
        () => onLoaded(refreshVoiceCache()),
        { once: true }
      );
    } catch {
      // Ignore
    }
  }
  return existing;
}

function scoreVoiceCandidate(
  v: SpeechSynthesisVoice,
  language: VoiceLanguage,
  gender: VoiceGender
): number {
  const l = normalizeLangTag(v.lang);
  const n = v.name;
  let score = 0;

  // Language tier priority (strongly block non-target languages on mobile)
  if (language === 'hinglish') {
    if (l === 'hi-in' || l.startsWith('hi')) score += 120;
    else if (l === 'en-in' || /english india/i.test(n)) score += 70;
    else if (l.startsWith('en-gb') || l.startsWith('en-us')) score += 30;
    else score -= 80;
  } else {
    if (l === 'en-in' || /english india/i.test(n)) score += 120;
    else if (l.startsWith('en-gb')) score += 95;
    else if (l.startsWith('en-us')) score += 90;
    else if (l.startsWith('en')) score += 55;
    else score -= 120; // Prevent random non-English mobile voices
  }

  // Gender match
  const isMaleMatch = MALE_HINT.test(n) && !/female|woman/i.test(n);
  const isFemaleMatch = FEMALE_HINT.test(n) && !/\bmale\b|\bman\b/i.test(n);
  if (gender === 'male' && isMaleMatch) score += 55;
  if (gender === 'female' && isFemaleMatch) score += 55;
  if (gender === 'male' && isFemaleMatch) score -= 45;
  if (gender === 'female' && isMaleMatch) score -= 45;

  // Prefer natural / neural / online / mobile-clear voices
  if (NEURAL_HINT.test(n)) score += 28;
  if (/swara|madhur|neerja|prabhat|rishi|daniel|google हिन्दी|google uk english male/i.test(n)) {
    score += 20;
  }

  return score;
}

const ENGLISH_MALE_PRIORITY = [
  /google uk english male/i,
  /microsoft ravi/i,
  /microsoft david/i,
  /microsoft mark/i,
  /microsoft george/i,
  /\brishi\b/i,
  /\bdaniel\b/i,
  /\balex\b/i,
  /\bmale\b/i,
];

const HINDI_MALE_PRIORITY = [
  /\bmale\b/i,
  /\bmadhur\b/i,
  /\bhemant\b/i,
  /\bravi\b/i,
  /\brishi\b/i,
  /\bprabhat\b/i,
];

function isExplicitMaleName(name: string): boolean {
  if (/female|woman/i.test(name)) return false;
  return MALE_HINT.test(name);
}

function isExplicitFemaleName(name: string): boolean {
  if (/\bmale\b|\bman\b/i.test(name)) return false;
  return FEMALE_HINT.test(name);
}

export interface ResolvedVoiceMatch {
  voice: SpeechSynthesisVoice | null;
  isPitchAdjusted: boolean;
}

export function resolveBestVoice(
  voices: SpeechSynthesisVoice[],
  language: VoiceLanguage,
  gender: VoiceGender
): ResolvedVoiceMatch {
  if (!voices || voices.length === 0) {
    return { voice: null, isPitchAdjusted: gender === 'male' };
  }

  // Strictly keep Hindi/Hinglish inside hi-IN / hi-* voices when available.
  let pool: SpeechSynthesisVoice[];
  if (language === 'hinglish') {
    const hindiVoices = voices.filter((v) => {
      const l = normalizeLangTag(v.lang);
      return l === 'hi-in' || l.startsWith('hi');
    });
    if (hindiVoices.length > 0) {
      pool = hindiVoices;
    } else {
      const enInVoices = voices.filter((v) => {
        const l = normalizeLangTag(v.lang);
        return l === 'en-in' || /english india/i.test(v.name);
      });
      pool =
        enInVoices.length > 0
          ? enInVoices
          : voices.filter((v) => normalizeLangTag(v.lang).startsWith('en'));
      if (pool.length === 0) pool = voices;
    }
  } else {
    const enVoices = voices.filter((v) => normalizeLangTag(v.lang).startsWith('en'));
    pool = enVoices.length > 0 ? enVoices : voices;
  }

  // Explicit Male priority matching (never let a female voice beat a native male voice)
  if (gender === 'male') {
    const priorityList = language === 'hinglish' ? HINDI_MALE_PRIORITY : ENGLISH_MALE_PRIORITY;
    for (const pattern of priorityList) {
      const matched = pool.find((v) => !/female|woman/i.test(v.name) && pattern.test(v.name));
      if (matched) return { voice: matched, isPitchAdjusted: false };
    }
    const anyMale = pool.find((v) => isExplicitMaleName(v.name));
    if (anyMale) return { voice: anyMale, isPitchAdjusted: false };

    // No native male voice in browser for this language — lower pitch/adjust rate cleanly
    const fallbackRanked = [...pool].sort(
      (a, b) => scoreVoiceCandidate(b, language, gender) - scoreVoiceCandidate(a, language, gender)
    );
    return { voice: fallbackRanked[0] ?? null, isPitchAdjusted: true };
  }

  // Explicit Female priority matching
  const femalePool = pool.filter((v) => isExplicitFemaleName(v.name));
  const finalPool = femalePool.length > 0 ? femalePool : pool;
  const ranked = [...finalPool].sort(
    (a, b) => scoreVoiceCandidate(b, language, gender) - scoreVoiceCandidate(a, language, gender)
  );
  return { voice: ranked[0] ?? null, isPitchAdjusted: false };
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  language: VoiceLanguage,
  gender: VoiceGender
): SpeechSynthesisVoice | null {
  return resolveBestVoice(voices, language, gender).voice;
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

export function getSelectedVoiceLabel(language: VoiceLanguage, gender: VoiceGender): string {
  const voices = getFreshVoices();
  const { voice, isPitchAdjusted } = resolveBestVoice(voices, language, gender);
  const baseLabel = voice
    ? `${voice.name} (${voice.lang})`
    : `${language === 'hinglish' ? 'Hindi' : 'English'} (${gender === 'male' ? 'Male' : 'Female'}) default`;
  return isPitchAdjusted
    ? `${baseLabel} (Pitch-adjusted — no native male voice in browser)`
    : baseLabel;
}

function getFreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const live = window.speechSynthesis.getVoices();
    if (live && live.length > 0) {
      cachedVoices = live;
      return live;
    }
  } catch {
    // Ignore
  }
  return cachedVoices;
}

/**
 * Strips markdown, emojis, URLs, and noisy punctuation, and applies clear
 * phonetic pronunciation replacements before handing text to speechSynthesis.
 */
export function prepareTextForSpeech(raw: string): string {
  let text = raw
    // Strip URLs
    .replace(/https?:\/\/\S+/gi, ' ')
    // Strip markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip markdown formatting chars
    .replace(/[*_`~#>]+/g, ' ')
    // Replace noisy separators with gentle pause or space
    .replace(/[—–|•]+/g, ', ')
    // Strip most emojis / pictographs
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    // Pronunciation replacements
    .replace(/\bGroq\b/gi, 'Grok')
    .replace(/\bAPIs\b/g, 'A P Is')
    .replace(/\bAPI\b/g, 'A P I')
    .replace(/\bUI\b/g, 'U I')
    .replace(/\bUX\b/g, 'U X')
    .replace(/\bLLMs\b/g, 'L L Ms')
    .replace(/\bLLM\b/g, 'L L M')
    .replace(/\bBYOK\b/g, 'B Y O K')
    .replace(/\bUPI\b/g, 'U P I')
    .replace(/\bUTR\b/g, 'U T R')
    .replace(/\bPDF\b/g, 'P D F')
    .replace(/\bURLs\b/g, 'U R Ls')
    .replace(/\bURL\b/g, 'U R L')
    .replace(/\bSEO\b/g, 'S E O')
    .replace(/\bSaaS\b/gi, 'Sass')
    .replace(/₹\s*/g, 'rupees ')
    // Clean extra commas/whitespace
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (text.endsWith(',')) text = text.slice(0, -1).trim();
  return text;
}

function speakUtteranceNow(
  text: string,
  options: { language: VoiceLanguage; gender: VoiceGender; onEnd?: () => void }
): void {
  const cleaned = prepareTextForSpeech(text);
  if (!cleaned) {
    options.onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    // Always read fresh live browser voices right when speak() runs (never stale cached ref)
    const voices = getFreshVoices();

    // Auto-detect reply script: Devanagari -> strictly hi-IN; otherwise honor selected language
    const hasDevanagari = DEVANAGARI_RE.test(cleaned);
    const effectiveLanguage: VoiceLanguage = hasDevanagari ? 'hinglish' : options.language;
    const { voice: chosen, isPitchAdjusted } = resolveBestVoice(
      voices,
      effectiveLanguage,
      options.gender
    );

    // Always explicitly set utterance.lang so Android Chrome / iOS Safari never pick a random language
    if (effectiveLanguage === 'hinglish') {
      if (chosen && normalizeLangTag(chosen.lang).startsWith('hi')) {
        utter.voice = chosen;
        utter.lang = 'hi-IN';
      } else {
        if (chosen && normalizeLangTag(chosen.lang).startsWith('en')) {
          utter.voice = chosen;
        }
        utter.lang = 'hi-IN';
      }
    } else {
      const chosenNorm = chosen ? normalizeLangTag(chosen.lang) : '';
      if (chosen && chosenNorm.startsWith('en')) {
        utter.voice = chosen;
        if (chosenNorm === 'en-in') utter.lang = 'en-IN';
        else if (chosenNorm.startsWith('en-gb')) utter.lang = 'en-GB';
        else utter.lang = 'en-US';
      } else {
        utter.lang = 'en-IN';
      }
    }

    // Distinct masculine pitch fallback when browser only ships a female voice for that language
    if (isPitchAdjusted && options.gender === 'male') {
      utter.pitch = 0.78;
      utter.rate = 0.98;
    } else {
      utter.rate = 0.95;
      utter.pitch = options.gender === 'male' ? 0.94 : 1.0;
    }

    if (options.onEnd) {
      let fired = false;
      const done = () => {
        if (fired) return;
        fired = true;
        options.onEnd?.();
      };
      utter.onend = done;
      utter.onerror = done;
      const estMs = Math.min(20_000, Math.max(2500, cleaned.length * 90));
      window.setTimeout(done, estMs);
    }
    window.speechSynthesis.speak(utter);
  } catch {
    options.onEnd?.();
  }
}

export function speakText(
  text: string,
  options: { language: VoiceLanguage; gender: VoiceGender; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }

  const voices = ensureVoicesLoaded();
  if (voices.length > 0) {
    speakUtteranceNow(text, options);
    return;
  }

  // Wait briefly for speechSynthesis.onvoiceschanged before selecting voice
  let started = false;
  const runOnce = () => {
    if (started) return;
    started = true;
    speakUtteranceNow(text, options);
  };
  ensureVoicesLoaded(() => runOnce());
  window.setTimeout(runOnce, 350);
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

// ---------------------------------------------------------------------------
// Actions & Cross-Language Direct Navigation Commands
// ---------------------------------------------------------------------------

export type VoiceCommandAction =
  | {
      type: 'navigate';
      tab:
        | 'overview'
        | 'rankings'
        | 'updates'
        | 'world-now'
        | 'free-tools'
        | 'prompt-studio'
        | 'ai-iq'
        | 'ideas-vault'
        | 'safety'
        | 'privacy'
        | 'capabilities'
        | 'analytics';
      reply: string;
    }
  | { type: 'search'; query: string; reply: string }
  | { type: 'back'; reply: string }
  | { type: 'screen-share-on'; reply: string }
  | { type: 'screen-share-off'; reply: string }
  | { type: 'upgrade'; reply: string }
  | { type: 'settings'; reply: string }
  | { type: 'close-assistant'; reply: string }
  | { type: 'scroll'; direction: 'up' | 'down'; reply: string }
  | { type: 'reply'; reply: string; suggestApi?: boolean }
  | { type: 'stop'; reply: string };

export function parseDirectNavigationCommand(
  rawTranscript: string,
  language: VoiceLanguage,
  gender: VoiceGender = 'female'
): VoiceCommandAction | null {
  const t = rawTranscript.trim().toLowerCase().replace(/[।.,!?]+/g, ' ').replace(/\s+/g, ' ');
  if (!t) return null;
  const isHi = language === 'hinglish' || DEVANAGARI_RE.test(rawTranscript);
  const openVerb = gender === 'female' ? 'खोल रही हूँ' : 'खोल रहा हूँ';
  const searchVerb = gender === 'female' ? 'सर्च कर रही हूँ' : 'सर्च कर रहा हूँ';
  const backReply = gender === 'female' ? 'पीछे जा रही हूँ।' : 'पीछे जा रहा हूँ।';
  const scrollDownReply = gender === 'female' ? 'नीचे स्क्रॉल कर रही हूँ।' : 'नीचे स्क्रॉल कर रहा हूँ।';
  const scrollUpReply = gender === 'female' ? 'ऊपर स्क्रॉल कर रही हूँ।' : 'ऊपर स्क्रॉल कर रहा हूँ।';
  const pauseVerb = gender === 'female' ? 'रुक रही हूँ' : 'रुक रहा हूँ';

  const hasAny = (phrases: string[]) => phrases.some((p) => t.includes(p));

  // In-app "go back" command (English + Hindi/Hinglish)
  if (
    hasAny([
      'go back',
      'piche jao',
      'peeche jao',
      'wapas jao',
      'previous page',
      'previous tab',
      'पीछे जाओ',
      'वापस जाओ',
    ]) ||
    t === 'back' ||
    t === 'piche' ||
    t === 'peeche'
  ) {
    return {
      type: 'back',
      reply: isHi ? backReply : 'Going back to the previous section.',
    };
  }

  // In-app search command: "search <query>", "find <query>", "dhundo <query>", "सर्च <query>"
  const searchMatch = rawTranscript
    .trim()
    .match(/^(?:search(?:\s+for)?|find|dhundo|सर्च(?:\s+करो)?)\s+(.+)$/i);
  if (searchMatch && searchMatch[1]) {
    const query = searchMatch[1].trim().replace(/[।.,!?]+$/g, '').trim();
    if (query) {
      return {
        type: 'search',
        query,
        reply: isHi ? `${query} ${searchVerb}।` : `Searching AI Pulse for ${query}.`,
      };
    }
  }

  // Close / Stop / Scroll commands (English + Hindi/Devanagari transliterations)
  if (
    hasAny([
      'close assistant',
      'hide assistant',
      'assistant band',
      'close panel',
      'dismiss assistant',
      'असिस्टेंट बंद',
      'बंद कर दो',
    ]) ||
    t === 'close' ||
    t === 'क्लोज'
  ) {
    return {
      type: 'close-assistant',
      reply: isHi ? 'असिस्टेंट बंद कर दिया।' : 'Closing assistant.',
    };
  }
  if (hasAny(['scroll down', 'niche jao', 'neeche jao', 'page down', 'go down', 'नीचे जाओ', 'स्क्रॉल डाउन'])) {
    return {
      type: 'scroll',
      direction: 'down',
      reply: isHi ? scrollDownReply : 'Scrolling down.',
    };
  }
  if (hasAny(['scroll up', 'upar jao', 'page up', 'go up', 'back to top', 'ऊपर जाओ', 'स्क्रॉल अप'])) {
    return {
      type: 'scroll',
      direction: 'up',
      reply: isHi ? scrollUpReply : 'Scrolling up.',
    };
  }
  if (
    hasAny(['screen share', 'scam guard', 'screen guard', 'स्क्रीन शेयर']) &&
    hasAny(['band', 'stop', 'off', 'roko', 'close', 'बंद', 'रोको'])
  ) {
    return {
      type: 'screen-share-off',
      reply: isHi ? 'स्क्रीन शेयर गार्ड बंद कर दिया।' : 'Screen Share Guard stopped.',
    };
  }
  if (
    hasAny(['screen share', 'scam guard', 'screen guard', 'स्क्रीन शेयर']) &&
    hasAny(['on', 'start', 'chalu', 'karo', 'open', 'kholo', 'शुरू', 'चालू', 'ओपन'])
  ) {
    return {
      type: 'screen-share-on',
      reply: isHi
        ? 'स्क्रीन शेयर शुरू करने के लिए अपनी स्क्रीन चुनें।'
        : 'Please pick a screen or tab to start Screen Share Guard.',
    };
  }
  if (
    hasAny([
      'stop speaking',
      'band karo',
      'stop listening',
      'chup',
      'mute',
      'quiet',
      'close mic',
      'mic band',
      'चुप',
      'बंद करो',
      'स्टॉप',
      'रुक जाओ',
    ])
  ) {
    return {
      type: 'stop',
      reply: isHi ? `ठीक है, मैं ${pauseVerb}।` : 'Okay, stopped.',
    };
  }

  // Note: JS \b does NOT match Devanagari boundaries, so use substring matching for Hindi phrases!
  const hasOpenIntent =
    /\b(open|show|go to|launch|kholo|dikhao|chalo|jao)\b/.test(t) ||
    hasAny(['ओपन', 'खोलो', 'खोल', 'दिखाओ', 'चलो', 'जाओ']);

  // Direct tab phrases (exact/short phrases trigger even without explicit "open" word)
  const isShortCommand = t.split(' ').length <= 4;
  const allowMatch = hasOpenIntent || isShortCommand;

  if (allowMatch) {
    if (
      hasAny([
        'open setting',
        'open settings',
        'api setting',
        'api settings',
        'ओपन सेटिंग',
        'सेटिंग्स',
        'सेटिंग',
      ]) ||
      (hasOpenIntent && /\b(setting|settings|account|profile|api key)\b/.test(t)) ||
      t === 'settings'
    ) {
      return {
        type: 'settings',
        reply: isHi ? `सेटिंग्स ${openVerb}।` : 'Opening Settings.',
      };
    }
    if (hasOpenIntent && (/\b(pricing|price|plan|upgrade|ultra|pro)\b/.test(t) || hasAny(['प्राइस', 'अपग्रेड', 'प्लान']))) {
      return {
        type: 'upgrade',
        reply: isHi ? `प्राइसिंग और अपग्रेड ${openVerb}।` : 'Opening Pricing and Upgrade plans.',
      };
    }
    if (
      hasAny([
        'open update',
        'open updates',
        'show updates',
        'show update',
        'ओपन अपडेट',
        'ओपन अपडेट्स',
        'अपडेट्स',
        'अपडेट',
      ]) ||
      (hasOpenIntent && /\b(update|updates|news|changelog)\b/.test(t))
    ) {
      return {
        type: 'navigate',
        tab: 'updates',
        reply: isHi ? `अपडेट्स ${openVerb}।` : 'Opening Updates.',
      };
    }
    if (
      hasAny([
        'open ranking',
        'open rankings',
        'show rankings',
        'show ranking',
        'ओपन रैंकिंग',
        'रैंकिंग्स',
        'रैंकिंग',
      ]) ||
      (hasOpenIntent && /\b(ranking|rankings|leaderboard)\b/.test(t))
    ) {
      return {
        type: 'navigate',
        tab: 'rankings',
        reply: isHi ? `रैंकिंग्स ${openVerb}।` : 'Opening Rankings.',
      };
    }
    if (
      hasAny([
        'prompt studio',
        'open prompt',
        'प्रॉम्प्ट स्टूडियो',
        'ओपन प्रॉम्प्ट',
        'प्रॉम्प्ट',
      ]) ||
      (hasOpenIntent && /\bprompt\b/.test(t))
    ) {
      return {
        type: 'navigate',
        tab: 'prompt-studio',
        reply: isHi ? `प्रॉम्प्ट स्टूडियो ${openVerb}।` : 'Opening Prompt Studio.',
      };
    }
    if (
      hasAny(['safety radar', 'open safety', 'सेफ्टी रडार', 'सेफ्टी', 'रडार']) ||
      (hasOpenIntent && /\b(safety|scam|threat|radar)\b/.test(t)) ||
      t === 'safety'
    ) {
      return {
        type: 'navigate',
        tab: 'safety',
        reply: isHi ? `सेफ्टी रडार ${openVerb}।` : 'Opening Safety Radar.',
      };
    }
    if (
      hasAny(['ideas vault', 'open ideas', 'आइडिया', 'आइडियाज']) ||
      (hasOpenIntent && /\b(idea|ideas|vault)\b/.test(t)) ||
      t === 'ideas'
    ) {
      return {
        type: 'navigate',
        tab: 'ideas-vault',
        reply: isHi ? `आइडियाज वॉल्ट ${openVerb}।` : 'Opening Ideas Vault.',
      };
    }
    if (
      hasAny(['ai iq', 'open quiz', 'क्विज़', 'क्विज']) ||
      (hasOpenIntent && /\b(quiz|iq)\b/.test(t)) ||
      t === 'quiz'
    ) {
      return {
        type: 'navigate',
        tab: 'ai-iq',
        reply: isHi ? `एआई आईक्यू क्विज़ ${openVerb}।` : 'Opening AI IQ Quiz.',
      };
    }
    if (hasAny(['which ai', 'विच एआई']) || (hasOpenIntent && /\bcapabilit/.test(t))) {
      return {
        type: 'navigate',
        tab: 'capabilities',
        reply: isHi ? `विच एआई मैट्रिक्स ${openVerb}।` : 'Opening Which AI.',
      };
    }
    if (hasOpenIntent && (/\b(home|overview|dashboard)\b/.test(t) || hasAny(['होम', 'डैशबोर्ड']))) {
      return {
        type: 'navigate',
        tab: 'overview',
        reply: isHi ? `होम ${openVerb}।` : 'Opening Home.',
      };
    }
    if (hasOpenIntent && /\b(world|breakthrough)\b/.test(t)) {
      return {
        type: 'navigate',
        tab: 'world-now',
        reply: isHi ? `वर्ल्ड नाउ ${openVerb}।` : 'Opening World Now.',
      };
    }
    if (hasOpenIntent && (/\b(free|paid|tool|tools|directory)\b/.test(t) || hasAny(['टूल', 'डायरेक्टरी']))) {
      return {
        type: 'navigate',
        tab: 'free-tools',
        reply: isHi ? `फ्री एंड पेड एआई डायरेक्टरी ${openVerb}।` : 'Opening Free and Paid AI directory.',
      };
    }
    if (hasOpenIntent && (/\b(analytics|charts|graphs)\b/.test(t) || hasAny(['एनालिटिक्स', 'चार्ट']))) {
      return {
        type: 'navigate',
        tab: 'analytics',
        reply: isHi ? `एनालिटिक्स ${openVerb}।` : 'Opening Analytics.',
      };
    }
    if (hasOpenIntent && (/\b(privacy|security)\b/.test(t) || hasAny(['प्राइवेसी', 'सिक्योरिटी']))) {
      return {
        type: 'navigate',
        tab: 'privacy',
        reply: isHi ? `सिक्योरिटी एंड प्राइवेसी ${openVerb}।` : 'Opening Security and Privacy.',
      };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// In-App Knowledge Brain (Searches REAL Models + Tools without any API Key!)
// ---------------------------------------------------------------------------

interface TopicDef {
  label: string;
  queryRegex: RegExp;
  keywords: string[];
}

const TOPIC_DEFS: TopicDef[] = [
  {
    label: 'video editing and generation',
    queryRegex: /\b(video|editing|edit|reel|reels|short|shorts|clip|clipping|youtube|वीडियो|एडिटिंग)\b/i,
    keywords: ['video', 'edit', 'clip', 'reel', 'shorts', 'youtube', 'cinema', 'runway', 'kling', 'sora', 'veo', 'capcut', 'opus'],
  },
  {
    label: 'coding and app building',
    queryRegex: /\b(code|coding|program|programming|developer|dev|website|app|bug|debug|python|javascript|कोडिंग|वेबसाइट|ऐप)\b/i,
    keywords: ['coding', 'code', 'ide', 'agent', 'developer', 'web', 'cursor', 'copilot', 'windsurf', 'claude', 'antigravity'],
  },
  {
    label: 'image generation and design',
    queryRegex: /\b(image|photo|picture|logo|art|design|thumbnail|poster|graphic|इमेज|फोटो|लोगो|डिज़ाइन)\b/i,
    keywords: ['image', 'design', 'logo', 'art', 'flux', 'midjourney', 'ideogram', 'canva', 'recraft', 'firefly'],
  },
  {
    label: 'audio, voice and music',
    queryRegex: /\b(audio|voice|music|song|podcast|sound|tts|speech|ऑडियो|आवाज़|म्यूजिक|गाना)\b/i,
    keywords: ['audio', 'voice', 'music', 'tts', 'speech', 'elevenlabs', 'suno', 'udio', 'whisper', 'podcast'],
  },
  {
    label: 'writing and research',
    queryRegex: /\b(writing|write|blog|research|study|notes|pdf|summary|essay|article|लिखना|रिसर्च|पढ़ाई)\b/i,
    keywords: ['writing', 'research', 'chat', 'search', 'pdf', 'notes', 'perplexity', 'notebooklm', 'claude', 'gemini', 'chatgpt'],
  },
  {
    label: 'presentations, 3D and automation',
    queryRegex: /\b(presentation|ppt|slides?|3d|automation|workflow|agent|प्रेजेंटेशन|ऑटोमेशन)\b/i,
    keywords: ['presentation', 'slides', '3d', 'automation', 'workflow', 'gamma', 'n8n', 'zapier', 'meshy', 'notion'],
  },
  {
    label: 'free and open-source AI',
    queryRegex: /\b(free|open source|local|offline|llama|qwen|ollama|फ्री|ओपन सोर्स)\b/i,
    keywords: ['free', 'open', 'local', 'ollama', 'lm studio', 'huggingface', 'qwen', 'deepseek'],
  },
];

export interface InAppKnowledgeContext {
  models: AIModel[];
  freeTools: FreeTool[];
  topModelSummary: string;
}

export function queryInAppKnowledge(
  rawTranscript: string,
  language: VoiceLanguage,
  ctx: InAppKnowledgeContext,
  gender: VoiceGender = 'female'
): VoiceCommandAction | null {
  const direct = parseDirectNavigationCommand(rawTranscript, language, gender);
  if (direct) return direct;

  const t = rawTranscript.trim().toLowerCase();
  if (!t) return null;
  const isHi = language === 'hinglish';
  const openVerb = gender === 'female' ? 'khol rahi hoon' : 'khol raha hoon';
  const tellVerb = gender === 'female' ? 'bataungi' : 'bataunga';
  const fineAdj = gender === 'female' ? 'bilkul badhiya hoon' : 'bilkul badhiya hoon';

  // Friendly greetings & identity
  if (/\b(hi|hello|hey|namaste|salam|good morning|good evening|good afternoon|नमस्ते|हैलो)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi
        ? 'Namaste! Main AI Pulse Assistant hoon. Kisi bhi topic ke best AI tools, rankings, pricing ya safety ke baare mein poochiye!'
        : 'Hello! I am your AI Pulse Assistant. Ask me for the best AI tools for editing, coding, images, pricing, or live model rankings!',
    };
  }
  if (/\b(kaisa|kaise ho|kaisi ho|how are you|what'?s up|kya haal)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi
        ? `Main ${fineAdj}! Bataiye aaj kis topic ke liye AI tool dhoondhein? Main turant ${tellVerb}.`
        : 'I am doing great! What AI topic or model would you like to check right now?',
    };
  }
  if (/\b(naam|name|who are you|kaun ho)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi
        ? 'Main AI Pulse Assistant hoon — aapka live AI rankings aur online safety partner.'
        : 'I am AI Pulse Assistant, your live AI rankings and online safety companion.',
    };
  }
  if (/\b(thank|thanks|shukriya|dhanyawad|धन्यवाद)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi ? 'Aapka swagat hai! Jab chahein phir pooch lena.' : 'You are welcome! Just speak whenever you need me.',
    };
  }
  if (/\b(help|madad|what can you do|kya kar sakte)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi
        ? 'Mujhse best AI for editing, coding, images, top model rankings, pricing ya safety radar pooch sakte ho.'
        : 'Ask me for best AI for video editing, coding, images, top ranked models, pricing, or say open safety radar.',
    };
  }

  // Pricing & Plans
  if (/\b(price|pricing|cost|kitne|kitna|plan|plans|upgrade|ultra|pro|49|99|paisa|rupee|कीमत|प्लान)\b/.test(t)) {
    return {
      type: 'reply',
      reply: isHi
        ? 'AI Pulse mein teen plans hain: Free zero rupaye, Pro 49 rupaye mahina, aur Ultra 99 rupaye mahina jisme Voice Assistant aur Screen Scam Guard milta hai.'
        : 'AI Pulse offers three plans: Free at zero, Pro at 49 rupees per month, and Ultra at 99 rupees with Voice Assistant and Screen Scam Guard.',
    };
  }

  // Safety / scam navigation
  if (/\b(safety|scam|fake|phishing|fraud|url|link|virus|threat|radar|सेफ्टी|स्कैम)\b/.test(t)) {
    return {
      type: 'navigate',
      tab: 'safety',
      reply: isHi
        ? 'Safety Radar khol diya hai. Yahan koi bhi suspicious link ya GitHub repo check kar sakte ho.'
        : 'Opening Safety Radar where you can scan any suspicious URL or GitHub repo.',
    };
  }

  // Dynamic Topic Lookup across ALL Free & Paid AI Tools + Models
  const matchedTopic = TOPIC_DEFS.find((def) => def.queryRegex.test(t));
  if (matchedTopic) {
    const scoredTools = ctx.freeTools
      .map((tool) => {
        const hay = `${tool.name} ${tool.provider} ${tool.category} ${tool.description} ${tool.tags.join(' ')}`.toLowerCase();
        let score = 0;
        for (const kw of matchedTopic.keywords) {
          if (hay.includes(kw)) score += 2;
        }
        if (tool.isFree) score += 0.5;
        return { tool, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const scoredModels = ctx.models
      .map((m) => {
        const hay = `${m.name} ${m.provider} ${m.family} ${m.bestFor.join(' ')} ${m.strengths.join(' ')} ${m.modalities.join(' ')}`.toLowerCase();
        let score = 0;
        for (const kw of matchedTopic.keywords) {
          if (hay.includes(kw)) score += 2;
        }
        if (matchedTopic.label.includes('coding') && m.codingScore) score += m.codingScore / 40;
        if (m.intelligenceIndex) score += m.intelligenceIndex / 100;
        return { m, score };
      })
      .filter((x) => x.score > 2.2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    const names: string[] = [];
    for (const s of scoredTools) {
      if (!names.includes(s.tool.name)) names.push(s.tool.name);
    }
    for (const s of scoredModels) {
      if (names.length < 3 && !names.includes(s.m.name)) names.push(s.m.name);
    }

    if (names.length > 0) {
      const listText = names.join(', ');
      return {
        type: 'reply',
        reply: isHi
          ? `${matchedTopic.label} ke liye hamare dashboard mein sabse popular options hain: ${listText}.`
          : `For ${matchedTopic.label}, the top options tracked in AI Pulse are ${listText}.`,
      };
    }
  }

  // Exact model or tool name lookup directly inside the dataset
  const cleanedWords = t
    .replace(/\b(tell|me|about|what|is|kya|hai|ka|ke|ki|batao|explain|best|good|for)\b/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  if (cleanedWords.length > 0) {
    const hitModel = ctx.models.find((m) => {
      const mn = `${m.name} ${m.provider}`.toLowerCase();
      return cleanedWords.some((w) => mn.includes(w));
    });
    if (hitModel) {
      const scorePart = hitModel.intelligenceIndex
        ? ` AA score ${hitModel.intelligenceIndex}`
        : hitModel.arenaElo
        ? ` Arena Elo ${hitModel.arenaElo}`
        : '';
      return {
        type: 'reply',
        reply: isHi
          ? `${hitModel.name} by ${hitModel.provider}${scorePart ? `,${scorePart}` : ''}. Best for ${hitModel.bestFor.slice(0, 2).join(' aur ') || 'general AI tasks'}.`
          : `${hitModel.name} by ${hitModel.provider}${scorePart ? ` has${scorePart}` : ''}. Best for ${hitModel.bestFor.slice(0, 2).join(' and ') || 'general AI tasks'}.`,
      };
    }

    const hitTool = ctx.freeTools.find((tool) => {
      const tn = tool.name.toLowerCase();
      return cleanedWords.some((w) => tn.includes(w));
    });
    if (hitTool) {
      const priceWord = hitTool.isFree ? 'free option available' : 'paid plan';
      return {
        type: 'reply',
        reply: `${hitTool.name} by ${hitTool.provider} (${priceWord}). ${hitTool.description}`,
      };
    }
  }

  // General rankings / #1 model question
  if (/\b(top|number one|#1|rank|ranking|rankings|best model|leader|score|रैंकिंग)\b/.test(t)) {
    return {
      type: 'reply',
      reply: ctx.topModelSummary,
    };
  }

  // Ideas / business
  if (/\b(idea|ideas|business|income|earn|startup|vault|paisa kamana)\b/.test(t)) {
    return {
      type: 'navigate',
      tab: 'ideas-vault',
      reply: isHi
        ? `Ideas Vault ${openVerb} jahan practical business aur freelance ideas milenge.`
        : 'Opening Ideas Vault for practical business and creator ideas.',
    };
  }

  // Out-of-scope general question without API key -> warm gender-matched Hinglish guidance + Connect API button
  return {
    type: 'reply',
    reply: getOutOfScopePrompt(gender),
    suggestApi: true,
  };
}
