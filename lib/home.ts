import type { ReminderRow } from './types.ts';

export type Greeting = 'Good morning' | 'Good afternoon' | 'Good evening';

function hourIn(now: Date, timeZone: string): number {
  try {
    return Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now)) % 24;
  } catch {
    return now.getUTCHours();
  }
}

export function greetingFor(now: Date, timeZone: string): Greeting {
  const hour = hourIn(now, timeZone);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

type Upcoming = Pick<ReminderRow, 'frequency' | 'next_run' | 'enabled'>;

/** Enabled reminders, soonest first, split the way Home shows them. */
export function splitUpcoming<T extends Upcoming>(reminders: readonly T[]): { weekly: T[]; monthly: T[]; custom: T[] } {
  const time = (r: T) => (r.next_run ? new Date(r.next_run).getTime() : Number.MAX_SAFE_INTEGER);
  const enabled = reminders.filter((r) => r.enabled).sort((a, b) => time(a) - time(b));
  return {
    weekly: enabled.filter((r) => r.frequency === 'weekly' || r.frequency === 'biweekly'),
    monthly: enabled.filter((r) => r.frequency === 'monthly' || r.frequency === 'quarterly'),
    custom: enabled.filter((r) => r.frequency === 'custom'),
  };
}

export function recentPending<T extends { checked: boolean; created_at: string }>(items: readonly T[], limit: number): T[] {
  return items
    .filter((i) => !i.checked)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}
