export type QuizDifficulty = 'Beginner' | 'Intermediate' | 'Frontier';

export type QuizCategory =
  | 'Autonomous Agents'
  | 'Video & Voice AI'
  | 'Coding & Science'
  | 'AI Safety & Real World'
  | 'Frontier Models & Concepts';

export interface QuizQuestion {
  id: string;
  difficulty: QuizDifficulty;
  category: QuizCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export const AI_QUIZ_BANK: QuizQuestion[] = [
  // --- BEGINNER (16) ---
  {
    id: 'q-b-1',
    difficulty: 'Beginner',
    category: 'Frontier Models & Concepts',
    question: 'What does "LLM" stand for in modern AI?',
    options: ['Large Language Model', 'Local Learning Machine', 'Live Logic Module', 'Low Latency Memory'],
    correctIndex: 0,
    explanation: 'LLM stands for Large Language Model — AI trained on massive text data to understand and generate language.',
  },
  {
    id: 'q-b-2',
    difficulty: 'Beginner',
    category: 'Frontier Models & Concepts',
    question: 'What is a "hallucination" in an AI chatbot?',
    options: ['When AI gets slower', 'When AI confidently makes up false facts', 'When AI runs offline', 'When AI uses images'],
    correctIndex: 1,
    explanation: 'Hallucinations happen when a model predicts plausible-sounding words that are factually wrong or invented.',
  },
  {
    id: 'q-b-3',
    difficulty: 'Beginner',
    category: 'AI Safety & Real World',
    question: 'Which domain is the real, official website for ChatGPT?',
    options: ['chatgbt.com', 'chatgpt-free-pro.xyz', 'chatgpt.com', 'openai-download.net'],
    correctIndex: 2,
    explanation: 'Always check letter-by-letter: chatgpt.com is official, while swaps like chatgbt.com are phishing lookalikes.',
  },
  {
    id: 'q-b-4',
    difficulty: 'Beginner',
    category: 'Video & Voice AI',
    question: 'What can modern tools like OpusClip or Vizard do with a long YouTube video?',
    options: ['Only compress the MP4 file', 'Automatically cut vertical Shorts/Reels with captions', 'Boost YouTube Wi-Fi speed', 'Remove copyright laws'],
    correctIndex: 1,
    explanation: 'AI clipping tools detect strong hooks, reframe speakers to 9:16, and burn captions automatically.',
  },
  {
    id: 'q-b-5',
    difficulty: 'Beginner',
    category: 'AI Safety & Real World',
    question: 'Is a "ChatGPT Pro Cracked APK" download safe to install on Android?',
    options: ['Yes, if it is under 50 MB', 'Yes, cloud AI can be cracked offline', 'No — it is almost certainly malware or spyware', 'Only on weekends'],
    correctIndex: 2,
    explanation: 'Cloud AI runs on vendor servers, so "cracked" APKs cannot unlock paid tiers and frequently hide trojans.',
  },
  {
    id: 'q-b-6',
    difficulty: 'Beginner',
    category: 'Frontier Models & Concepts',
    question: 'Which company created the Claude family of AI assistants?',
    options: ['OpenAI', 'Anthropic', 'Meta', 'DeepSeek'],
    correctIndex: 1,
    explanation: 'Claude is developed by Anthropic, known for strong coding, writing, and safety research.',
  },
  {
    id: 'q-b-7',
    difficulty: 'Beginner',
    category: 'Coding & Science',
    question: 'What does "Open-Weights" or "Open Source AI" allow developers to do?',
    options: ['Download and run models on their own hardware', 'Pay double API fees', 'Never use electricity', 'Block all browsers'],
    correctIndex: 0,
    explanation: 'Open-weights models (like Llama, Qwen, or Gemma) can be downloaded and run privately on compatible computers.',
  },
  {
    id: 'q-b-8',
    difficulty: 'Beginner',
    category: 'Video & Voice AI',
    question: 'Which AI tool is especially famous for generating original songs with vocals from text prompts?',
    options: ['Suno', 'Grammarly', 'Wolfram Alpha', 'n8n'],
    correctIndex: 0,
    explanation: 'Suno (alongside Udio) generates full music tracks with lyrics, instruments, and vocals from short prompts.',
  },
  {
    id: 'q-b-9',
    difficulty: 'Beginner',
    category: 'AI Safety & Real World',
    question: 'What does "BYOK" stand for in privacy-first AI apps like AI Pulse?',
    options: ['Backup Your Old Keyboard', 'Bring Your Own Key', 'Build Your Own Kernel', 'Browse Your Own Kit'],
    correctIndex: 1,
    explanation: 'BYOK means you enter your own API key directly in your browser so no central server stores or sees it.',
  },
  {
    id: 'q-b-10',
    difficulty: 'Beginner',
    category: 'Coding & Science',
    question: 'What does a "context window" describe in an AI model?',
    options: ['The size of your monitor', 'How much text/data the AI can consider at once', 'How many emojis it knows', 'Your browser zoom level'],
    correctIndex: 1,
    explanation: 'A larger context window lets the AI read whole books, long transcripts, or multi-file codebases in one prompt.',
  },
  {
    id: 'q-b-11',
    difficulty: 'Beginner',
    category: 'AI Safety & Real World',
    question: 'Why should you NEVER enter passwords on an unencrypted "http://" login page?',
    options: ['Colors look duller', 'Data travels in plaintext without encryption', 'It disables dark mode', 'It deletes bookmarks'],
    correctIndex: 1,
    explanation: 'HTTPS encrypts traffic between your browser and the site; plain HTTP exposes credentials on the network.',
  },
  {
    id: 'q-b-12',
    difficulty: 'Beginner',
    category: 'Frontier Models & Concepts',
    question: 'Which company makes the Gemini AI models?',
    options: ['Apple', 'Google DeepMind', 'Amazon', 'NVIDIA'],
    correctIndex: 1,
    explanation: 'Gemini is built by Google DeepMind and integrates natively across Google Workspace, Android, and Search.',
  },
  {
    id: 'q-b-13',
    difficulty: 'Beginner',
    category: 'Autonomous Agents',
    question: 'What separates an "AI Agent" from a basic chatbot?',
    options: ['Agents only reply in one word', 'Agents can plan steps and use tools to act', 'Agents cannot read English', 'Agents never use software'],
    correctIndex: 1,
    explanation: 'Unlike single-reply chatbots, agents plan sequences, call APIs/tools, edit files, and verify results.',
  },
  {
    id: 'q-b-14',
    difficulty: 'Beginner',
    category: 'Video & Voice AI',
    question: 'What does "multimodal AI" mean?',
    options: ['Runs only on Linux', 'Understands/generates multiple formats like text, images, audio & video', 'Only works in English', 'Requires 3 monitors'],
    correctIndex: 1,
    explanation: 'Multimodal models process and reason across combinations of text, images, audio, documents, and video.',
  },
  {
    id: 'q-b-15',
    difficulty: 'Beginner',
    category: 'Coding & Science',
    question: 'Which popular tool lets you run open-weight LLMs locally offline on your laptop with simple commands?',
    options: ['Ollama', 'Submagic', 'Midjourney', 'Remove.bg'],
    correctIndex: 0,
    explanation: 'Ollama packages open-weight models like Llama, Qwen, and Gemma for effortless local offline execution.',
  },
  {
    id: 'q-b-16',
    difficulty: 'Beginner',
    category: 'AI Safety & Real World',
    question: 'What is a "token" in AI pricing?',
    options: ['A physical USB stick', 'A chunk of text (~3/4 of an English word on average)', 'A monthly subscription fee', 'A password reset code'],
    correctIndex: 1,
    explanation: 'Models split text into sub-word tokens; APIs usually bill per 1 million input and output tokens.',
  },

  // --- INTERMEDIATE (16) ---
  {
    id: 'q-i-1',
    difficulty: 'Intermediate',
    category: 'Frontier Models & Concepts',
    question: 'What does "MoE" (Mixture of Experts) help modern AI models achieve?',
    options: ['Disable all parameters permanently', 'Activate only a small subset of parameters per token for faster, cheaper inference', 'Store passwords in plaintext', 'Remove the need for training data'],
    correctIndex: 1,
    explanation: 'MoE routes each token to specialized sub-networks, giving huge model capacity at much lower compute cost.',
  },
  {
    id: 'q-i-2',
    difficulty: 'Intermediate',
    category: 'Coding & Science',
    question: 'What is "RAG" (Retrieval-Augmented Generation)?',
    options: ['Random Answer Guessing', 'Fetching relevant documents first so the AI answers with grounded facts', 'Compressing images into GIFs', 'Deleting model weights'],
    correctIndex: 1,
    explanation: 'RAG retrieves up-to-date passages from your docs or the web and feeds them to the model to reduce hallucinations.',
  },
  {
    id: 'q-i-3',
    difficulty: 'Intermediate',
    category: 'AI Safety & Real World',
    question: 'In the URL "https://openai.com@verify-login.xyz/auth", which domain does your browser actually open?',
    options: ['openai.com', 'verify-login.xyz', 'auth.openai.com', 'Both simultaneously'],
    correctIndex: 1,
    explanation: 'Browsers treat text before "@" as userinfo and navigate to the host right after it — verify-login.xyz.',
  },
  {
    id: 'q-i-4',
    difficulty: 'Intermediate',
    category: 'Coding & Science',
    question: 'What does "TTFT" measure when comparing AI model speed?',
    options: ['Total Tokens From Training', 'Time To First Token (initial response latency)', 'Text To File Transfer', 'Temporary Token Failover Time'],
    correctIndex: 1,
    explanation: 'TTFT measures how long you wait before the very first character of the AI reply begins streaming.',
  },
  {
    id: 'q-i-5',
    difficulty: 'Intermediate',
    category: 'Autonomous Agents',
    question: 'What is "MCP" (Model Context Protocol) used for?',
    options: ['Encrypting Wi-Fi routers', 'Connecting AI models cleanly to external tools, files, and APIs', 'Rendering 3D video games', 'Replacing HTML tags'],
    correctIndex: 1,
    explanation: 'MCP is a standard protocol allowing AI apps and agents to discover and invoke external data sources and tools.',
  },
  {
    id: 'q-i-6',
    difficulty: 'Intermediate',
    category: 'Video & Voice AI',
    question: 'Which NotebookLM feature turns uploaded PDFs and links into an interactive discussion?',
    options: ['Magic Eraser', 'Audio Overviews (two-host AI podcast)', 'Git Rebase', 'Docker Compose'],
    correctIndex: 1,
    explanation: 'NotebookLM grounds answers in your uploaded sources and generates citation-backed Audio Overviews.',
  },
  {
    id: 'q-i-7',
    difficulty: 'Intermediate',
    category: 'AI Safety & Real World',
    question: 'What is a "typosquatting" domain attack?',
    options: ['Using weak Wi-Fi passwords', 'Registering slightly misspelled lookalike domains like "youtobe.com"', 'Posting blurry screenshots', 'Turning off dark mode'],
    correctIndex: 1,
    explanation: 'Typosquats exploit single-letter swaps or extra hyphens to impersonate trusted login pages and steal credentials.',
  },
  {
    id: 'q-i-8',
    difficulty: 'Intermediate',
    category: 'Frontier Models & Concepts',
    question: 'Why do API providers offer "cached input" pricing discounts?',
    options: ['They delete your prompt forever', 'Reusing repeated long system prompts or docs saves GPU recomputation', 'It slows down the model', 'It only works on Fridays'],
    correctIndex: 1,
    explanation: 'Prompt caching stores processed prefixes so repeated context costs far less and responds faster.',
  },
  {
    id: 'q-i-9',
    difficulty: 'Intermediate',
    category: 'Coding & Science',
    question: 'Which tool family excels at building visual node-based AI workflow automations across apps and webhooks?',
    options: ['n8n / Make / Zapier', 'WinRAR', 'Photoshop', 'Notepad'],
    correctIndex: 0,
    explanation: 'Automation platforms like n8n, Zapier, and Make connect APIs, triggers, and AI steps without boilerplate glue code.',
  },
  {
    id: 'q-i-10',
    difficulty: 'Intermediate',
    category: 'AI Safety & Real World',
    question: 'Why does a `429` error happen on free AI API tiers?',
    options: ['Your laptop battery is low', 'You hit the rate limit / quota for requests per minute or day', 'The URL has no images', 'Your monitor resolution is too high'],
    correctIndex: 1,
    explanation: 'HTTP 429 Too Many Requests means the provider temporarily throttled your key — waiting or switching to a backup model helps.',
  },
  {
    id: 'q-i-11',
    difficulty: 'Intermediate',
    category: 'Video & Voice AI',
    question: 'What is a "negative prompt" in image/video generation?',
    options: ['A rude message to the AI', 'Elements/artifacts you tell the model to avoid (e.g., blurry, extra fingers)', 'Deleting the generated image', 'Turning off audio'],
    correctIndex: 1,
    explanation: 'Negative prompts steer diffusion models away from unwanted defects like distortions, text gibberish, or watermarks.',
  },
  {
    id: 'q-i-12',
    difficulty: 'Intermediate',
    category: 'Autonomous Agents',
    question: 'In a Master Prompt, what is the purpose of a "Constraints & Guardrails" section?',
    options: ['Make the prompt longer for fun', 'Explicitly define boundaries, limits, and mistakes the AI must avoid', 'Disable web access always', 'Force emoji use'],
    correctIndex: 1,
    explanation: 'Explicit guardrails prevent bloated replies, hallucinated assumptions, unsafe actions, or off-format output.',
  },
  {
    id: 'q-i-13',
    difficulty: 'Intermediate',
    category: 'AI Safety & Real World',
    question: 'What should you do when checking a suspicious GitHub repo that offers a "free cracked AI .exe"?',
    options: ['Run it as Administrator immediately', 'Inspect repo age, stars, license, issues, and never run untrusted binaries outside a sandbox', 'Share your API key in Issues', 'Disable antivirus first'],
    correctIndex: 1,
    explanation: 'Brand-new, low-star repos linking `.exe`/`.zip` cracks are a prime malware vector — inspect carefully and isolate in sandboxes.',
  },
  {
    id: 'q-i-14',
    difficulty: 'Intermediate',
    category: 'Coding & Science',
    question: 'What makes "Artifacts" in Claude especially useful for developers and designers?',
    options: ['They compress video files', 'They render live interactive UI, HTML, React, and SVG previews right beside chat', 'They remove CSS completely', 'They block JavaScript'],
    correctIndex: 1,
    explanation: 'Artifacts let you inspect and iterate on working visual prototypes directly inside the conversation window.',
  },
  {
    id: 'q-i-15',
    difficulty: 'Intermediate',
    category: 'Frontier Models & Concepts',
    question: 'What does "quantization" (e.g., Q4_K_M) do to an open-weight AI model?',
    options: ['Translates it to Latin', 'Reduces numerical precision so the model fits in much less VRAM/RAM', 'Doubles its cloud cost', 'Removes its coding ability completely'],
    correctIndex: 1,
    explanation: 'Quantization compresses model weights (e.g., 16-bit → 4-bit) so capable LLMs can run locally on consumer laptops.',
  },
  {
    id: 'q-i-16',
    difficulty: 'Intermediate',
    category: 'AI Safety & Real World',
    question: 'What is "punycode" (starting with `xn--`) in phishing security?',
    options: ['A fast Python compiler', 'Encoding for international Unicode domains that can visually spoof real brands', 'A new CSS unit', 'An open-source license'],
    correctIndex: 1,
    explanation: 'Attackers swap visually identical Cyrillic/accented letters into `xn--` domains to imitate trusted websites.',
  },

  // --- FRONTIER / MIND-BLOWING (16) ---
  {
    id: 'q-f-1',
    difficulty: 'Frontier',
    category: 'Autonomous Agents',
    question: 'What is "test-time compute scaling" in frontier reasoning models?',
    options: ['Buying a bigger monitor', 'Spending extra thinking tokens during inference to solve harder problems accurately', 'Skipping training data', 'Running HTML faster'],
    correctIndex: 1,
    explanation: 'Reasoning models improve accuracy dramatically by deliberating, checking steps, and backtracking at answer time.',
  },
  {
    id: 'q-f-2',
    difficulty: 'Frontier',
    category: 'Coding & Science',
    question: 'What does "SWE-bench" evaluate on frontier coding models?',
    options: ['How fast they type CSS colors', 'Resolving real-world GitHub issues across full software repositories with passing tests', 'Generating song lyrics', 'Drawing anime logos'],
    correctIndex: 1,
    explanation: 'SWE-bench tests true software engineering: navigating real codebases, editing multiple files, and passing unit tests.',
  },
  {
    id: 'q-f-3',
    difficulty: 'Frontier',
    category: 'AI Safety & Real World',
    question: 'Why must Owner/Admin role checks NEVER rely solely on frontend JavaScript arrays like `OWNER_EMAILS` in production?',
    options: ['JavaScript cannot compare strings', 'Users can modify client-side code/localStorage — real checks must be enforced server-side (e.g., RLS)', 'CSS hides emails automatically', 'Browsers reject arrays over 1 item'],
    correctIndex: 1,
    explanation: 'Frontend checks are great for UI gating, while true security requires server-side enforcement like Supabase RLS and signed JWTs.',
  },
  {
    id: 'q-f-4',
    difficulty: 'Frontier',
    category: 'Frontier Models & Concepts',
    question: 'What is a "prompt injection" attack against an AI agent?',
    options: ['Giving an AI too much RAM', 'Hidden malicious instructions inside untrusted webpages/docs hijacking the agent’s goals', 'Typo in a variable name', 'Pressing Enter twice'],
    correctIndex: 1,
    explanation: 'When agents browse or read untrusted PDFs/emails, hidden text can try to trick them into leaking data or running unwanted actions.',
  },
  {
    id: 'q-f-5',
    difficulty: 'Frontier',
    category: 'Autonomous Agents',
    question: 'What does "VLA" stand for in cutting-edge robotics models?',
    options: ['Virtual Linux Adapter', 'Vision-Language-Action', 'Video Latency Analyzer', 'Vector Loss Algorithm'],
    correctIndex: 1,
    explanation: 'Vision-Language-Action models connect camera perception and language reasoning directly to physical robot motor commands.',
  },
  {
    id: 'q-f-6',
    difficulty: 'Frontier',
    category: 'Frontier Models & Concepts',
    question: 'Why do leaderboard rankings like Chatbot Arena Elo and AA Intelligence Index sometimes disagree on #1?',
    options: ['One is always broken', 'They measure different things (human chat preference vs. rigorous reasoning/coding evals)', 'They only count logo colors', 'They only test 1 model per year'],
    correctIndex: 1,
    explanation: 'Arena Elo tracks blind human preference votes, while composite indices emphasize hard benchmarks like math, code, and reasoning.',
  },
  {
    id: 'q-f-7',
    difficulty: 'Frontier',
    category: 'AI Safety & Real World',
    question: 'Why is scanning a suspicious URL inside URLScan.io safer than opening it in your own browser?',
    options: ['It makes the site faster', 'It renders the page inside an isolated cloud sandbox so malware/trackers cannot touch your device', 'It deletes the internet', 'It gives free Wi-Fi'],
    correctIndex: 1,
    explanation: 'Cloud sandboxes capture screenshots, redirects, and network calls remotely without exposing your local browser or cookies.',
  },
  {
    id: 'q-f-8',
    difficulty: 'Frontier',
    category: 'Coding & Science',
    question: 'What is "distillation" in frontier model development?',
    options: ['Deleting old Git branches', 'Training a smaller, faster student model to mimic a larger teacher model’s reasoning', 'Converting PNG to SVG', 'Boiling cooling water'],
    correctIndex: 1,
    explanation: 'Distillation transfers capability from huge flagship models into compact models that run far cheaper and faster.',
  },
  {
    id: 'q-f-9',
    difficulty: 'Frontier',
    category: 'Video & Voice AI',
    question: 'What is "latent diffusion" best known for?',
    options: ['Sorting spreadsheets', 'Generating high-resolution images/video by denoising compressed representations', 'Compiling Rust binaries', 'Sending HTTP cookies'],
    correctIndex: 1,
    explanation: 'Latent diffusion works inside a compact latent space rather than raw pixels, cutting compute dramatically for image/video generation.',
  },
  {
    id: 'q-f-10',
    difficulty: 'Frontier',
    category: 'Frontier Models & Concepts',
    question: 'What is "speculative decoding"?',
    options: ['Guessing passwords randomly', 'Using a tiny draft model to propose multiple tokens verified in parallel by a larger model', 'Disabling SSL certificates', 'Running CSS animations'],
    correctIndex: 1,
    explanation: 'Speculative decoding speeds up text generation substantially without changing the large model’s final output quality.',
  },
  {
    id: 'q-f-11',
    difficulty: 'Frontier',
    category: 'Autonomous Agents',
    question: 'In multi-agent workflows, why is a "verifier" or "evaluator" step so valuable?',
    options: ['It wastes tokens only', 'It catches hallucinations, broken code, or missed constraints before outputting to the user', 'It disables tool use', 'It removes formatting'],
    correctIndex: 1,
    explanation: 'Separating generation from verification dramatically improves reliability on complex coding, research, and safety tasks.',
  },
  {
    id: 'q-f-12',
    difficulty: 'Frontier',
    category: 'AI Safety & Real World',
    question: 'Why should AI tools on shared hosting subdomains (e.g., `openai-free-login.vercel.app`) still be checked for brand impersonation?',
    options: ['Vercel owns OpenAI', 'Anyone can deploy custom apps on shared hosting subdomains, so attackers abuse them for phishing', 'Subdomains never use HTTPS', 'Browsers block all `.app` sites'],
    correctIndex: 1,
    explanation: 'Even when the root host (`vercel.app`/`netlify.app`) is legitimate, individual subdomains can be spun up by scammers.',
  },
  {
    id: 'q-f-13',
    difficulty: 'Frontier',
    category: 'Coding & Science',
    question: 'What is "FIM" (Fill-In-the-Middle) training especially important for?',
    options: ['Writing novels only', 'IDE code autocomplete where the cursor sits between existing code above and below', 'Drawing icons', 'Compressing audio'],
    correctIndex: 1,
    explanation: 'FIM lets coding models like Codestral predict exact insertions using both prefix and suffix code context.',
  },
  {
    id: 'q-f-14',
    difficulty: 'Frontier',
    category: 'Frontier Models & Concepts',
    question: 'What does "KV cache" store during LLM inference?',
    options: ['User passwords', 'Previously computed attention keys and values so the model avoids recomputing past tokens', 'Browser bookmarks', 'API billing invoices'],
    correctIndex: 1,
    explanation: 'The KV cache speeds up token-by-token generation dramatically, especially during long conversations.',
  },
  {
    id: 'q-f-15',
    difficulty: 'Frontier',
    category: 'Video & Voice AI',
    question: 'What is "lip-sync neural dubbing" changing for global video creators?',
    options: ['Automatically translates speech AND adjusts mouth movements to match the target language', 'Only adds static subtitles', 'Lowers video resolution', 'Blocks mobile playback'],
    correctIndex: 0,
    explanation: 'Modern dubbing preserves the speaker’s voice identity while syncing lip movements naturally in the translated language.',
  },
  {
    id: 'q-f-16',
    difficulty: 'Frontier',
    category: 'AI Safety & Real World',
    question: 'What does "Row Level Security (RLS)" protect in a Supabase/Postgres backend?',
    options: ['CSS grid spacing', 'Database rows so users can only read/write data they are strictly authorized to access', 'Font smoothing', 'Icon sizes'],
    correctIndex: 1,
    explanation: 'RLS enforces per-user and per-role permissions directly inside Postgres, protecting tables even if frontend code is inspected.',
  },
];

export interface QuizAttemptRecord {
  id: string;
  date: string;
  score: number;
  total: number;
  percent: number;
  levelLabel: string;
  byCategory: Record<string, { correct: number; total: number }>;
  questionIds: string[];
}

export const QUIZ_HISTORY_KEY = 'ai_pulse_quiz_history_v1';

export function pickRandomQuizQuestions(count = 10, avoidIds: string[] = []): QuizQuestion[] {
  const avoidSet = new Set(avoidIds);
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // Prefer fresh questions not in the previous attempt, balanced across difficulty levels
  const pickFrom = (diff: QuizDifficulty, target: number): QuizQuestion[] => {
    const pool = AI_QUIZ_BANK.filter((q) => q.difficulty === diff);
    const fresh = shuffle(pool.filter((q) => !avoidSet.has(q.id)));
    const stale = shuffle(pool.filter((q) => avoidSet.has(q.id)));
    return [...fresh, ...stale].slice(0, target);
  };

  const selected = [
    ...pickFrom('Beginner', 3),
    ...pickFrom('Intermediate', 4),
    ...pickFrom('Frontier', 3),
  ];

  // Guarantee exact requested length and randomize display order
  if (selected.length < count) {
    const used = new Set(selected.map((q) => q.id));
    const extras = shuffle(AI_QUIZ_BANK.filter((q) => !used.has(q.id)));
    selected.push(...extras.slice(0, count - selected.length));
  }

  return shuffle(selected).slice(0, count);
}

export function getAwarenessLevel(percent: number): {
  label: string;
  percentileEstimate: string;
  colorClass: string;
  ringColor: string;
  summary: string;
} {
  if (percent >= 90) {
    return {
      label: 'AI Native',
      percentileEstimate: 'Top 3% (est.)',
      colorClass: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      ringColor: '#10b981',
      summary: 'Sharp command of frontier models, agents, safety habits, and modern AI workflows.',
    };
  }
  if (percent >= 70) {
    return {
      label: 'Top 10% Explorer',
      percentileEstimate: 'Top 10% (est.)',
      colorClass: 'border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300',
      ringColor: '#0ea5e9',
      summary: 'Well ahead of most casual users — review the missed frontier concepts to hit AI Native.',
    };
  }
  if (percent >= 50) {
    return {
      label: 'Tech-Savvy',
      percentileEstimate: 'Top 30% (est.)',
      colorClass: 'border-violet-500/45 bg-violet-500/15 text-violet-700 dark:text-violet-300',
      ringColor: '#8b5cf6',
      summary: 'Solid practical foundation. Explore the World Now Radar and Deep Manuals to close gaps.',
    };
  }
  if (percent >= 30) {
    return {
      label: 'Catching Up',
      percentileEstimate: 'Top 60% (est.)',
      colorClass: 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300',
      ringColor: '#f59e0b',
      summary: 'You know the basics — modern agents, video tools, and safety tricks are worth a quick brush-up.',
    };
  }
  return {
    label: 'Still in 2022',
    percentileEstimate: 'Bottom 25% (est.)',
    colorClass: 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    ringColor: '#f43f5e',
    summary: 'AI moved fast! Browse "Where the World Is Now" and retake with fresh questions to level up.',
  };
}

export function loadQuizHistory(): QuizAttemptRecord[] {
  try {
    const raw = localStorage.getItem(QUIZ_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuizAttempt(record: QuizAttemptRecord): QuizAttemptRecord[] {
  const existing = loadQuizHistory();
  const next = [record, ...existing].slice(0, 15);
  try {
    localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage limits
  }
  return next;
}

export function clearQuizHistory(): void {
  try {
    localStorage.removeItem(QUIZ_HISTORY_KEY);
  } catch {
    // Ignore
  }
}
