import { withFrequency, type ReminderDraft } from './reminderForm.ts';
import type { Frequency } from './reminders.ts';

export type Suggestion = { name: string; category: string | null; frequency: Frequency | null };

/** The design's common list, with each item's usual seeded category and reminder frequency. */
export const COMMON_SUGGESTIONS: readonly Suggestion[] = [
  { name: 'vegetables', category: 'Vegetables', frequency: 'weekly' },
  { name: 'milk', category: 'Dairy & Eggs', frequency: 'weekly' },
  { name: 'eggs', category: 'Dairy & Eggs', frequency: 'weekly' },
  { name: 'bread', category: 'Bakery', frequency: 'weekly' },
  { name: 'pasta', category: 'Pantry', frequency: 'monthly' },
  { name: 'rice', category: 'Pantry', frequency: 'monthly' },
  { name: 'paper towels', category: 'Paper Products', frequency: 'monthly' },
  { name: 'toilet paper', category: 'Paper Products', frequency: 'monthly' },
  { name: 'hand soap', category: 'Personal Care', frequency: 'monthly' },
  { name: 'toothpaste', category: 'Personal Care', frequency: 'monthly' },
  { name: 'toothbrush', category: 'Personal Care', frequency: 'quarterly' },
  { name: 'tongue cleaner', category: 'Personal Care', frequency: 'quarterly' },
  { name: 'cleaning supplies', category: 'Cleaning', frequency: 'monthly' },
];

export const UNIT_OPTIONS: readonly string[] = ['gallon', 'dozen', 'pack', 'bottle', 'Lbs', 'Oz', 'Kg(s)'];

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** The household's own past items first (as given), then the common list, deduped. */
export function buildSuggestions(pastNames: readonly string[], query: string, limit = 8): Suggestion[] {
  const needle = key(query);
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  const past = pastNames.map((name) => {
    const common = COMMON_SUGGESTIONS.find((c) => c.name === key(name));
    return { name: name.trim(), category: common?.category ?? null, frequency: common?.frequency ?? null };
  });
  for (const s of [...past, ...COMMON_SUGGESTIONS]) {
    const k = key(s.name);
    if (!k || seen.has(k) || !k.includes(needle)) continue;
    seen.add(k);
    out.push(s);
  }
  return out.slice(0, limit);
}

/**
 * The draft after picking a suggestion: its name, plus the usual category and reminder
 * frequency when known. Whether to set a reminder stays the user's choice.
 */
export function applySuggestion(
  draft: ReminderDraft,
  suggestion: Suggestion,
  categories: readonly { id: string; name: string }[],
): ReminderDraft {
  const category = categories.find((c) => c.name === suggestion.category);
  const named = { ...draft, productName: suggestion.name, categoryId: category?.id ?? draft.categoryId };
  const { frequency } = suggestion;
  return frequency && frequency !== named.frequency ? withFrequency(named, frequency) : named;
}
