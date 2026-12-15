import { WEEKDAYS, formatTimeOfDay } from './format.ts';
import {
  FREQUENCY_LABELS,
  nextOccurrence,
  skipOccurrence,
  snoozeUntil,
  type Schedule,
} from '../supabase/functions/_shared/reminders.ts';
import type { ReminderRow } from './types.ts';

/** Schedule for a stored reminder, computed in the household's time zone (AC15). */
export function scheduleFromRow(row: ReminderRow, timezone: string): Schedule {
  return {
    frequency: row.frequency,
    intervalDays: row.interval_days,
    startDate: row.start_date,
    dayOfWeek: row.day_of_week,
    dayOfMonth: row.day_of_month,
    timeOfDay: row.time_of_day.slice(0, 5),
    timezone,
  };
}

export function describeSchedule(row: Pick<ReminderRow, 'frequency' | 'interval_days' | 'day_of_week' | 'day_of_month' | 'time_of_day'>): string {
  const at = formatTimeOfDay(row.time_of_day.slice(0, 5));
  const weekday = WEEKDAYS[row.day_of_week ?? 0];
  switch (row.frequency) {
    case 'weekly':
      return `Weekly on ${weekday} at ${at}`;
    case 'biweekly':
      return `${FREQUENCY_LABELS.biweekly} on ${weekday} at ${at}`;
    case 'monthly':
      return `Monthly on day ${row.day_of_month} at ${at}`;
    case 'quarterly':
      return `${FREQUENCY_LABELS.quarterly} on day ${row.day_of_month} at ${at}`;
    case 'custom':
      return `Every ${row.interval_days} days at ${at}`;
  }
}

/** Today's calendar date (YYYY-MM-DD) in the household time zone. */
export function todayInZone(now: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** next_run for a reminder that is created or re-enabled: its first occurrence after `now`. */
export function nextRunOnEnable(schedule: Schedule, now: Date): string {
  return nextOccurrence(schedule, now).toISOString();
}

/** AC14 snooze: fires again after `minutes`, then returns to the normal schedule. */
export function nextRunOnSnooze(now: Date, minutes: number): string {
  return snoozeUntil(now, minutes).toISOString();
}

/** AC14 skip one occurrence: moves to the occurrence after the one currently pending. */
export function nextRunOnSkip(schedule: Schedule, currentNextRun: string | null, now: Date): string {
  const base = currentNextRun && new Date(currentNextRun).getTime() > now.getTime() ? new Date(currentNextRun) : now;
  return skipOccurrence(schedule, base).toISOString();
}
