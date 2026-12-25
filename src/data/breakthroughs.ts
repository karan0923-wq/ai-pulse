import type { ChangelogUpdate } from '../types/aiPulse';

export type BreakthroughCategory =
  | 'Autonomous Agents'
  | 'Video & Voice AI'
  | 'Coding & Science'
  | 'Robotics & Hardware'
  | 'Real-World Automation';

export type ImpactStage =
  | 'Mainstream Now'
  | 'Early Adopters'
  | 'Breakthrough'
  | 'Coming Soon';

export interface BreakthroughItem {
  id: string;
  title: string;
  category: BreakthroughCategory;
  impact: ImpactStage;
  date: string; // YYYY-MM-DD
  summary: string;
  forNormalPeople: string;
  officialUrl: string;
  sourceLabel: string;
  isLive?: boolean;
}

export const BREAKTHROUGH_CATEGORIES: Array<'All' | BreakthroughCategory> = [
  'All',
  'Autonomous Agents',
  'Video & Voice AI',
  'Coding & Science',
  'Robotics & Hardware',
  'Real-World Automation',
];

export const IMPACT_STAGES: Array<'All' | ImpactStage> = [
  'All',
  'Mainstream Now',
  'Early Adopters',
  'Breakthrough',
  'Coming Soon',
];

export const SEED_BREAKTHROUGHS: BreakthroughItem[] = [
  // Autonomous Agents
  {
    id: 'bt-agents-browser',
    title: 'AI Agents That Click, Scroll & Fill Web Forms',
    category: 'Autonomous Agents',
    impact: 'Early Adopters',
    date: '2026-12-12',
    summary: 'Browser-using agents now navigate websites, read live layouts, click buttons, and finish multi-step chores like researching options or organizing accounts.',
    forNormalPeople: 'Soon you can tell your computer "compare prices and prepare my cart" instead of opening 15 tabs yourself.',
    officialUrl: 'https://openai.com/',
    sourceLabel: 'Industry Snapshot',
  },
  {
    id: 'bt-agents-persistent',
    title: 'Long-Running Multi-Step Coding & Research Agents',
    category: 'Autonomous Agents',
    impact: 'Breakthrough',
    date: '2026-12-11',
    summary: 'Flagship agent loops now plan tasks over hours, run terminal commands, verify their own tests, and recover from errors without constant prompting.',
    forNormalPeople: 'Small teams and solo creators can build working software tools that used to require hiring multiple developers.',
    officialUrl: 'https://antigravity.google/',
    sourceLabel: 'AI Pulse Curated',
  },
  {
    id: 'bt-agents-os',
    title: 'Personal OS-Level Daily Assistants',
    category: 'Autonomous Agents',
    impact: 'Coming Soon',
    date: '2026-12-08',
    summary: 'Upcoming operating-system agents aim to coordinate calendars, emails, reminders, and local files safely across apps with user approval gates.',
    forNormalPeople: 'Your phone and laptop will shift from waiting for taps to proactively handling routine life admin.',
    officialUrl: 'https://ai.google.dev/',
    sourceLabel: 'Roadmap Signal',
  },

  // Video & Voice AI
  {
    id: 'bt-video-cinema',
    title: 'Photorealistic Text- & Image-to-Video With Audio',
    category: 'Video & Voice AI',
    impact: 'Breakthrough',
    date: '2026-12-10',
    summary: 'Modern video models generate coherent multi-second scenes with synchronized sound effects, camera motion, and natural lighting straight from a prompt or frame.',
    forNormalPeople: 'Anyone can turn a rough story idea or product photo into cinematic ad clips without a film crew.',
    officialUrl: 'https://deepmind.google/',
    sourceLabel: 'AI Pulse Curated',
  },
  {
    id: 'bt-voice-realtime',
    title: 'Sub-Second Human-Like Voice Conversations',
    category: 'Video & Voice AI',
    impact: 'Mainstream Now',
    date: '2026-12-05',
    summary: 'Real-time voice models listen for pauses, handle interruptions naturally, detect emotion, and translate languages live during spoken conversations.',
    forNormalPeople: 'You can practice a new language, rehearse an interview, or talk through tough homework like speaking to a patient tutor.',
    officialUrl: 'https://chatgpt.com/',
    sourceLabel: 'Live Adoption',
  },
  {
    id: 'bt-video-repurpose',
    title: 'One-Click Podcast-to-Shorts & Lip-Sync Dubbing',
    category: 'Video & Voice AI',
    impact: 'Mainstream Now',
    date: '2026-12-01',
    summary: 'Creator tools automatically slice long videos into viral vertical clips, add animated captions, clean echoey audio, and dub videos into 20+ languages.',
    forNormalPeople: 'A single creator filming in one language can now reach audiences worldwide with zero editing background.',
    officialUrl: 'https://elevenlabs.io/',
    sourceLabel: 'Creator Ecosystem',
  },

  // Coding & Science
  {
    id: 'bt-code-ide',
    title: 'Full-Stack App Building From Plain Language',
    category: 'Coding & Science',
    impact: 'Mainstream Now',
    date: '2026-12-14',
    summary: 'Agentic IDEs and web builders scaffold UI, wire APIs, catch TypeScript bugs, and preview live websites directly from conversational descriptions.',
    forNormalPeople: 'If you have a clear idea for a website, calculator, or portfolio, you no longer need years of coding first to ship version one.',
    officialUrl: 'https://antigravity.google/',
    sourceLabel: 'Developer Adoption',
  },
  {
    id: 'bt-science-math',
    title: 'PhD-Level Math Proofs & Scientific Literature Synthesis',
    category: 'Coding & Science',
    impact: 'Breakthrough',
    date: '2026-12-09',
    summary: 'Deep reasoning models solve competition-grade math, verify formal proofs, and read hundreds of research papers simultaneously to uncover missed connections.',
    forNormalPeople: 'Breakthroughs in medicines, batteries, and materials can happen much faster because researchers spend less time buried in manual searches.',
    officialUrl: 'https://anthropic.com/',
    sourceLabel: 'Frontier Benchmark',
  },
  {
    id: 'bt-science-bio',
    title: 'AI-Assisted Protein & Drug Candidate Discovery',
    category: 'Coding & Science',
    impact: 'Early Adopters',
    date: '2026-11-28',
    summary: 'Biological foundation models predict molecular structures and simulate interactions in hours instead of months of wet-lab trial and error.',
    forNormalPeople: 'Over the next few years, personalized treatments and rare-disease research become faster and cheaper to explore.',
    officialUrl: 'https://deepmind.google/',
    sourceLabel: 'Research Lab',
  },

  // Robotics & Hardware
  {
    id: 'bt-robotics-vla',
    title: 'General-Purpose Vision-Language-Action Robots',
    category: 'Robotics & Hardware',
    impact: 'Breakthrough',
    date: '2026-12-07',
    summary: 'Modern robots combine cameras and reasoning models to fold clothes, sort unfamiliar objects, and follow spoken commands instead of rigid factory scripts.',
    forNormalPeople: 'Robots are moving out of fenced factory cages toward real warehouses, hospitals, and eventually everyday home chores.',
    officialUrl: 'https://developer.nvidia.com/',
    sourceLabel: 'Hardware Radar',
  },
  {
    id: 'bt-hardware-local',
    title: 'Offline Open-Weight AI Running on Laptops & Phones',
    category: 'Robotics & Hardware',
    impact: 'Mainstream Now',
    date: '2026-12-03',
    summary: 'Efficient small and MoE open-weight models run smoothly on consumer NPUs and laptops with zero internet connection and zero monthly fees.',
    forNormalPeople: 'Private notes, photos, and documents can get smart AI help without ever leaving your own device.',
    officialUrl: 'https://ollama.com/',
    sourceLabel: 'Open Ecosystem',
  },
  {
    id: 'bt-robotics-home',
    title: 'Affordable Domestic Humanoid & Helper Robots',
    category: 'Robotics & Hardware',
    impact: 'Coming Soon',
    date: '2026-11-25',
    summary: 'Hardware makers are testing battery-powered helper bots for laundry, tidying, and elder-care assistance, though reliability and safety rules still mature.',
    forNormalPeople: 'True general-purpose home robots are not mainstream yet, but early pilot units are arriving faster than most people expect.',
    officialUrl: 'https://x.ai/',
    sourceLabel: 'Industry Watch',
  },

  // Real-World Automation
  {
    id: 'bt-auto-workflows',
    title: 'No-Code AI Workflows Connecting Apps Automatically',
    category: 'Real-World Automation',
    impact: 'Mainstream Now',
    date: '2026-12-13',
    summary: 'Tools like n8n, Zapier, and Make link email, spreadsheets, chat apps, and AI summaries into automated pipelines that run 24/7.',
    forNormalPeople: 'Small businesses save hours every week on invoice sorting, lead replies, meeting notes, and daily report digests.',
    officialUrl: 'https://n8n.io/',
    sourceLabel: 'Workflow Tools',
  },
  {
    id: 'bt-auto-support',
    title: 'AI Customer Support & Instant Document Processing',
    category: 'Real-World Automation',
    impact: 'Early Adopters',
    date: '2026-12-04',
    summary: 'Teams deploy source-grounded assistants that read manuals, verify order status, extract messy PDF tables, and escalate tricky tickets to humans.',
    forNormalPeople: 'Faster answers for common support questions — while good companies still keep human agents for sensitive issues.',
    officialUrl: 'https://www.perplexity.ai/',
    sourceLabel: 'Enterprise Shift',
  },
  {
    id: 'bt-auto-scams',
    title: 'Real-Time Deepfake & Phishing Defense Arms Race',
    category: 'Real-World Automation',
    impact: 'Early Adopters',
    date: '2026-11-30',
    summary: 'As voice clones and fake-AI downloads grow, automated browser scanners, provenance watermarks, and heuristic radars are becoming standard safety layers.',
    forNormalPeople: 'Never trust urgent voice calls or "free cracked AI" downloads — double-check official URLs and use verification tools.',
    officialUrl: 'https://transparencyreport.google.com/safe-browsing/search',
    sourceLabel: 'Safety Radar',
  },
];

function classifyUpdateCategory(update: ChangelogUpdate): BreakthroughCategory {
  const blob = `${update.title} ${update.summary} ${update.categories.join(' ')}`.toLowerCase();
  if (/\b(robot|hardware|chip|gpu|npu|edge|device|sensor|embodied)\b/.test(blob)) {
    return 'Robotics & Hardware';
  }
  if (/\b(video|voice|audio|speech|music|image|veo|sora|eleven|whisper|multimodal)\b/.test(blob)) {
    return 'Video & Voice AI';
  }
  if (/\b(agent|browser|computer use|autonomous|tool call|mcp)\b/.test(blob)) {
    return 'Autonomous Agents';
  }
  if (/\b(code|coding|swe|ide|sdk|api|math|science|benchmark|reasoning|research)\b/.test(blob)) {
    return 'Coding & Science';
  }
  return 'Real-World Automation';
}

function classifyUpdateImpact(update: ChangelogUpdate): ImpactStage {
  const blob = `${update.title} ${update.summary} ${update.impact}`.toLowerCase();
  if (/\b(coming soon|preview|roadmap|research preview|experimental|early access)\b/.test(blob)) {
    return 'Coming Soon';
  }
  if (update.impact === 'Major' || /\b(breakthrough|sota|frontier|record|first)\b/.test(blob)) {
    return 'Breakthrough';
  }
  if (update.impact === 'Price Drop' || /\b(free|open source|general availability|available now|released|launch)\b/.test(blob)) {
    return 'Mainstream Now';
  }
  return 'Early Adopters';
}

function buildNormalPeopleTakeaway(category: BreakthroughCategory, provider: string): string {
  switch (category) {
    case 'Autonomous Agents':
      return `${provider} update moves AI closer to handling multi-step chores automatically instead of just replying in chat.`;
    case 'Video & Voice AI':
      return `${provider} release makes creating, editing, or translating audio and video faster for everyday creators.`;
    case 'Coding & Science':
      return `${provider} upgrade helps builders ship apps faster and tackle harder technical or study problems.`;
    case 'Robotics & Hardware':
      return `${provider} progress brings smarter AI into physical devices, local laptops, and real-world machines.`;
    default:
      return `${provider} announcement reduces manual work and improves speed or cost for everyday digital tasks.`;
  }
}

/**
 * Automatically maps live-synced RSS updates from the existing pipeline into
 * fresh "Where the World Is Now" breakthrough cards.
 */
export function buildCombinedBreakthroughs(updates: ChangelogUpdate[]): BreakthroughItem[] {
  const liveMapped: BreakthroughItem[] = updates
    .filter((u) => u.liveSynced)
    .slice(0, 12)
    .map((u) => {
      const category = classifyUpdateCategory(u);
      return {
        id: `bt-live-${u.id}`,
        title: u.title,
        category,
        impact: classifyUpdateImpact(u),
        date: u.date,
        summary: u.summary,
        forNormalPeople: buildNormalPeopleTakeaway(category, u.provider),
        officialUrl: u.officialUrl,
        sourceLabel: u.sourceTag || `${u.provider} Live RSS`,
        isLive: true,
      };
    });

  return [...liveMapped, ...SEED_BREAKTHROUGHS].sort((a, b) => b.date.localeCompare(a.date));
}
