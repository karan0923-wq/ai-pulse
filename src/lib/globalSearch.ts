/**
 * Full-query strict AND matcher shared across Overview, Rankings, Charts, Updates, and Directory.
 * Lowercases, collapses extra whitespace, splits into words, and matches ONLY when every word appears.
 */
export function getQueryWords(query: string): string[] {
  const cleaned = query.toLowerCase().trim().replace(/\s+/g, ' ');
  return cleaned ? cleaned.split(' ').filter(Boolean) : [];
}

export function matchesStrictAndQuery(haystack: string, query: string): boolean {
  const words = getQueryWords(query);
  if (words.length === 0) return true;
  const normalized = haystack.toLowerCase();
  return words.every((word) => normalized.includes(word));
}
