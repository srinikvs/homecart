export type Category = { id: string; name: string; sort_order: number };

/** Preloaded defaults (seeded by the migrations). Names are the stable identity. */
export const DEFAULT_CATEGORY_NAMES: readonly string[] = [
  'Vegetables',
  'Fruits',
  'Dairy & Eggs',
  'Bakery',
  'Pantry',
  'Paper Products',
  'Personal Care',
  'Cleaning',
  'Indian Groceries',
  'Other',
];

export const UNCATEGORIZED_LABEL = 'Other';

export type StatusFilter = 'all' | 'pending' | 'purchased';

export type ItemFilter = {
  text: string;
  status: StatusFilter;
  /** Category id, or null for every category. */
  categoryId: string | null;
};

export const EMPTY_FILTER: ItemFilter = { text: '', status: 'all', categoryId: null };

type Filterable = { name: string; checked: boolean; category_id: string | null };

export function filterItems<T extends Filterable>(items: readonly T[], filter: ItemFilter): T[] {
  const needle = filter.text.trim().toLowerCase();
  return items.filter((item) => {
    if (needle && !item.name.toLowerCase().includes(needle)) return false;
    if (filter.status === 'pending' && item.checked) return false;
    if (filter.status === 'purchased' && !item.checked) return false;
    if (filter.categoryId && item.category_id !== filter.categoryId) return false;
    return true;
  });
}

export type ItemSection<T> = { categoryId: string | null; title: string; data: T[] };

/**
 * Groups items by category in the categories' sort order. Items without a (known)
 * category fall under "Other". Pending items sort before purchased ones within a group.
 */
export function groupByCategory<T extends Filterable>(
  items: readonly T[],
  categories: readonly Category[],
): ItemSection<T>[] {
  const known = new Map(categories.map((c) => [c.id, c]));
  const other = categories.find((c) => c.name === UNCATEGORIZED_LABEL) ?? null;
  const buckets = new Map<string | null, T[]>();

  for (const item of items) {
    const key = item.category_id && known.has(item.category_id) ? item.category_id : (other?.id ?? null);
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }

  const order = (key: string | null) =>
    key ? (known.get(key)?.sort_order ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
  return [...buckets.entries()]
    .sort(([a], [b]) => order(a) - order(b))
    .map(([key, data]) => ({
      categoryId: key,
      title: key ? (known.get(key)?.name ?? UNCATEGORIZED_LABEL) : UNCATEGORIZED_LABEL,
      data: [...data].sort((x, y) => Number(x.checked) - Number(y.checked)),
    }));
}

/** The Cart's rows: the filtered items, keeping ones struck off just now under "To buy". */
export function cartItems<T extends Parameters<typeof filterItems>[0][number] & { id: string }>(
  items: readonly T[],
  filter: ItemFilter,
  struck: ReadonlySet<string>,
): T[] {
  const shown = new Set(filterItems(items, filter).map((i) => i.id));
  const justBought = filter.status === 'pending' ? filterItems(items, { ...filter, status: 'purchased' }) : [];
  for (const item of justBought) if (struck.has(item.id)) shown.add(item.id);
  return items.filter((i) => shown.has(i.id));
}
