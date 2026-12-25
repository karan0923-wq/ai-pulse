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
  language: 'english', // Friendly confident Indian English by default
  gender: 'female',
  spokenSafetyAlerts: true,
};

export const OUT_OF_SCOPE_API_PROMPT =
  'Iske liye aapko apni Gemini ya Groq API key connect karni hogi — ek baar key daal dijiye, phir kuchh bhi poochiye main turant jawab dunga!';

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
// Clear Indian English (en-IN) First Voice Picker
// ---------------------------------------------------------------------------

const FEMALE_HINT =
  /heera|kalpana|swara|neerja|priya|veena|lekha|meera|zira|samantha|aria|google english \(india\)|google हिन्दी|google hindi|google uk english female|tessa|moira|karen|hazel|susan|jenny|sonia|natasha|libby|female|woman/i;

const MALE_HINT =
  /ravi|hemant|madhur|prabhat|rishi|david|mark|google uk english male|daniel|george|james|ryan|guy|andrew|brian|eric|alex|oliver|thomas|paul|male|man/i;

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

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  language: VoiceLanguage,
  gender: VoiceGender
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const isEnIn = (v: SpeechSynthesisVoice) => v.lang.toLowerCase() === 'en-in';
  const isHiIn = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith('hi');
  const isEnNatural = (v: SpeechSynthesisVoice) => {
    const l = v.lang.toLowerCase();
    return l.startsWith('en-gb') || l.startsWith('en-us') || l.startsWith('en');
  };

  const genderMatches = (v: SpeechSynthesisVoice) => {
    const name = v.name;
    if (gender === 'male') {
      return MALE_HINT.test(name) && !/female|woman/i.test(name);
    }
    return FEMALE_HINT.test(name) && !/\bmale\b|\bman\b/i.test(name);
  };

  // Priority 1: Microsoft Heera / Ravi / Google English (India) matching gender
  const enInGender = voices.filter((v) => isEnIn(v) && genderMatches(v));
  if (enInGender.length > 0) return enInGender[0];

  // Priority 2: If Hinglish selected, check hi-IN matching gender
  if (language === 'hinglish') {
    const hiGender = voices.filter((v) => isHiIn(v) && genderMatches(v));
    if (hiGender.length > 0) return hiGender[0];
  }

  // Priority 3: Any en-IN voice (clear Indian English accent)
  const anyEnIn = voices.filter((v) => isEnIn(v));
  if (anyEnIn.length > 0 && gender === 'female') return anyEnIn[0];

  // Priority 4: Clear en-GB / en-US voice matching requested gender
  const enGender = voices.filter((v) => isEnNatural(v) && genderMatches(v));
  if (enGender.length > 0) return enGender[0];

  // Priority 5: Any voice matching requested gender
  const anyGender = voices.filter((v) => genderMatches(v));
  if (anyGender.length > 0) return anyGender[0];

  // Priority 6: Fallback locale
  const enAny = voices.filter((v) => isEnNatural(v));
  if (enAny.length > 0) return enAny[0];

  return voices[0] ?? null;
}

export function getSelectedVoiceLabel(language: VoiceLanguage, gender: VoiceGender): string {
  const voices = ensureVoicesLoaded();
  const chosen = pickBestVoice(voices, language, gender);
  return chosen
    ? `${chosen.name} (${chosen.lang})`
    : `${gender === 'male' ? 'Male' : 'Female'} Indian English fallback`;
}

export function speakText(
  text: string,
  options: { language: VoiceLanguage; gender: VoiceGender; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voices = ensureVoicesLoaded();
    const chosen = pickBestVoice(voices, options.language, options.gender);

    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = options.language === 'hinglish' ? 'en-IN' : 'en-IN';
    }

    // Warm, confident, natural tuning
    utter.rate = 0.98;
    utter.pitch = options.gender === 'male' ? 0.9 : 1.02;

    if (options.onEnd) {
      let fired = false;
      const done = () => {
        if (fired) return;
        fired = true;
        options.onEnd?.();
      };
      utter.onend = done;
      utter.onerror = done;
      // Safety net in case a browser swallows onend
      const estMs = Math.min(18_000, Math.max(2500, text.length * 85));
      window.setTimeout(done, estMs);
    }
    window.speechSynthesis.speak(utter);
  } catch {
    options.onEnd?.();
  }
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
        | 'capabilities'
        | 'analytics';
      reply: string;
    }
  | { type: 'screen-share-on'; reply: string }
  | { type: 'screen-share-off'; reply: string }
  | { type: 'upgrade'; reply: string }
  | { type: 'reply'; reply: string; suggestApi?: boolean }
  | { type: 'stop'; reply: string };

export function parseDirectNavigationCommand(
  rawTranscript: string,
  language: VoiceLanguage
): VoiceCommandAction | null {
  const t = rawTranscript.trim().toLowerCase();
  if (!t) return null;
  const isHi = language === 'hinglish';

  if (/\b(screen share|scam guard|screen guard|स्क्रीन शेयर)\b/.test(t) && /\b(band|stop|off|roko|close|बंद)\b/.test(t)) {
    return {
      type: 'screen-share-off',
      reply: isHi ? 'Screen Share Guard band kar diya hai.' : 'Screen Share Guard stopped.',
    };
  }
  if (/\b(screen share|scam guard|screen guard|स्क्रीन शेयर)\b/.test(t) && /\b(on|start|chalu|karo|open|kholo|शुरू|चालू)\b/.test(t)) {
    return {
      type: 'screen-share-on',
      reply: isHi
        ? 'Screen Share Guard shuru karne ke liye apni screen select kijiye.'
        : 'Please pick a screen or tab to start Screen Share Guard.',
    };
  }
  if (/\b(band karo|stop listening|chup|mute|close mic|mic band|चुप|बंद करो)\b/.test(t)) {
    return {
      type: 'stop',
      reply: isHi ? 'Theek hai, main pause ho raha hoon.' : 'Alright, pausing the microphone.',
    };
  }

  const wantsOpen = /\b(kholo|open|show|dikhao|chalo|jao|go to|le chalo|launch|खोलो|दिखाओ)\b/.test(t);
  if (wantsOpen) {
    if (/\b(pricing|price|plan|upgrade|ultra|pro|प्राइस|अपग्रेड)\b/.test(t)) {
      return {
        type: 'upgrade',
        reply: isHi ? 'Pricing aur Upgrade plans khol raha hoon.' : 'Opening Pricing and Upgrade plans.',
      };
    }
    if (/\b(ranking|rankings|leaderboard|रैंकिंग)\b/.test(t)) {
      return { type: 'navigate', tab: 'rankings', reply: isHi ? 'Rankings khol raha hoon.' : 'Opening Rankings.' };
    }
    if (/\b(safety|scam|threat|radar|सेफ्टी|रडार)\b/.test(t)) {
      return { type: 'navigate', tab: 'safety', reply: isHi ? 'Safety Radar khol raha hoon.' : 'Opening Safety Radar.' };
    }
    if (/\b(prompt|प्रॉम्प्ट)\b/.test(t)) {
      return { type: 'navigate', tab: 'prompt-studio', reply: isHi ? 'Prompt Studio khol raha hoon.' : 'Opening Prompt Studio.' };
    }
    if (/\b(idea|ideas|vault|आइडिया)\b/.test(t)) {
      return { type: 'navigate', tab: 'ideas-vault', reply: isHi ? 'Ideas Vault khol raha hoon.' : 'Opening Ideas Vault.' };
    }
    if (/\b(home|overview|dashboard|होम)\b/.test(t)) {
      return { type: 'navigate', tab: 'overview', reply: isHi ? 'Home khol raha hoon.' : 'Opening Home.' };
    }
    if (/\b(update|updates|news|changelog|अपडेट)\b/.test(t)) {
      return { type: 'navigate', tab: 'updates', reply: isHi ? 'Updates feed khol raha hoon.' : 'Opening Updates.' };
    }
    if (/\b(world|breakthrough)\b/.test(t)) {
      return { type: 'navigate', tab: 'world-now', reply: isHi ? 'World Now radar khol raha hoon.' : 'Opening World Now.' };
    }
    if (/\b(free|paid|tool|tools|directory|टूल)\b/.test(t)) {
      return { type: 'navigate', tab: 'free-tools', reply: isHi ? 'Free and Paid AI directory khol raha hoon.' : 'Opening Free and Paid AI directory.' };
    }
    if (/\b(quiz|iq|क्विज़)\b/.test(t)) {
      return { type: 'navigate', tab: 'ai-iq', reply: isHi ? 'AI IQ Quiz khol raha hoon.' : 'Opening AI IQ Quiz.' };
    }
    if (/\b(which ai|capabilit)\b/.test(t)) {
      return { type: 'navigate', tab: 'capabilities', reply: isHi ? 'Which AI matrix khol raha hoon.' : 'Opening Which AI.' };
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
  ctx: InAppKnowledgeContext
): VoiceCommandAction | null {
  const direct = parseDirectNavigationCommand(rawTranscript, language);
  if (direct) return direct;

  const t = rawTranscript.trim().toLowerCase();
  if (!t) return null;
  const isHi = language === 'hinglish';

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
        ? 'Main bilkul badhiya hoon! Bataiye aaj kis topic ke liye AI tool dhoondhein?'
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
        ? 'Ideas Vault khol raha hoon jahan practical business aur freelance ideas milenge.'
        : 'Opening Ideas Vault for practical business and creator ideas.',
    };
  }

  // Out-of-scope general question without API key -> warm exact Hinglish guidance + Connect API button
  return {
    type: 'reply',
    reply: OUT_OF_SCOPE_API_PROMPT,
    suggestApi: true,
  };
}
