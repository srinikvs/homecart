// Reminder rows hold wall-clock values on the household's clock (the reminder job reads them
// that way). The screens show and accept the user's own clock; this converts between the two.
import {
  localDayNumber,
  nextOccurrence,
  zonedTimeToUtc,
  type Schedule,
} from '../supabase/functions/_shared/reminders.ts';
import { scheduleFromRow } from './reminderRows.ts';
import type { ReminderRow } from './types.ts';

const DAY_MS = 86_400_000;

function timeInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
}

const isoDay = (dayNumber: number) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);

/**
 * The same schedule written on another zone's clock, using the offsets in force at the next
 * run. Where the two clocks fall on different dates, the start date and day move with them.
 */
export function convertSchedule(schedule: Schedule, from: string, to: string, now: Date): Schedule {
  if (from === to) return { ...schedule, timezone: to };
  const source = { ...schedule, timezone: from };
  const run = nextOccurrence(source, now);
  const shift = localDayNumber(run, to) - localDayNumber(run, from);
  const converted = { ...schedule, timeOfDay: timeInZone(run, to), timezone: to };
  if (shift === 0) return converted;

  const monthly = schedule.frequency === 'monthly' || schedule.frequency === 'quarterly';
  const [y, m, d] = schedule.startDate.split('-').map(Number);
  let startDay = Date.UTC(y, m - 1, d) / DAY_MS;
  if (monthly) {
    // Months are counted from the first run, so the converted start must be that run.
    const first = nextOccurrence(source, new Date(zonedTimeToUtc(y, m, d, 0, 0, from).getTime() - 1));
    startDay = localDayNumber(first, from);
  }
  const { dayOfWeek, dayOfMonth } = schedule;
  return {
    ...converted,
    startDate: isoDay(startDay + shift),
    dayOfWeek: dayOfWeek == null ? dayOfWeek : (dayOfWeek + shift + 7) % 7,
    // 31 means "last day of the month", which is the day before the 1st.
    dayOfMonth: dayOfMonth == null ? dayOfMonth : ((dayOfMonth - 1 + shift + 31) % 31) + 1,
  };
}

/** A stored reminder as it reads on the `to` clock. An unreadable row is returned as stored. */
export function rowInZone(row: ReminderRow, from: string, to: string, now: Date): ReminderRow {
  if (from === to) return row;
  try {
    const s = convertSchedule(scheduleFromRow(row, from), from, to, now);
    return {
      ...row,
      start_date: s.startDate,
      day_of_week: s.dayOfWeek ?? null,
      day_of_month: s.dayOfMonth ?? null,
      time_of_day: s.timeOfDay,
    };
  } catch {
    return row;
  }
}
