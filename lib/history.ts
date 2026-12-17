export type HistoryGroup<T> = { dateKey: string; title: string; data: T[] };

type Purchased = { checked: boolean; purchased_at: string | null };

function format(date: Date, timeZone: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
  }
}

/** Purchased rows, newest first, grouped by calendar date in the household time zone. */
export function groupHistory<T extends Purchased>(rows: readonly T[], timeZone: string): HistoryGroup<T>[] {
  const sorted = rows
    .filter((r) => r.checked)
    .sort((a, b) => (b.purchased_at ?? '').localeCompare(a.purchased_at ?? ''));
  const groups = new Map<string, HistoryGroup<T>>();
  for (const row of sorted) {
    const date = row.purchased_at ? new Date(row.purchased_at) : null;
    const dateKey = date ? format(date, timeZone, 'en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '';
    const title = date
      ? format(date, timeZone, 'en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      : 'Earlier';
    const group = groups.get(dateKey);
    groups.set(dateKey, group ? { ...group, data: [...group.data, row] } : { dateKey, title, data: [row] });
  }
  return [...groups.values()];
}
