export interface CuratedInsightEntry {
  id: string;
  match: RegExp;
  coreCapabilities: string[];
  hiddenUses: string[];
  limitations: string[];
  bestFor?: string[];
  pricingReality?: string;
}

/**
 * Curated, model- and tool-specific capability guides.
 * Order matters: more specific apps/models come before broad lab/provider matches.
 */
export const CURATED_MANUAL_INSIGHTS: CuratedInsightEntry[] = [
  // --- CODING & AGENTIC IDEs ---
  {
    id: 'google-antigravity',
    match: /\bantigravity\b/i,
    coreCapabilities: [
      'Plans and executes multi-file edits across frontend, backend, and config files autonomously inside one workspace.',
      'Runs terminal builds, reads compiler/runtime errors, and iterates on fixes until the project compiles cleanly.',
      'Generates, wires, and refactors full-stack UI components with live browser QA previews.',
      'Integrates Gemini models alongside agent workflows, artifacts, and project-wide codebase search.',
    ],
    hiddenUses: [
      'Hand it a messy existing project with zero tests and ask it to audit security bugs, dead code, and accessibility gaps in one sweep.',
      'Have it convert design screenshots or rough Hinglish product notes directly into a working, responsive React + Tailwind prototype.',
      'Ask it to migrate legacy configs (e.g., broken build scripts or strict TypeScript upgrades) while verifying every step via terminal checks.',
    ],
    limitations: [
      'Free tier enforces recurring usage limits and rate caps during heavy multi-file autonomous sessions.',
      'Autonomous terminal/code edits still require human review before deploying to production or handling sensitive secrets.',
    ],
    bestFor: ['Developers', 'Founders & Indie Hackers', 'Students Building Projects'],
  },
  {
    id: 'claude-code',
    match: /\bclaude\s*code\b/i,
    coreCapabilities: [
      'Operates directly inside your terminal across local git repos, reading diffs, running test suites, and editing files.',
      'Performs disciplined, minimal-diff architectural refactors across large multi-package codebases.',
      'Automates PR summaries, commit messages, debugging loops, and shell scripting safely.',
    ],
    hiddenUses: [
      'Point it at a failing CI log dump and let it trace the root cause across git history and propose the exact regression test.',
      'Use it to write migration codemods across dozens of files with zero manual regex guessing.',
      'Generate internal CLI tools and release-note scripts straight from your existing repo conventions.',
    ],
    limitations: [
      'Requires API billing or a qualifying Claude subscription — not a permanently free unlimited tool.',
      'Heavy autonomous loops consume output tokens quickly on massive repositories.',
    ],
    bestFor: ['Software Engineers', 'DevOps Teams', 'Open-Source Maintainers'],
  },
  {
    id: 'cursor',
    match: /\bcursor\b/i,
    coreCapabilities: [
      'AI-native VS Code fork with fast multi-line tab autocomplete that predicts your next edit across lines.',
      'Composer/Agent mode edits multiple files simultaneously using full codebase indexing.',
      'Lets you switch between frontier models (Claude, GPT, Gemini) inside one editor.',
    ],
    hiddenUses: [
      'Feed it a `.cursorrules` style guide so every teammate gets identical coding style, naming, and folder patterns automatically.',
      'Select a confusing legacy function and ask for an interactive diagram explanation plus unit tests covering edge cases.',
      'Draft database migrations and matching TypeScript interfaces simultaneously from plain English specs.',
    ],
    limitations: [
      'Free Hobby tier has strict monthly fast-request caps; serious daily use requires a paid plan.',
      'Can introduce subtle cross-file regressions if you accept multi-file agent diffs without running tests.',
    ],
    bestFor: ['Developers', 'Startup Teams', 'Full-Stack Builders'],
  },
  {
    id: 'windsurf',
    match: /\bwindsurf\b/i,
    coreCapabilities: [
      'Agentic IDE powered by Cascade flow awareness that tracks your recent edits, terminal output, and open tabs.',
      'Autonomously runs shell commands, installs packages, and resolves lint/type errors in place.',
      'Clean visual diff previews for reviewing multi-file edits before accepting.',
    ],
    hiddenUses: [
      'Pick up an unfamiliar open-source repo and ask Cascade to map the request lifecycle from UI button to database query.',
      'Use it to pair-debug tricky CSS layout overflows and responsive breakpoints in minutes.',
      'Turn repetitive boilerplate CRUD endpoints into reusable templates matched to your repo style.',
    ],
    limitations: [
      'Pro quotas are credit-based and can burn quickly during long agentic debugging loops.',
      'Less battle-tested plugin compatibility than stock VS Code on niche enterprise extensions.',
    ],
    bestFor: ['Developers', 'Prototypers', 'Technical Founders'],
  },
  {
    id: 'github-copilot',
    match: /github\s*copilot|copilot\s*workspace/i,
    coreCapabilities: [
      'Native inline autocomplete and chat inside VS Code, JetBrains, Neovim, and GitHub.com.',
      'Generates unit tests, docstrings, pull-request descriptions, and inline review comments directly in GitHub.',
      'Supports multi-model selection inside Copilot Chat for coding and debugging.',
    ],
    hiddenUses: [
      'Use Copilot CLI (`gh copilot explain`) to decode cryptic `git`, `docker`, or `ffmpeg` one-liners without leaving the terminal.',
      'Ask it directly inside a PR diff to flag security smells, N+1 queries, or missing null checks.',
      'Draft GitHub Actions YAML workflows matched to your repository stack automatically.',
    ],
    limitations: [
      'Free tier caps monthly completions and chat messages; enterprise governance requires paid seats.',
      'Inline suggestions can occasionally hallucinate deprecated library methods on fast-moving frameworks.',
    ],
    bestFor: ['Developers', 'Enterprise Teams', 'Students (Free via GitHub Edu)'],
  },
  {
    id: 'v0-bolt-lovable',
    match: /\bv0\b|\bbolt\.new\b|\blovable\b|\breplit\b/i,
    coreCapabilities: [
      'Turns natural-language prompts or screenshots into live, deployed full-stack web apps in the browser.',
      'Handles React/Tailwind UI scaffolding, interactive state, and preview hosting with zero local setup.',
      'Supports iterative visual tweaks through follow-up conversational prompts.',
    ],
    hiddenUses: [
      'Build live clickable client demos during a sales call instead of static slide mockups.',
      'Turn a spreadsheet workflow into an instant internal web dashboard with charts and filters.',
      'Export the generated component code into your production repository to skip blank-page CSS setup.',
    ],
    limitations: [
      'Credit-based free tiers run out fast during multi-iteration debugging or backend tweaks.',
      'Generated apps often need manual hardening for auth, RLS security, and edge-case error handling before public launch.',
    ],
    bestFor: ['Founders', 'Product Designers', 'No-Code & Low-Code Builders'],
  },

  // --- FRONTIER LABS & ASSISTANTS ---
  {
    id: 'qwen',
    match: /\bqwen\b|alibaba\s*qwen/i,
    coreCapabilities: [
      'Delivers strong open-weight math, coding, and reasoning models across compact to frontier parameter sizes.',
      'Handles 100+ languages and regional dialects accurately for translation, extraction, and multilingual chat.',
      'Offers vision-language (VL) and dedicated coder variants with permissive Apache 2.0 weights on many releases.',
      'Excels at structured JSON/schema output and tool calling on self-hosted stacks.',
    ],
    hiddenUses: [
      'Run lightweight open-weight Qwen MoE models locally on low-VRAM laptops via Ollama/LM Studio for completely offline work.',
      'Extract clean, typed JSON from messy multilingual invoices, WhatsApp exports, or regional-language PDFs without paid APIs.',
      'Power private local coding autocomplete and batch data-cleaning pipelines with zero per-token cloud cost.',
    ],
    limitations: [
      'Smaller quantized local builds trade off deep nuance on ambiguous creative writing or massive multi-hop reasoning.',
      'Hosted web interfaces vary by region, and flagship cloud APIs require separate billing outside free tiers.',
    ],
    bestFor: ['Developers', 'Self-Hosters & Privacy Teams', 'Multilingual Businesses'],
  },
  {
    id: 'chatgpt-openai',
    match: /\bchatgpt\b|\bopenai\b|\bgpt-\d|\bo\d[\s-]/i,
    coreCapabilities: [
      'All-in-one assistant spanning frontier reasoning, live web search, code execution, image generation, and file analysis.',
      'Built-in Python/Data Analysis sandbox reads CSV/Excel files, plots charts, and cleans datasets end-to-end.',
      'Custom GPTs, Projects, and memory let you package repeatable instructions, brand voice, and reference files.',
      'Low-latency Voice Mode enables hands-free conversation, translation, and real-time tutoring.',
    ],
    hiddenUses: [
      'Turn on Voice Mode as a patient language tutor or mock technical interviewer that interrupts, quizzes, and scores your answers live.',
      'Upload raw Excel exports and ask it to run cohort calculations, spot anomalies, and hand back a cleaned downloadable `.xlsx` or chart.',
      'Build a dedicated Custom GPT loaded with your SOPs or study syllabus so every new chat follows the exact same format automatically.',
    ],
    limitations: [
      'Best reasoning models, Deep Research, and Sora video quotas are gated behind Plus/Pro subscriptions.',
      'Can sound overly confident on niche recent facts — always verify citations and numbers.',
    ],
    bestFor: ['Everyday Users', 'Businesses & Analysts', 'Students & Developers'],
  },
  {
    id: 'claude-anthropic',
    match: /\bclaude\b|\banthropic\b/i,
    coreCapabilities: [
      'Excels at clean full-file coding refactors, architectural debugging, and complex multi-step reasoning.',
      'Renders interactive Artifacts (live React apps, SVGs, HTML pages, and Mermaid diagrams) side-by-side in chat.',
      'Produces natural, nuanced long-form writing with strong adherence to tone, style, and formatting constraints.',
      'Processes dense PDFs, legal contracts, and long documents with careful citation fidelity.',
    ],
    hiddenUses: [
      'Paste a tangled 500-line module and ask for a minimal-diff refactor that preserves behavior while eliminating hidden race conditions.',
      'Use Artifacts to prototype interactive calculators, flashcards, or SVG diagrams and tweak them visually before copying the code.',
      'Upload two contract versions side by side and ask for a plain-English redline summary of subtle liability shifts.',
    ],
    limitations: [
      'Does not include native text-to-video or photorealistic image generation inside standard chat.',
      'Free tier message limits tighten quickly during peak hours on long-context chats.',
    ],
    bestFor: ['Developers', 'Writers & Editors', 'Researchers & Legal/Ops Teams'],
  },
  {
    id: 'gemini-google',
    match: /\bgemini\b|\bgoogle\s*deepmind\b|\bgemma\b/i,
    coreCapabilities: [
      'Massive long-context windows (up to 1M–2M tokens) capable of digesting entire codebases, books, or hour-long videos in one prompt.',
      'Native multimodal understanding across text, images, scanned PDFs, raw audio clips, and video frames.',
      'Deep Google Workspace integration across Gmail, Docs, Drive, YouTube, and Calendar.',
      'Fast, low-cost Flash/Lite tiers ideal for high-volume extraction, translation, and BYOK browser apps.',
    ],
    hiddenUses: [
      'Upload a long screen-recording or lecture video and ask it for exact timestamps where specific bugs or concepts appear.',
      'Drop an entire repo or dozens of research papers into Google AI Studio at once to cross-check contradictions across files.',
      'Summarize noisy YouTube links, Gmail threads, and Drive PDFs together into one structured action list.',
    ],
    limitations: [
      'Free API tier applies per-minute/per-day rate limits (`429`) that can interrupt rapid chained workflows.',
      'Aggressive safety filters occasionally refuse benign edge-case creative or security-testing prompts.',
    ],
    bestFor: ['Students & Researchers', 'Google Workspace Users', 'Developers & Builders'],
  },
  {
    id: 'notebooklm',
    match: /\bnotebooklm\b/i,
    coreCapabilities: [
      'Source-grounded research notebook that answers strictly from your uploaded PDFs, docs, URLs, and YouTube links.',
      'Provides clickable inline citations jumping directly to the exact passage in your source documents.',
      'Generates natural two-host Audio Overviews (podcast-style discussions), study guides, FAQs, and timelines.',
    ],
    hiddenUses: [
      'Load exam syllabi or technical RFCs and turn them into a commute-friendly podcast episode you can interrupt with follow-up questions.',
      'Upload competitor pitch decks and interview transcripts to build a grounded comparison matrix with zero outside hallucinations.',
      'Create onboarding kits for new teammates where every answer cites the actual company handbook.',
    ],
    limitations: [
      'Intentionally avoids pulling unverified outside web knowledge unless you add sources explicitly.',
      'Not designed for writing codebases or generating images/video assets.',
    ],
    bestFor: ['Students', 'Researchers', 'Analysts & Writers'],
  },
  {
    id: 'perplexity',
    match: /\bperplexity\b/i,
    coreCapabilities: [
      'Real-time AI answer engine that searches the live web and synthesizes structured answers with inline source citations.',
      'Deep Research mode runs dozens of chained queries to compile comprehensive, cited reports.',
      'Focus modes let you scope searches to academic papers, Reddit discussions, YouTube, or financial filings.',
    ],
    hiddenUses: [
      'Compare software pricing, changelog updates, or product reviews across 20+ live pages in seconds before buying.',
      'Use Academic mode to rapidly map literature gaps and pull exact DOI/paper links for thesis research.',
      'Track breaking tech, regulatory, or market events with follow-up verification threads.',
    ],
    limitations: [
      'Source quality depends on what ranks online — always click through citations for high-stakes medical, legal, or financial decisions.',
      'Pro search limits and top frontier model selectors are capped on the free tier.',
    ],
    bestFor: ['Researchers', 'Journalists', 'Founders & Shoppers'],
  },
  {
    id: 'deepseek',
    match: /\bdeepseek\b/i,
    coreCapabilities: [
      'Delivers frontier-class math, logic, and coding reasoning at a fraction of typical proprietary API prices.',
      'Releases open-weight MoE and distilled reasoning checkpoints suitable for local and cloud self-hosting.',
      'Exposes transparent step-by-step thinking traces so you can inspect how it derived an answer.',
    ],
    hiddenUses: [
      'Batch-run complex code reviews, competitive programming proofs, or SQL optimizations at ultra-low token cost.',
      'Read its chain-of-thought trace to learn *why* a math proof or algorithm works rather than just copying the final answer.',
      'Deploy smaller distilled checkpoints locally for air-gapped reasoning tasks.',
    ],
    limitations: [
      'Public web chat can experience peak-hour slowdowns or temporary unavailability.',
      'Avoid sending regulated/sensitive corporate data to hosted endpoints without reviewing data-residency policies.',
    ],
    bestFor: ['Developers', 'Math & CS Students', 'Budget-Conscious API Builders'],
  },
  {
    id: 'grok-xai',
    match: /\bgrok\b|\bxai\b/i,
    coreCapabilities: [
      'Real-time conversational assistant with direct access to live web results and breaking discussions on X.',
      'Strong reasoning, coding, and witty/less-filtered conversational writing capabilities.',
      'Integrated image generation and multi-step DeepSearch synthesis.',
    ],
    hiddenUses: [
      'Gauge instant live public sentiment, outage reports, or launch reactions within minutes of an event happening.',
      'Cross-verify breaking news claims against primary eyewitness threads instead of waiting for recap blogs.',
      'Brainstorm edgy marketing hooks or satirical commentary without overly stiff phrasing.',
    ],
    limitations: [
      'Social media posts can amplify rumors and sarcasm — always double-check factual claims against official sources.',
      'Higher usage quotas require an X Premium or SuperGrok subscription.',
    ],
    bestFor: ['News Trackers', 'Creators & Marketers', 'Developers'],
  },
  {
    id: 'meta-llama-muse',
    match: /\bmeta\b|\bllama\b|\bmuse\b/i,
    coreCapabilities: [
      'Industry-standard open-weights model ecosystem running everywhere from laptops and phones to enterprise GPUs.',
      'Fast, low-cost inference across Groq, Together, Fireworks, OpenRouter, and local runners.',
      'Strong instruction following, summarization, multilingual chat, and vision variants.',
    ],
    hiddenUses: [
      'Pair lightweight Llama/Muse models with ultra-fast inference (300+ tok/s) for real-time voice agents and instant UI autocomplete.',
      'Fine-tune open weights on your own niche domain data without paying recurring frontier API taxes.',
      'Run smaller E-series/8B checkpoints directly offline on consumer laptops for zero-latency note triage.',
    ],
    limitations: [
      'Open community license includes specific commercial clauses for massive platforms.',
      'Compact variants trail frontier flagship models on deep multi-file reasoning or hard research synthesis.',
    ],
    bestFor: ['Open-Source Developers', 'Startups', 'Privacy-Focused Users'],
  },
  {
    id: 'mistral',
    match: /\bmistral\b|\ble\s*chat\b|\bcodestral\b/i,
    coreCapabilities: [
      'High-speed European AI models covering Le Chat, Codestral coding specialists, and open-weight Apache releases.',
      'Strong multilingual European-language fluency plus snappy web search and document OCR.',
      'Built-in fill-in-the-middle (FIM) coding completion ideal for IDE extensions.',
    ],
    hiddenUses: [
      'Use Mistral OCR / Pixtral to convert messy scanned PDFs, tables, and academic layouts directly into clean Markdown.',
      'Hook Codestral into open-source IDE tools (like Cline or Continue) for ultra-fast local-feeling autocomplete.',
      'Satisfy EU data-residency requirements with self-hostable open-weight models.',
    ],
    limitations: [
      'Smaller ecosystem of third-party plugins compared with ChatGPT or Claude.',
      'Top reasoning tasks can still lag the very highest frontier reasoning specialists.',
    ],
    bestFor: ['EU Businesses', 'Developers', 'Document OCR Workflows'],
  },
  {
    id: 'kimi-moonshot',
    match: /\bkimi\b|\bmoonshot\b/i,
    coreCapabilities: [
      'Purpose-built for ultra-long document reading, multi-file synthesis, and heavy reasoning workloads.',
      'Strong bilingual English/Chinese comprehension across financial, legal, and technical papers.',
      'Competitive coding and step-by-step agentic tool calling via API.',
    ],
    hiddenUses: [
      'Feed entire annual reports, tender documents, or 50+ PDFs at once to surface subtle footnotes and risk clauses.',
      'Cross-translate technical documentation accurately between Chinese and English while preserving jargon.',
      'Convert sprawling meeting transcripts into structured project timelines and action matrices.',
    ],
    limitations: [
      'Check regional data-residency rules before uploading confidential enterprise documents.',
      'Smaller third-party western SaaS integration catalog than OpenAI or Google.',
    ],
    bestFor: ['Researchers', 'Analysts', 'Bilingual Teams'],
  },
  {
    id: 'cohere-nova-phi-nvidia-minimax-zhipu-yi',
    match: /\bcohere\b|\bcommand\b|\bnova\b|\bphi-?\d|\bnemotron\b|\bminimax\b|\bglm\b|\bzhipu\b|\byi-\d|\b01\.ai\b/i,
    coreCapabilities: [
      'Enterprise- and developer-focused model family tuned for reliable RAG, structured tool calling, and predictable cost.',
      'Supports specialized deployments across cloud APIs, edge/laptop hardware, or open-weight hosting.',
      'Strong benchmark-to-price ratio for high-volume classification, summarization, and agent routing.',
    ],
    hiddenUses: [
      'Use smaller specialist models as a fast router layer — letting them handle 80% of simple tasks and escalating only hard queries to pricey frontier models.',
      'Power grounded enterprise knowledge bases with citation-friendly retrieval and strict JSON schemas.',
      'Self-host lightweight edge checkpoints (like Phi/Nemotron variants) inside local developer pipelines.',
    ],
    limitations: [
      'Less polished consumer chat UI/app ecosystem than mainstream assistants like ChatGPT, Claude, or Gemini.',
      'Multimodal creative features (video/music) are typically limited or separate from core text models.',
    ],
    bestFor: ['Developers', 'Enterprise Architects', 'Cost-Optimizing Teams'],
  },

  // --- VIDEO GENERATION & CLIPPING ---
  {
    id: 'video-generators',
    match: /\bsora\b|\bveo\b|\brunway\b|\bkling\b|\bhailuo\b|\bpika\b|\bluma\b/i,
    coreCapabilities: [
      'Generates cinematic text-to-video and image-to-video clips with realistic lighting, motion, and camera control.',
      'Supports start/end frame transitions, camera pan/zoom cues, and rapid visual prototyping.',
      'Eliminates costly stock-footage hunts for B-roll, hooks, and concept trailers.',
    ],
    hiddenUses: [
      'Feed a single static product photo to animate sleek hero-banner loops for landing pages and ad creatives.',
      'Storyboard an entire commercial or music video in 20 minutes before committing real shoot budget.',
      'Generate custom atmospheric background loops for YouTube intros, reels, and live streams.',
    ],
    limitations: [
      'High-resolution/watermark-free generation consumes paid credits quickly; free tiers are strictly capped or trial-only.',
      'Complex physics, rapid hand motion, and tiny readable text can still glitch across frames.',
    ],
    bestFor: ['Video Creators', 'Filmmakers', 'Performance Marketers'],
  },
  {
    id: 'video-clipping',
    match: /\bopus\s*clip\b|\bklap\b|\bvizard\b|\bsubmagic\b|\bquso\b|\bvidyo\.ai\b|\bmunch\b/i,
    coreCapabilities: [
      'Turns long YouTube videos, podcasts, or webinars into vertical 9:16 Shorts/Reels automatically.',
      'Detects viral hooks, tracks active speakers with auto-reframing, and burns animated captions.',
      'Generates AI virality scores, titles, and social descriptions ready for scheduling.',
    ],
    hiddenUses: [
      'Paste a competitor or niche interview URL to study which hook patterns and caption pacing score highest.',
      'Batch-produce a full month of LinkedIn, TikTok, and YouTube Shorts content from a single 60-minute founder call.',
      'Extract clean timestamped highlight summaries for newsletters and show notes automatically.',
    ],
    limitations: [
      'Free tiers enforce monthly minute caps, watermarks, or expire exported files after a short window.',
      'Manual trim tweaks are still needed for punchy comedic timing or multi-person crosstalk.',
    ],
    bestFor: ['Podcasters', 'YouTubers', 'Social Media Managers'],
  },
  {
    id: 'heygen-descript-capcut',
    match: /\bheygen\b|\bdescript\b|\bcapcut\b|\binvideo\b/i,
    coreCapabilities: [
      'Streamlines talking-head editing, AI avatars, text-based video trimming, lip-sync translation, and social captions.',
      'Removes filler words ("um", "uh"), silences, and retakes with a single click.',
      'Produces localized multilingual versions of training or marketing videos rapidly.',
    ],
    hiddenUses: [
      'Edit an entire video interview by deleting sentences inside the text transcript like a Google Doc.',
      'Translate product explainers into Hindi, Spanish, or French while preserving natural voice tone and lip sync.',
      'Rescue awkward webcam recordings with Studio Sound cleanup and auto eye-contact correction.',
    ],
    limitations: [
      'Export limits, watermarks, and avatar minutes quickly push regular creators onto paid plans.',
      'Over-processed avatar videos can still trigger viewer skepticism if not clearly labeled or subtly styled.',
    ],
    bestFor: ['Course Creators', 'Educators', 'Marketing Teams'],
  },

  // --- IMAGE & DESIGN ---
  {
    id: 'image-generators',
    match: /\bmidjourney\b|\bflux\b|\bideogram\b|\brecraft\b|\bleonardo\b|\bfirefly\b|\bwhisk\b|\bimagen\b/i,
    coreCapabilities: [
      'Produces studio-grade illustrations, photorealistic scenes, logos, posters, and brand mockups from text prompts.',
      'Supports style references, aspect-ratio controls, inpainting edits, and character/palette consistency.',
      'Typography-specialized engines (Ideogram/Recraft) render crisp, spell-accurate text directly inside graphics.',
    ],
    hiddenUses: [
      'Generate crisp seamless textures, icon sets, and SVG-friendly brand marks for UI mockups in seconds.',
      'Upload a rough napkin sketch as an image reference to iterate through 10 lighting and material directions before hiring a shoot.',
      'Create high-CTR YouTube thumbnail concepts with bold framing and negative space ready for text overlays.',
    ],
    limitations: [
      'Paid plans or tight daily credit quotas apply for fast generation, commercial privacy, and upscaling.',
      'Exact client brand guidelines and pixel-perfect UI layouts still require final polish in Figma/Photoshop.',
    ],
    bestFor: ['Designers', 'YouTubers & Creators', 'E-Commerce & Ad Teams'],
  },
  {
    id: 'canva',
    match: /\bcanva\b/i,
    coreCapabilities: [
      'Drag-and-drop design suite enhanced with Magic Studio (text-to-image, Magic Eraser, background removal, and resizing).',
      'Thousands of ready-made templates for decks, reels, posters, resumes, and social carousels.',
      'One-click brand kit locks colors, fonts, and logos across team assets.',
    ],
    hiddenUses: [
      'Resize one winning Instagram carousel automatically into LinkedIn PDF slides, YouTube thumbnails, and print flyers in seconds.',
      'Use Magic Grab to lift a product out of a flattened photo and reposition it freely over a new scene.',
      'Bulk-create 50 personalized certificates or quote cards from a single CSV spreadsheet.',
    ],
    limitations: [
      'Best AI tools (Magic Switch, Brand Kit, high-res exports, premium stock) require Canva Pro.',
      'Complex vector illustration and custom typography controls remain simpler than Illustrator or Figma.',
    ],
    bestFor: ['Marketers', 'Students', 'Small Business Owners'],
  },

  // --- AUDIO, VOICE & MUSIC ---
  {
    id: 'audio-voice-music',
    match: /\belevenlabs\b|\bsuno\b|\budio\b|\bmurf\b|\badobe\s*podcast\b|\bkrisp\b|\bwhisper\b/i,
    coreCapabilities: [
      'Creates hyper-realistic AI voiceovers, expressive narration, original songs with vocals, or crystal-clear transcription.',
      'Offers voice cloning, emotion/pacing sliders, noise cancellation, and studio speech enhancement.',
      'Speeds up podcasting, reels dubbing, audiobooks, and multilingual voice localization.',
    ],
    hiddenUses: [
      'Turn boring dry blog posts or PDFs into engaging narrated audio briefs for hands-free listening.',
      'Rescue echoey phone recordings using AI Enhance Speech so they sound like a treated podcast mic.',
      'Prototype custom jingles, hook stingers, and royalty-free background music matched to your video tempo.',
    ],
    limitations: [
      'Character/generation credits deplete quickly on long audiobooks or multiple music re-rolls.',
      'Always follow consent and copyright rules — never clone another person’s voice without explicit permission.',
    ],
    bestFor: ['Podcasters', 'Video Editors', 'Musicians & Educators'],
  },

  // --- LOCAL & OPEN-SOURCE INFRASTRUCTURE ---
  {
    id: 'local-runners',
    match: /\bollama\b|\blm\s*studio\b|\bcomfyui\b|\bopen\s*webui\b|\bhugging\s*face\b/i,
    coreCapabilities: [
      'Runs open-weight LLMs, vision models, and diffusion pipelines locally on your own CPU/GPU hardware.',
      'Provides full data privacy with zero cloud uploads, no monthly subscriptions, and offline availability.',
      'Connects directly to OpenAI-compatible local APIs, custom workflows, and community fine-tunes.',
    ],
    hiddenUses: [
      'Build an offline private assistant over tax documents, medical notes, or proprietary code that can never touch third-party clouds.',
      'Use ComfyUI node graphs to chain upscalers, ControlNet poses, and face/style consistency reproducibly.',
      'Benchmark multiple quantized models head-to-head on your laptop before committing to paid cloud hosting.',
    ],
    limitations: [
      'Model speed and max size depend heavily on your laptop VRAM/RAM — huge frontier models still require serious GPUs.',
      'Initial setup, driver updates, and model downloads take more technical patience than browser apps.',
    ],
    bestFor: ['Privacy-First Users', 'Open-Source Developers', 'AI Tinkerers'],
  },

  // --- AUTOMATION & PRODUCTIVITY ---
  {
    id: 'automation-productivity',
    match: /\bn8n\b|\bzapier\b|\bmake\.com\b|\bnotion\s*ai\b|\bgamma\b|\btome\b|\bgrammarly\b|\bdeepl\b|\bwolfram\b/i,
    coreCapabilities: [
      'Automates multi-step workflows, connects APIs/webhooks, polishes writing, builds slide decks, or solves symbolic math.',
      'Eliminates repetitive copy-paste chores between email, Slack, spreadsheets, CRMs, and AI models.',
      'Delivers repeatable templates for teams who want consistent speed without building custom apps from scratch.',
    ],
    hiddenUses: [
      'Chain an RSS feed → AI summarizer → Telegram/Slack digest so you receive only the updates that actually matter each morning.',
      'Convert raw bullet notes directly into an interactive presentation deck in Gamma in under 2 minutes.',
      'Use DeepL + tone controls to preserve idiomatic nuance across business emails in 30+ languages.',
    ],
    limitations: [
      'Complex multi-branch automations can burn task/operation credits quickly on hosted SaaS tiers.',
      'Always add error alerts and test with dummy records before automating customer-facing messages or billing.',
    ],
    bestFor: ['Founders', 'Operations Teams', 'Creators & Students'],
  },
];
