export type TargetAI =
  | 'universal'
  | 'chatgpt'
  | 'claude'
  | 'gemini'
  | 'coding-agent'
  | 'image-ai';

export interface PromptOptions {
  concise: boolean;
  stepByStep: boolean;
  cleanCode: boolean;
  outputFormat: boolean;
  clarifyFirst: boolean;
  targetAI: TargetAI;
}

export interface GeneratedPromptResult {
  prompt: string;
  translatedIntent: string;
  domain: string;
  role: string;
  estimatedTokens: number;
  engine: 'live-byok' | 'local';
  providerLabel?: string;
  usedModel?: string;
  fallbackNotice?: string;
}

export type ImagePromptFormat = 'universal' | 'midjourney' | 'flux' | 'video';

export interface ImageAnalysisBreakdown {
  subject: string;
  artStyle: string;
  lighting: string;
  composition: string;
  cameraAngle: string;
  mood: string;
  palette: string[]; // Hex codes
  aspectRatio: string;
  dimensions: string;
  brightnessLabel: string;
  contrastLabel: string;
  temperatureLabel: string;
  saturationLabel: string;
  negativePrompt: string;
  finalPrompt: string;
  engine: 'live-byok' | 'local';
  providerLabel?: string;
  usedModel?: string;
  fallbackNotice?: string;
}

export interface PromptHistoryItem {
  id: string;
  mode: 'text' | 'image';
  sourceLabel: string;
  prompt: string;
  domain: string;
  engine: 'live-byok' | 'local';
  createdAt: string;
}

// Curated Hinglish + Devanagari Hindi -> English translation map
// Ordered longest-first at runtime so multi-word phrases replace accurately.
const PHRASE_TRANSLATIONS: Array<[RegExp, string]> = [
  [/मुझे/g, 'I want'],
  [/मेरे\s*लिए/g, 'for me'],
  [/के\s*लिए/g, 'for'],
  [/एक\s*अच्छा\s*सा?/g, 'a well-crafted'],
  [/एक\s*अच्छा/g, 'a great'],
  [/एक\s*बेहतरीन/g, 'an excellent'],
  [/अच्छा/g, 'good'],
  [/अच्छी/g, 'good'],
  [/बनाओ/g, 'create'],
  [/बनाना\s*है/g, 'need to build'],
  [/लिखो/g, 'write'],
  [/लिखने/g, 'writing'],
  [/करो/g, 'do'],
  [/समझाओ/g, 'explain'],
  [/आसान\s*भाषा\s*में/g, 'in simple language'],
  [/हिंदी\s*में/g, 'in Hindi'],
  [/प्रॉम्प्ट/g, 'prompt'],
  [/कोड/g, 'code'],
  [/वेबसाइट/g, 'website'],
  [/इमेज/g, 'image'],
  [/वीडियो/g, 'video'],
  [/फोटो/g, 'photo'],
  [/और/g, 'and'],
  [/पर/g, 'on'],
  [/का/g, 'of'],
  [/की/g, 'of'],
  [/के/g, 'of'],
  [/एक/g, 'a'],
  [/में/g, 'in'],
  [/है/g, 'is'],
  [/mujhe/gi, 'I want'],
  [/mere liye/gi, 'for me'],
  [/ke liye/gi, 'for'],
  [/chahiye/gi, 'I need'],
  [/ek accha sa|ek acha sa|ek accha|ek acha|ek badhiya|ek best/gi, 'a strong'],
  [/banao|bana do|bana ke do|banane ka|banane ke liye/gi, 'create'],
  [/likho|likh do|likhne/gi, 'write'],
  [/samjhao|samjha do/gi, 'explain'],
  [/batao|bata do/gi, 'tell me'],
  [/karna hai|karni hai|karne ke liye/gi, 'need to'],
  [/kaise kare|kaise banau|kaise banaye/gi, 'how to build'],
  [/aasan bhasha mein|simple bhasha mein/gi, 'in simple language'],
  [/apni|apna|apne/gi, 'my'],
  [/meri|mera|mere/gi, 'my'],
  [/bahut/gi, 'very'],
  [/aur/gi, 'and'],
  [/ya/gi, 'or'],
  [/par/gi, 'on'],
  [/mein|me\b/gi, 'in'],
  [/thoda/gi, 'a bit'],
  [/zyada|jyada/gi, 'more'],
  [/saaf|suthra/gi, 'clean'],
  [/chhota|short/gi, 'concise'],
  [/acchi|accha|acha|badhiya/gi, 'high-quality'],
  [/bhasha/gi, 'language'],
  [/tarike se/gi, 'way'],
  [/bilkul/gi, 'completely'],
  [/nayi|naya/gi, 'new'],
  [/kaam/gi, 'task'],
  [/madad/gi, 'help'],
  [/sudhar|improve/gi, 'improve'],
  [/theek karo|sahi karo/gi, 'fix'],
  [/dekh kar/gi, 'based on'],
  [/nikal kar/gi, 'extract from'],
  [/ka\b/gi, 'of'],
  [/ki\b/gi, 'of'],
  [/ke\b/gi, 'of'],
  [/ek\b/gi, 'a'],
  [/ko\b/gi, 'to'],
  [/se\b/gi, 'from'],
  [/hai\b/gi, ''],
  [/ho\b/gi, ''],
  [/do\b/gi, ''],
  [/please|plz/gi, ''],
];

export function translateHinglishIntent(raw: string): string {
  let text = raw.trim();
  for (const [pattern, replacement] of PHRASE_TRANSLATIONS) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  text = text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^(I want|I need)\s+(for me\s+)?/i, '')
    .trim();

  if (!text) return raw.trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface DomainSpec {
  domain: string;
  role: string;
  coreRequirements: string[];
  formatHint: string;
}

function detectDomain(rawText: string, options: PromptOptions): DomainSpec {
  const t = rawText.toLowerCase();

  if (options.cleanCode || /code|कोड|coding|program|python|javascript|typescript|react|api|sql|bug|debug|function|script|github|refactor|node|java|cpp|html|css/.test(t)) {
    return {
      domain: 'Software Engineering / Coding',
      role: 'Senior Staff Software Engineer and Code Architect',
      coreRequirements: [
        'Write production-ready, bug-free, idiomatic code with clear typing and input validation.',
        'Handle edge cases, errors, and empty states gracefully without unnecessary abstractions.',
        'Keep changes minimal, readable, and easy to maintain.',
        'Explain key architectural decisions briefly and note any trade-offs or assumptions.',
      ],
      formatHint: 'Present the solution in clean fenced code blocks followed by concise usage notes and a quick verification example.',
    };
  }

  if (/website|वेबसाइट|landing page|dashboard|ui|ux|design|frontend|portfolio|app builder/.test(t)) {
    return {
      domain: 'UI / Web Design & Development',
      role: 'Principal Product Designer & Frontend Engineer',
      coreRequirements: [
        'Design a responsive, accessible, modern layout with strong visual hierarchy and balanced spacing.',
        'Maintain crisp color contrast, consistent typography, and polished hover/focus states.',
        'Keep navigation intuitive across desktop, tablet, and mobile viewports.',
      ],
      formatHint: 'Deliver layout structure, color/type tokens, and clean component code ready to drop in.',
    };
  }

  if (options.targetAI === 'image-ai' || /image|इमेज|photo|फोटो|midjourney|flux|poster|logo|cinematic|render|portrait|cyberpunk|wallpaper|illustration|art/.test(t)) {
    return {
      domain: 'Image Generation & Art Direction',
      role: 'Master Art Director & Visual Prompt Engineer',
      coreRequirements: [
        'Specify subject details, textures, pose/action, and foreground/background layering.',
        'Define lighting direction, color palette, mood, art medium, and camera lens/framing.',
        'Include crisp quality descriptors while avoiding contradictory styles or cluttered buzzwords.',
      ],
      formatHint: 'Output a single ready-to-paste visual generation prompt plus recommended aspect ratio and negative cues.',
    };
  }

  if (/video|वीडियो|shorts|reels|youtube|tiktok|script|thumbnail|clip|podcast/.test(t)) {
    return {
      domain: 'Video Content & Creator Strategy',
      role: 'Viral Short-Form Video Producer & Scriptwriter',
      coreRequirements: [
        'Open with an irresistible 2-second hook that stops the scroll immediately.',
        'Keep pacing tight with visual B-roll/cut suggestions, on-screen text cues, and a clear CTA.',
        'Match the tone to high-retention YouTube Shorts / Reels audiences.',
      ],
      formatHint: 'Structure with Hook, Timestamped Body Beats, Visual/Caption Cues, Thumbnail Idea, and Closing CTA.',
    };
  }

  if (/resume|cv|interview|ats|job|cover letter|career|linkedin/.test(t)) {
    return {
      domain: 'Career & Resume Optimization',
      role: 'Executive Career Coach & Technical Recruiter',
      coreRequirements: [
        'Optimize phrasing for ATS keyword parsing while keeping prose natural and compelling.',
        'Rewrite bullet points using strong action verbs and quantified impact (metrics, percentages, scope).',
        'Eliminate fluff, repetition, and generic clichés.',
      ],
      formatHint: 'Present before/after rewritten bullets, missing high-value keywords, and a concise summary.',
    };
  }

  if (/pdf|summarize|summary|notes|research|paper|study|book|document|explain|समझाओ/.test(t)) {
    return {
      domain: 'Research, Learning & Summarization',
      role: 'Expert Research Analyst & Clear Technical Educator',
      coreRequirements: [
        'Extract the core thesis, key takeaways, evidence, and actionable insights without losing accuracy.',
        'Flag any gaps, ambiguities, or claims that need verification.',
        'Keep explanations crisp, jargon-free, and structured for rapid comprehension.',
      ],
      formatHint: 'Organize into Executive Summary, Key Bullet Points, Simple Analogies/Examples, and Action Items.',
    };
  }

  if (/seo|blog|marketing|ad|copy|email|sales|social|caption|post/.test(t)) {
    return {
      domain: 'Marketing, Copywriting & SEO',
      role: 'Conversion Copywriter & SEO Strategist',
      coreRequirements: [
        'Focus on reader pain points, clear benefits, and a persuasive call-to-action.',
        'Integrate target search keywords naturally with scannable headings and concise sentences.',
        'Avoid robotic filler phrases and keep the brand voice authentic.',
      ],
      formatHint: 'Deliver headline options, main copy with H2/H3 structure, meta description, and CTA variations.',
    };
  }

  return {
    domain: 'General High-Impact Prompting',
    role: 'Principal AI Specialist & Strategic Problem Solver',
    coreRequirements: [
      'Prioritize accuracy, clarity, and practical usefulness over filler.',
      'State any assumptions explicitly and avoid inventing unverified facts.',
      'Tailor depth and examples directly to the user’s stated goal.',
    ],
    formatHint: 'Use clear Markdown headings, concise bullet points, and a direct final recommendation.',
  };
}

export function estimateTokens(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words * 1.35));
}

export function generateLocalPrompt(rawInput: string, options: PromptOptions): GeneratedPromptResult {
  const cleanedRaw = rawInput.trim();
  const translated = translateHinglishIntent(cleanedRaw);
  const spec = detectDomain(cleanedRaw, options);

  // Image AI target gets a focused art-direction prompt format
  if (options.targetAI === 'image-ai') {
    const styleLine = options.concise
      ? `${translated}, highly detailed, dramatic natural lighting, sharp focus, balanced composition, photorealistic, 8k`
      : [
          `Subject & Scene: ${translated}.`,
          `Art Style: Crisp, cohesive high-craft aesthetic tailored to the scene (photorealistic or stylized illustration — specify clearly).`,
          `Lighting: Directional cinematic key light with soft fill, realistic shadows, subtle atmospheric depth.`,
          `Composition & Camera: Intentional rule-of-thirds framing, natural depth of field, 35mm–50mm lens feel, tack-sharp focal subject.`,
          `Color & Mood: Harmonious color palette with rich dynamic range and authentic texture details.`,
          options.stepByStep ? `Refinement Pass: First establish core composition & lighting, then polish textures, reflections, and micro-details.` : '',
          `Avoid: blurry artifacts, distorted anatomy, extra limbs, watermarks, cluttered background, oversaturated plastic look.`,
          `Recommended Flags: --ar 16:9 (landscape) or --ar 9:16 (vertical Reels/Shorts) | --stylize 150`,
        ]
          .filter(Boolean)
          .join('\n');

    return {
      prompt: styleLine,
      translatedIntent: translated,
      domain: spec.domain,
      role: spec.role,
      estimatedTokens: estimateTokens(styleLine),
      engine: 'local',
    };
  }

  const reqs = [...spec.coreRequirements];
  if (options.cleanCode && !spec.domain.includes('Coding')) {
    reqs.push('Focus on clean, modular, strictly typed code with clear naming, error handling, and zero dead boilerplate.');
  } else if (options.cleanCode) {
    reqs.push('Enforce strict separation of concerns, descriptive naming, minimal nesting, and runnable tests/examples.');
  }
  if (options.stepByStep) {
    reqs.push('Work through the problem step-by-step: analyze requirements, plan the approach, execute carefully, then review and refine.');
  }
  if (options.clarifyFirst) {
    reqs.push('Before writing the full answer, ask up to 3 brief clarifying questions if critical context is missing.');
  }

  // Concise mode produces a crisp, punchy single-block prompt
  if (options.concise) {
    const parts = [
      `Act as a ${spec.role}.`,
      `Task: ${translated}.`,
      options.cleanCode ? 'Prioritize clean, modular, well-typed, bug-free code with edge cases handled.' : '',
      options.stepByStep ? 'Think and respond step-by-step.' : '',
      options.clarifyFirst ? 'Ask concise clarifying questions first if anything key is missing.' : '',
      options.outputFormat ? spec.formatHint : 'Be concise, accurate, and directly actionable with zero fluff.',
    ].filter(Boolean);
    const prompt = parts.join(' ');
    return {
      prompt,
      translatedIntent: translated,
      domain: spec.domain,
      role: spec.role,
      estimatedTokens: estimateTokens(prompt),
      engine: 'local',
    };
  }

  // Claude target prefers XML section tags; others use crisp Markdown headers
  if (options.targetAI === 'claude') {
    const sections = [
      `<role>\nYou are a ${spec.role}.\n</role>`,
      `<objective>\n${translated}\n</objective>`,
      `<original_context>\n"${cleanedRaw}"\n</original_context>`,
      `<requirements>\n${reqs.map((r) => `- ${r}`).join('\n')}\n</requirements>`,
    ];
    if (options.stepByStep) {
      sections.push(
        `<workflow>\n1. Clarify the exact goal, constraints, and inputs.\n2. Outline a structured plan before producing the final output.\n3. Deliver the complete solution clearly.\n4. Self-review for accuracy, edge cases, and clarity.\n</workflow>`
      );
    }
    if (options.outputFormat) {
      sections.push(`<output_format>\n${spec.formatHint}\n</output_format>`);
    }
    const prompt = sections.join('\n\n');
    return {
      prompt,
      translatedIntent: translated,
      domain: spec.domain,
      role: spec.role,
      estimatedTokens: estimateTokens(prompt),
      engine: 'local',
    };
  }

  // Universal / ChatGPT / Gemini / Coding Agent Markdown structure
  const blocks = [
    `# Role\nAct as a ${spec.role}.`,
    `# Objective\n${translated}\n*(Original request: "${cleanedRaw}")*`,
    `# Requirements\n${reqs.map((r) => `- ${r}`).join('\n')}`,
  ];

  if (options.targetAI === 'coding-agent') {
    blocks.push(
      `# Execution Rules\n- Inspect existing repository conventions, types, and helpers before editing.\n- Make the smallest clean change that fully solves the task.\n- Run build/lint/tests to verify your change before finishing and summarize exact files touched.`
    );
  }

  if (options.stepByStep) {
    blocks.push(
      `# Step-by-Step Instructions\n1. Break down the core goal, constraints, and edge cases.\n2. Propose a concise plan or architecture.\n3. Implement/write the full solution carefully.\n4. Verify output quality and highlight any trade-offs or next steps.`
    );
  }

  if (options.outputFormat) {
    blocks.push(`# Output Format\n${spec.formatHint}`);
  }

  const prompt = blocks.join('\n\n');
  return {
    prompt,
    translatedIntent: translated,
    domain: spec.domain,
    role: spec.role,
    estimatedTokens: estimateTokens(prompt),
    engine: 'local',
  };
}

export const PROMPT_EXAMPLES = [
  { label: 'Coding prompt (Hinglish)', text: 'mujhe code likhne ke लिए एक अच्छा prompt बनाओ' },
  { label: 'YouTube Shorts script', text: 'ek viral youtube shorts script aur thumbnail idea chahiye AI tools topic par' },
  { label: 'Modern website UI', text: 'mujhe apni startup website ke liye modern dark mode landing page design prompt do' },
  { label: 'ATS Resume upgrade', text: 'meri resume ko ATS friendly aur professional banane ka prompt likho' },
  { label: 'Image / Cyberpunk scene', text: 'cinematic cyberpunk rainy street image banane ka prompt with neon lighting' },
  { label: 'PDF Summary (Hinglish)', text: 'ek 10-page PDF notes ko aasan bhasha mein summarize karne ka prompt banao' },
];
