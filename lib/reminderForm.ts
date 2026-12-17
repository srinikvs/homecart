import { parseQuantity } from '../supabase/functions/_shared/items.ts';
import {
  defaultScheduleFor,
  validateSchedule,
  type Frequency,
  type Schedule,
} from '../supabase/functions/_shared/reminders.ts';
import { isoToUsDate, usDateError, usToIsoDate } from './dates.ts';
import { nextRunOnEnable } from './reminderRows.ts';
import { convertSchedule } from './scheduleZone.ts';
import type { ReminderRow } from './types.ts';

export type ReminderDraft = {
  productName: string;
  quantity: string;
  unit: string;
  listId: string | null;
  categoryId: string | null;
  frequency: Frequency;
  intervalDays: string;
  /** As typed: MM/DD/YYYY. */
  startDate: string;
  dayOfWeek: number | null;
  dayOfMonth: string;
  timeOfDay: string;
  enabled: boolean;
};

export function emptyReminderDraft(startDate: string): ReminderDraft {
  const d = defaultScheduleFor('weekly');
  return {
    productName: '',
    quantity: '1',
    unit: '',
    listId: null,
    categoryId: null,
    frequency: 'weekly',
    intervalDays: '14',
    startDate: isoToUsDate(startDate),
    dayOfWeek: d.dayOfWeek ?? 0,
    dayOfMonth: '1',
    timeOfDay: d.timeOfDay,
    enabled: true,
  };
}

/** The form filled from a stored reminder, already converted to the user's clock. */
export function draftFromReminder(row: ReminderRow): ReminderDraft {
  return {
    productName: row.product_name,
    quantity: String(row.quantity),
    unit: row.unit,
    listId: row.list_id,
    categoryId: row.category_id,
    frequency: row.frequency,
    intervalDays: String(row.interval_days ?? 14),
    startDate: isoToUsDate(row.start_date),
    dayOfWeek: row.day_of_week,
    dayOfMonth: String(row.day_of_month ?? 1),
    timeOfDay: row.time_of_day.slice(0, 5),
    enabled: row.enabled,
  };
}

/** Applies the spec defaults when the frequency changes, keeping what still applies. */
export function withFrequency(draft: ReminderDraft, frequency: Frequency): ReminderDraft {
  const d = defaultScheduleFor(frequency);
  return {
    ...draft,
    frequency,
    dayOfWeek: d.dayOfWeek ?? draft.dayOfWeek,
    dayOfMonth: String(d.dayOfMonth ?? draft.dayOfMonth),
    timeOfDay: draft.timeOfDay || d.timeOfDay,
  };
}

export type ReminderPayload = Omit<ReminderRow, 'id' | 'last_run' | 'created_by'>;

type Result = { error: string; payload: null } | { error: null; payload: ReminderPayload };

const fail = (error: string): Result => ({ error, payload: null });

const SCHEDULE_KEYS = ['frequency', 'interval_days', 'start_date', 'day_of_week', 'day_of_month', 'enabled'] as const;

/** An edit that leaves the schedule alone must not undo a snooze or a skip. */
export function keepNextRun(stored: Omit<ReminderPayload, 'household_id'> & { household_id?: string }, next: ReminderPayload): ReminderPayload {
  const unchanged =
    SCHEDULE_KEYS.every((key) => stored[key] === next[key]) && stored.time_of_day.slice(0, 5) === next.time_of_day.slice(0, 5);
  return unchanged && stored.next_run ? { ...next, next_run: stored.next_run } : next;
}

const DRAFT_SCHEDULE_KEYS = ['frequency', 'intervalDays', 'startDate', 'dayOfWeek', 'dayOfMonth', 'timeOfDay'] as const;

/**
 * When the user did not touch the schedule, keeps the stored columns, so an unrelated edit
 * never moves a reminder (converting between zones again could, after a clock change).
 */
export function keepStoredSchedule(
  stored: ReminderRow,
  loaded: ReminderDraft,
  draft: ReminderDraft,
  next: ReminderPayload,
): ReminderPayload {
  if (!DRAFT_SCHEDULE_KEYS.every((key) => loaded[key] === draft[key])) return next;
  return keepNextRun(stored, {
    ...next,
    frequency: stored.frequency,
    interval_days: stored.interval_days,
    start_date: stored.start_date,
    day_of_week: stored.day_of_week,
    day_of_month: stored.day_of_month,
    time_of_day: stored.time_of_day,
  });
}

/**
 * Validates the form and builds the row to store. The form's date and time are on the
 * `inputZone` clock (the user's); the row is written on the `timezone` clock (the household's).
 */
export function buildReminderPayload(
  draft: ReminderDraft,
  householdId: string,
  timezone: string,
  now: Date,
  inputZone: string = timezone,
): Result {
  const quantity = parseQuantity(draft.quantity);
  if (!draft.productName.trim()) return fail('Product name is required');
  if (quantity === null) return fail('Enter a quantity greater than 0');
  if (!draft.listId) return fail('Choose a list');

  const startDate = usToIsoDate(draft.startDate);
  if (startDate === null) return fail(usDateError(draft.startDate) as string);

  const usesWeekday = draft.frequency === 'weekly' || draft.frequency === 'biweekly';
  const usesMonthDay = draft.frequency === 'monthly' || draft.frequency === 'quarterly';
  const schedule: Schedule = {
    frequency: draft.frequency,
    intervalDays: draft.frequency === 'custom' ? Number(draft.intervalDays) : null,
    startDate,
    dayOfWeek: usesWeekday ? draft.dayOfWeek : null,
    dayOfMonth: usesMonthDay ? Number(draft.dayOfMonth) : null,
    timeOfDay: draft.timeOfDay.trim(),
    timezone: inputZone,
  };
  const problem = validateSchedule(schedule) ?? validateSchedule({ ...schedule, timezone });
  if (problem) return fail(problem);
  const stored = convertSchedule(schedule, inputZone, timezone, now);

  return {
    error: null,
    payload: {
      household_id: householdId,
      list_id: draft.listId,
      product_name: draft.productName.trim(),
      quantity,
      unit: draft.unit.trim(),
      category_id: draft.categoryId,
      frequency: schedule.frequency,
      interval_days: schedule.intervalDays ?? null,
      start_date: stored.startDate,
      day_of_week: stored.dayOfWeek ?? null,
      day_of_month: stored.dayOfMonth ?? null,
      time_of_day: stored.timeOfDay,
      enabled: draft.enabled,
      next_run: draft.enabled ? nextRunOnEnable(schedule, now) : null,
    },
  };
}
