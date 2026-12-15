// Pure reminder logic shared by the app (via lib/reminders.ts) and the Supabase Edge
// Functions. No imports, no I/O: everything here is deterministic and unit tested.

export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'custom';

export const FREQUENCIES: readonly Frequency[] = ['weekly', 'biweekly', 'monthly', 'quarterly', 'custom'];

export const FREQUENCY_LABELS: Readonly<Record<Frequency, string>> = {
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  custom: 'Custom interval',
};

export type Schedule = {
  frequency: Frequency;
  /** Days between runs, only used when frequency is 'custom'. */
  intervalDays?: number | null;
  /** First possible run day, YYYY-MM-DD in the household time zone. */
  startDate: string;
  /** 0 = Sunday .. 6 = Saturday. Used by weekly and biweekly. */
  dayOfWeek?: number | null;
  /** 1..31 (clamped to the month length). Used by monthly and quarterly. */
  dayOfMonth?: number | null;
  /** HH:MM, 24h, household time zone. */
  timeOfDay: string;
  /** IANA zone, e.g. America/Chicago. */
  timezone: string;
};

export const DEFAULT_TIME_OF_DAY = '09:00';
export const DEFAULT_TIMEZONE = 'UTC';
const DAY_MS = 86_400_000;
const MAX_CUSTOM_INTERVAL_DAYS = 365;

/** Defaults from the spec: weekly Sunday 9:00 AM, monthly on the 1st at 9:00 AM. */
export function defaultScheduleFor(frequency: Frequency): Pick<Schedule, 'dayOfWeek' | 'dayOfMonth' | 'timeOfDay'> {
  const isMonthly = frequency === 'monthly' || frequency === 'quarterly';
  return {
    dayOfWeek: isMonthly || frequency === 'custom' ? null : 0,
    dayOfMonth: isMonthly ? 1 : null,
    timeOfDay: DEFAULT_TIME_OF_DAY,
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

type Parts = { y: number; m: number; d: number; hh: number; mm: number; ss: number };

function zonedParts(ms: number, timeZone: string): Parts {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const out: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return { y: out.year, m: out.month, d: out.day, hh: out.hour % 24, mm: out.minute, ss: out.second };
}

/** Offset (zone minus UTC) in ms at the given instant. */
function zoneOffsetMs(ms: number, timeZone: string): number {
  const p = zonedParts(ms, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - Math.floor(ms / 1000) * 1000;
}

/** Converts a wall-clock time in `timeZone` to the UTC instant. */
export function zonedTimeToUtc(y: number, m: number, d: number, hh: number, mm: number, timeZone: string): Date {
  const guess = Date.UTC(y, m - 1, d, hh, mm, 0);
  const first = guess - zoneOffsetMs(guess, timeZone);
  const second = guess - zoneOffsetMs(first, timeZone);
  return new Date(second);
}

/** Calendar date (as a UTC-midnight day number) of an instant in `timeZone`. */
export function localDayNumber(date: Date, timeZone: string): number {
  const p = zonedParts(date.getTime(), timeZone);
  return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / DAY_MS);
}

function parseDate(value: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid date: ${value}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function parseTime(value: string): { hh: number; mm: number } {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) throw new Error(`Invalid time: ${value}`);
  return { hh: Number(match[1]), mm: Number(match[2]) };
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Returns a human-readable validation error, or null when the schedule is valid. */
export function validateSchedule(s: Schedule): string | null {
  if (!FREQUENCIES.includes(s.frequency)) return 'Choose how often to repeat';
  if (!isValidTimeZone(s.timezone)) return 'Unknown time zone';
  try {
    parseDate(s.startDate);
    parseTime(s.timeOfDay);
  } catch (e) {
    return e instanceof Error ? e.message : 'Invalid schedule';
  }
  if (s.frequency === 'weekly' || s.frequency === 'biweekly') {
    if (!Number.isInteger(s.dayOfWeek) || (s.dayOfWeek as number) < 0 || (s.dayOfWeek as number) > 6) {
      return 'Pick a day of the week';
    }
  }
  if (s.frequency === 'monthly' || s.frequency === 'quarterly') {
    if (!Number.isInteger(s.dayOfMonth) || (s.dayOfMonth as number) < 1 || (s.dayOfMonth as number) > 31) {
      return 'Pick a day of the month (1-31)';
    }
  }
  if (s.frequency === 'custom') {
    const n = s.intervalDays;
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > MAX_CUSTOM_INTERVAL_DAYS) {
      return `Interval must be 1-${MAX_CUSTOM_INTERVAL_DAYS} days`;
    }
  }
  return null;
}

function at(dayNumber: number, s: Schedule): Date {
  const day = new Date(dayNumber * DAY_MS);
  const { hh, mm } = parseTime(s.timeOfDay);
  return zonedTimeToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hh, mm, s.timezone);
}

/** Day-stepped schedules (weekly, biweekly, custom): occurrence k is anchor + k * step. */
function nextDayStepped(s: Schedule, after: Date): Date {
  const start = parseDate(s.startDate);
  const startDay = Math.floor(Date.UTC(start.y, start.m - 1, start.d) / DAY_MS);
  const step = s.frequency === 'weekly' ? 7 : s.frequency === 'biweekly' ? 14 : (s.intervalDays as number);
  let anchor = startDay;
  if (s.frequency !== 'custom') {
    const startDow = new Date(startDay * DAY_MS).getUTCDay();
    anchor += ((((s.dayOfWeek as number) - startDow) % 7) + 7) % 7;
  }
  const todayDay = localDayNumber(after, s.timezone);
  let k = Math.max(0, Math.floor((todayDay - anchor) / step) - 1);
  for (;;) {
    const candidate = at(anchor + k * step, s);
    if (candidate.getTime() > after.getTime()) return candidate;
    k += 1;
  }
}

/** Month-stepped schedules (monthly, quarterly): day clamped to each month's length. */
function nextMonthStepped(s: Schedule, after: Date): Date {
  const start = parseDate(s.startDate);
  const step = s.frequency === 'monthly' ? 1 : 3;
  const dom = s.dayOfMonth as number;
  const { hh, mm } = parseTime(s.timeOfDay);
  const occurrence = (monthIndex: number) => {
    const y = Math.floor(monthIndex / 12);
    const m = (monthIndex % 12) + 1;
    return { y, m, d: Math.min(dom, daysInMonth(y, m)) };
  };
  let anchorMonth = start.y * 12 + (start.m - 1);
  const first = occurrence(anchorMonth);
  if (Date.UTC(first.y, first.m - 1, first.d) < Date.UTC(start.y, start.m - 1, start.d)) anchorMonth += step;

  const local = zonedParts(after.getTime(), s.timezone);
  const nowMonth = local.y * 12 + (local.m - 1);
  let k = Math.max(0, Math.floor((nowMonth - anchorMonth) / step) - 1);
  for (;;) {
    const o = occurrence(anchorMonth + k * step);
    const candidate = zonedTimeToUtc(o.y, o.m, o.d, hh, mm, s.timezone);
    if (candidate.getTime() > after.getTime()) return candidate;
    k += 1;
  }
}

/** First scheduled run strictly after `after`, computed in the schedule's time zone. */
export function nextOccurrence(schedule: Schedule, after: Date): Date {
  const problem = validateSchedule(schedule);
  if (problem) throw new Error(problem);
  return schedule.frequency === 'monthly' || schedule.frequency === 'quarterly'
    ? nextMonthStepped(schedule, after)
    : nextDayStepped(schedule, after);
}

/** Skip one occurrence: the run after the one currently scheduled. */
export function skipOccurrence(schedule: Schedule, currentNextRun: Date): Date {
  return nextOccurrence(schedule, currentNextRun);
}

export const SNOOZE_OPTIONS_MINUTES: readonly number[] = [60, 180, 24 * 60];

/** Snooze: the reminder fires again after `minutes`, then resumes its normal schedule. */
export function snoozeUntil(now: Date, minutes: number): Date {
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('Snooze must be positive');
  return new Date(now.getTime() + minutes * 60_000);
}

// ---- Processing -------------------------------------------------------------------

/** Case/whitespace-insensitive identity of a product on a list. Matches the DB name_key. */
export function productKey(name: string, unit: string | null | undefined): string {
  return `${name.trim().toLowerCase()}\u0000${(unit ?? '').trim().toLowerCase()}`;
}

export type ReminderRecord = Schedule & {
  id: string;
  householdId: string;
  listId: string;
  productName: string;
  quantity: number;
  unit: string;
  categoryId: string | null;
  enabled: boolean;
  nextRun: string | null;
};

export type PendingItemRef = { listId: string; name: string; unit: string | null };

export type PlannedInsert = {
  reminderId: string;
  listId: string;
  name: string;
  quantity: number;
  unit: string;
  categoryId: string | null;
};

export type PlannedUpdate = { reminderId: string; expectedNextRun: string; nextRun: string; lastRun: string };

export type ReminderPlan = { inserts: PlannedInsert[]; updates: PlannedUpdate[] };

/**
 * Decides what a processing run does. Due reminders (enabled, next_run <= now) advance to
 * their next occurrence; a product is added only if no pending item with the same key
 * exists on that list (including items added earlier in the same run). Because next_run
 * moves into the future, running again with the same `now` plans nothing (idempotent).
 */
export function planReminderRun(
  reminders: readonly ReminderRecord[],
  pendingItems: readonly PendingItemRef[],
  now: Date,
): ReminderPlan {
  const pending = new Set(pendingItems.map((i) => `${i.listId}|${productKey(i.name, i.unit)}`));
  const inserts: PlannedInsert[] = [];
  const updates: PlannedUpdate[] = [];

  const due = reminders
    .filter((r) => r.enabled && r.nextRun && new Date(r.nextRun).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.nextRun as string).getTime() - new Date(b.nextRun as string).getTime());

  for (const r of due) {
    updates.push({
      reminderId: r.id,
      expectedNextRun: r.nextRun as string,
      nextRun: nextOccurrence(r, now).toISOString(),
      lastRun: now.toISOString(),
    });
    const key = `${r.listId}|${productKey(r.productName, r.unit)}`;
    if (pending.has(key)) continue;
    pending.add(key);
    inserts.push({
      reminderId: r.id,
      listId: r.listId,
      name: r.productName.trim(),
      quantity: r.quantity,
      unit: r.unit,
      categoryId: r.categoryId,
    });
  }
  return { inserts, updates };
}
