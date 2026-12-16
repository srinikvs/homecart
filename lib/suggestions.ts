export type Suggestion = { name: string; category: string | null };

/** The design's common list, with each item's usual seeded category. */
export const COMMON_SUGGESTIONS: readonly Suggestion[] = [
  { name: 'vegetables', category: 'Vegetables' },
  { name: 'milk', category: 'Dairy & Eggs' },
  { name: 'eggs', category: 'Dairy & Eggs' },
  { name: 'bread', category: 'Bakery' },
  { name: 'pasta', category: 'Pantry' },
  { name: 'rice', category: 'Pantry' },
  { name: 'paper towels', category: 'Paper Products' },
  { name: 'toilet paper', category: 'Paper Products' },
  { name: 'hand soap', category: 'Personal Care' },
  { name: 'toothpaste', category: 'Personal Care' },
  { name: 'toothbrush', category: 'Personal Care' },
  { name: 'tongue cleaner', category: 'Personal Care' },
  { name: 'cleaning supplies', category: 'Cleaning' },
];

export const UNIT_OPTIONS: readonly string[] = ['gallon', 'dozen', 'pack', 'bottle', 'L', 'kg'];

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** The household's own past items first (as given), then the common list, deduped. */
export function buildSuggestions(pastNames: readonly string[], query: string, limit = 8): Suggestion[] {
  const needle = key(query);
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  const past = pastNames.map((name) => ({
    name: name.trim(),
    category: COMMON_SUGGESTIONS.find((c) => c.name === key(name))?.category ?? null,
  }));
  for (const s of [...past, ...COMMON_SUGGESTIONS]) {
    const k = key(s.name);
    if (!k || seen.has(k) || !k.includes(needle)) continue;
    seen.add(k);
    out.push(s);
  }
  return out.slice(0, limit);
}
