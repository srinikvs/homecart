// Pure list-item logic shared by the app and Edge Functions.

export type ItemLike = {
  id: string;
  name: string;
  unit?: string | null;
  quantity: number;
  checked: boolean;
};

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** The pending item a new entry should merge into: same name (case-insensitive) and unit. */
export function findPendingMatch<T extends ItemLike>(
  items: readonly T[],
  name: string,
  unit: string | null | undefined,
): T | undefined {
  const key = normalizeName(name);
  const u = (unit ?? '').trim().toLowerCase();
  return items.find((i) => !i.checked && normalizeName(i.name) === key && (i.unit ?? '').trim().toLowerCase() === u);
}

export type AddResult<T extends ItemLike> = { items: T[]; merged: boolean; item: T };

/**
 * Adds an item to a list, merging quantities into an existing pending item. Returns new
 * arrays/objects only. `makeItem` builds the new row when there is nothing to merge into.
 */
export function addOrMerge<T extends ItemLike>(
  items: readonly T[],
  entry: { name: string; unit?: string | null; quantity: number },
  makeItem: () => T,
): AddResult<T> {
  const match = findPendingMatch(items, entry.name, entry.unit);
  if (match) {
    const item = { ...match, quantity: match.quantity + entry.quantity };
    return { items: items.map((i) => (i.id === match.id ? item : i)), merged: true, item };
  }
  const item = makeItem();
  return { items: [...items, item], merged: false, item };
}

/** Parses a quantity field; blank means 1. Returns null when invalid. */
export function parseQuantity(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return 1;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 && n <= 100000 ? n : null;
}

export function formatQuantity(quantity: number, unit?: string | null): string {
  const q = Number.isInteger(quantity) ? String(quantity) : String(Math.round(quantity * 100) / 100);
  const u = (unit ?? '').trim();
  return u ? `${q} ${u}` : q;
}
