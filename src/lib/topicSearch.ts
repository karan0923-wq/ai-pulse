import type { FreeTool } from '../types/aiPulse';

export function cleanQueryWords(query: string): {
  cleanedPhrase: string;
  queryWords: string[];
} {
  const cleanedPhrase = query.toLowerCase().trim().replace(/\s+/g, ' ');
  const queryWords = cleanedPhrase ? cleanedPhrase.split(' ').filter(Boolean) : [];
  return { cleanedPhrase, queryWords };
}

/**
 * Full-Query Strict AND Search:
 * - Builds combined searchable text per tool: name + provider + category (+ categories) + description + tags.
 * - A tool matches ONLY IF ALL words in queryWords appear in that combined string.
 * - Ranks exact full-phrase matches in name/tags first, then in description, then multi-word matches.
 */
export function rankToolsByTopic(tools: FreeTool[], query: string): FreeTool[] {
  const { cleanedPhrase, queryWords } = cleanQueryWords(query);
  if (queryWords.length === 0) return tools;

  const scored: Array<{ tool: FreeTool; score: number }> = [];

  for (const tool of tools) {
    const name = tool.name.toLowerCase();
    const provider = tool.provider.toLowerCase();
    const category = (tool.category ?? '').toLowerCase();
    const categories = (tool.categories ?? []).map((c) => c.toLowerCase());
    const description = (tool.description ?? tool.summary ?? '').toLowerCase();
    const tags = (tool.tags ?? tool.abilities ?? []).map((t) => t.toLowerCase());
    const tagsJoined = tags.join(' ');
    const categoryJoined = [category, ...categories].join(' ');

    const toolText = `${name} ${provider} ${categoryJoined} ${description} ${tagsJoined}`;

    // Strict AND rule: ALL words must appear in toolText
    if (!queryWords.every((word) => toolText.includes(word))) {
      continue;
    }

    let score = 0;

    // Tier 1: Exact full-phrase match in name or tags (highest priority)
    if (name === cleanedPhrase) score += 1000;
    else if (name.startsWith(cleanedPhrase)) score += 880;
    else if (name.includes(cleanedPhrase)) score += 760;

    if (tags.some((t) => t === cleanedPhrase)) score += 680;
    else if (tags.some((t) => t.includes(cleanedPhrase)) || tagsJoined.includes(cleanedPhrase)) {
      score += 560;
    }

    // Tier 2: Exact full-phrase match in description
    if (description.includes(cleanedPhrase)) score += 340;

    // Secondary exact full-phrase hits
    if (provider.includes(cleanedPhrase)) score += 260;
    if (categoryJoined.includes(cleanedPhrase)) score += 200;

    // Tier 3: Multi-word match placement tie-breakers
    let nameWordHits = 0;
    let tagWordHits = 0;
    let descWordHits = 0;
    let metaWordHits = 0;

    for (const word of queryWords) {
      if (name.includes(word)) nameWordHits++;
      if (tags.some((t) => t === word)) tagWordHits += 2;
      else if (tagsJoined.includes(word)) tagWordHits += 1;
      if (description.includes(word)) descWordHits++;
      if (provider.includes(word) || categoryJoined.includes(word)) metaWordHits++;
    }

    score += nameWordHits * 35 + tagWordHits * 20 + descWordHits * 10 + metaWordHits * 8;

    scored.push({ tool, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.tool.releaseDate.localeCompare(a.tool.releaseDate))
    .map((entry) => entry.tool);
}

export const QUICK_TOPIC_SUGGESTIONS = [
  'clipping',
  'youtube to shorts',
  'video editing',
  'coding',
  'logo',
  'voice',
  'PDF',
  '3D',
  'presentation',
  'automation',
  'music',
  'research',
  'math',
  'SEO',
  'reels',
  'website',
  'offline',
];
