import assert from 'node:assert/strict';
import test from 'node:test';

import {
  defaultScheduleFor,
  nextOccurrence,
  planReminderRun,
  skipOccurrence,
  snoozeUntil,
  validateSchedule,
  zonedTimeToUtc,
} from '../lib/reminders.ts';

const base = {
  frequency: 'weekly',
  startDate: '2026-12-14',
  dayOfWeek: 0,
  timeOfDay: '09:00',
  timezone: 'America/Chicago',
};
const iso = (d) => d.toISOString();

test('AC12 defaults: weekly is Sunday 9:00 AM, monthly is the 1st at 9:00 AM', () => {
  assert.deepEqual(defaultScheduleFor('weekly'), { dayOfWeek: 0, dayOfMonth: null, timeOfDay: '09:00' });
  assert.deepEqual(defaultScheduleFor('monthly'), { dayOfWeek: null, dayOfMonth: 1, timeOfDay: '09:00' });
  assert.equal(defaultScheduleFor('biweekly').dayOfWeek, 0);
  assert.equal(defaultScheduleFor('quarterly').dayOfMonth, 1);
});

test('AC15: zonedTimeToUtc converts wall-clock time in the household zone', () => {
  assert.equal(iso(zonedTimeToUtc(2026, 12, 20, 9, 0, 'America/Chicago')), '2026-12-20T15:00:00.000Z');
  assert.equal(iso(zonedTimeToUtc(2026, 12, 20, 9, 0, 'Asia/Kolkata')), '2026-12-20T03:30:00.000Z');
  assert.equal(iso(zonedTimeToUtc(2026, 12, 20, 9, 0, 'UTC')), '2026-12-20T09:00:00.000Z');
});

test('AC15: the same schedule lands on different UTC instants in different zones', () => {
  const after = new Date('2026-12-14T00:00:00Z');
  const chicago = nextOccurrence(base, after);
  const kolkata = nextOccurrence({ ...base, timezone: 'Asia/Kolkata' }, after);
  assert.equal(iso(chicago), '2026-12-20T15:00:00.000Z');
  assert.equal(iso(kolkata), '2026-12-20T03:30:00.000Z');
});

test('AC15: weekly 9:00 stays at 9:00 local across the DST change', () => {
  const afterWinter = new Date('2027-03-01T00:00:00Z');
  assert.equal(iso(nextOccurrence(base, afterWinter)), '2027-03-07T15:00:00.000Z'); // CST
  const afterFirst = new Date('2027-03-08T00:00:00Z');
  assert.equal(iso(nextOccurrence(base, afterFirst)), '2027-03-14T14:00:00.000Z'); // CDT
});

test('the local calendar day, not the UTC day, decides the weekday', () => {
  // 2026-12-21T03:00Z is still Sunday 21:00 in Chicago; Monday-in-UTC must not skip it.
  const sundayEveningLocal = new Date('2026-12-21T03:00:00Z');
  assert.equal(iso(nextOccurrence(base, sundayEveningLocal)), '2026-12-27T15:00:00.000Z');
  const sundayMorningLocal = new Date('2026-12-20T14:00:00Z'); // 08:00 CST Sunday
  assert.equal(iso(nextOccurrence(base, sundayMorningLocal)), '2026-12-20T15:00:00.000Z');
});

test('next occurrence is strictly after the reference instant', () => {
  const exactlyDue = new Date('2026-12-20T15:00:00Z');
  assert.equal(iso(nextOccurrence(base, exactlyDue)), '2026-12-27T15:00:00.000Z');
});

test('biweekly steps 14 days from the first matching day', () => {
  const s = { ...base, frequency: 'biweekly' };
  const first = nextOccurrence(s, new Date('2026-12-14T00:00:00Z'));
  assert.equal(iso(first), '2026-12-20T15:00:00.000Z');
  assert.equal(iso(nextOccurrence(s, first)), '2027-01-03T15:00:00.000Z');
});

test('monthly: first occurrence on or after the start date, then every month', () => {
  const s = { frequency: 'monthly', startDate: '2026-12-14', dayOfMonth: 1, timeOfDay: '09:00', timezone: 'UTC' };
  const first = nextOccurrence(s, new Date('2026-12-14T00:00:00Z'));
  assert.equal(iso(first), '2027-01-01T09:00:00.000Z');
  assert.equal(iso(nextOccurrence(s, first)), '2027-02-01T09:00:00.000Z');
});

test('monthly day 31 clamps to the last day of shorter months', () => {
  const s = { frequency: 'monthly', startDate: '2027-01-01', dayOfMonth: 31, timeOfDay: '09:00', timezone: 'UTC' };
  const jan = nextOccurrence(s, new Date('2027-01-01T00:00:00Z'));
  assert.equal(iso(jan), '2027-01-31T09:00:00.000Z');
  const feb = nextOccurrence(s, jan);
  assert.equal(iso(feb), '2027-02-28T09:00:00.000Z');
  assert.equal(iso(nextOccurrence(s, feb)), '2027-03-31T09:00:00.000Z');
});

test('every 3 months steps a quarter', () => {
  const s = { frequency: 'quarterly', startDate: '2027-01-01', dayOfMonth: 1, timeOfDay: '09:00', timezone: 'UTC' };
  const q1 = nextOccurrence(s, new Date('2027-01-01T00:00:00Z'));
  assert.equal(iso(q1), '2027-01-01T09:00:00.000Z');
  assert.equal(iso(nextOccurrence(s, q1)), '2027-04-01T09:00:00.000Z');
});

test('custom interval counts days from the start date', () => {
  const s = { frequency: 'custom', intervalDays: 10, startDate: '2026-12-14', timeOfDay: '18:30', timezone: 'UTC' };
  const first = nextOccurrence(s, new Date('2026-12-14T00:00:00Z'));
  assert.equal(iso(first), '2026-12-14T18:30:00.000Z');
  assert.equal(iso(nextOccurrence(s, first)), '2026-12-24T18:30:00.000Z');
});

test('a long gap since the last run still lands on the next future occurrence', () => {
  const reference = new Date('2028-06-01T00:00:00Z');
  const next = nextOccurrence(base, reference);
  assert.ok(next.getTime() > reference.getTime());
  assert.ok(next.getTime() - reference.getTime() <= 7 * 86_400_000);
});

test('validateSchedule rejects incomplete or impossible schedules', () => {
  assert.equal(validateSchedule(base), null);
  assert.match(validateSchedule({ ...base, dayOfWeek: null }), /day of the week/i);
  assert.match(validateSchedule({ ...base, frequency: 'monthly', dayOfMonth: 32 }), /day of the month/i);
  assert.match(validateSchedule({ ...base, frequency: 'custom', intervalDays: 0 }), /Interval/);
  assert.match(validateSchedule({ ...base, timezone: 'Not/AZone' }), /time zone/i);
  assert.match(validateSchedule({ ...base, timeOfDay: '25:00' }), /time/i);
  assert.throws(() => nextOccurrence({ ...base, dayOfWeek: 9 }, new Date()), /day of the week/i);
});

test('AC14: snooze moves the reminder forward by the chosen time', () => {
  const now = new Date('2026-12-20T15:00:00Z');
  assert.equal(iso(snoozeUntil(now, 60)), '2026-12-20T16:00:00.000Z');
  assert.throws(() => snoozeUntil(now, 0));
});

test('AC14: skip drops one occurrence and keeps the schedule', () => {
  const current = new Date('2026-12-20T15:00:00Z');
  assert.equal(iso(skipOccurrence(base, current)), '2026-12-27T15:00:00.000Z');
});

// ---- AC13 processing -------------------------------------------------------------

const reminder = {
  ...base,
  id: 'r1',
  householdId: 'h1',
  listId: 'l1',
  productName: 'Milk',
  quantity: 2,
  unit: 'gal',
  categoryId: null,
  enabled: true,
  nextRun: '2026-12-20T15:00:00.000Z',
};
const now = new Date('2026-12-20T15:00:30Z');

function apply(reminders, plan) {
  return reminders.map((r) => {
    const u = plan.updates.find((x) => x.reminderId === r.id);
    return u ? { ...r, nextRun: u.nextRun } : r;
  });
}

test('AC13: a due reminder adds its product and advances next_run to the next occurrence', () => {
  const plan = planReminderRun([reminder], [], now);
  assert.equal(plan.inserts.length, 1);
  const { name, quantity, unit, listId } = plan.inserts[0];
  assert.deepEqual({ name, quantity, unit, listId }, { name: 'Milk', quantity: 2, unit: 'gal', listId: 'l1' });
  assert.equal(plan.updates[0].nextRun, '2026-12-27T15:00:00.000Z');
  assert.equal(plan.updates[0].expectedNextRun, '2026-12-20T15:00:00.000Z');
});

test('AC13: no insert when the product is already pending (case-insensitive, same unit), but next_run still advances', () => {
  const plan = planReminderRun([reminder], [{ listId: 'l1', name: '  MILK ', unit: 'GAL' }], now);
  assert.equal(plan.inserts.length, 0);
  assert.equal(plan.updates.length, 1);
});

test('AC13: a pending item with a different unit or on another list does not block the add', () => {
  assert.equal(planReminderRun([reminder], [{ listId: 'l1', name: 'Milk', unit: 'L' }], now).inserts.length, 1);
  assert.equal(planReminderRun([reminder], [{ listId: 'l2', name: 'Milk', unit: 'gal' }], now).inserts.length, 1);
});

test('AC13: disabled or not-yet-due reminders do nothing', () => {
  assert.deepEqual(planReminderRun([{ ...reminder, enabled: false }], [], now), { inserts: [], updates: [] });
  assert.deepEqual(planReminderRun([{ ...reminder, nextRun: '2026-12-27T15:00:00.000Z' }], [], now), {
    inserts: [],
    updates: [],
  });
  assert.deepEqual(planReminderRun([{ ...reminder, nextRun: null }], [], now), { inserts: [], updates: [] });
});

test('AC13: processing is idempotent - a repeated run with the same clock plans nothing', () => {
  const first = planReminderRun([reminder], [], now);
  const advanced = apply([reminder], first);
  assert.deepEqual(planReminderRun(advanced, [{ listId: 'l1', name: 'Milk', unit: 'gal' }], now), {
    inserts: [],
    updates: [],
  });
  // Even if the added item was purchased meanwhile, the advanced next_run prevents a re-add.
  assert.deepEqual(planReminderRun(advanced, [], now), { inserts: [], updates: [] });
});

test('AC13: two due reminders for the same product add it once', () => {
  const twin = { ...reminder, id: 'r2', nextRun: '2026-12-20T15:00:10.000Z' };
  const plan = planReminderRun([reminder, twin], [], now);
  assert.equal(plan.inserts.length, 1);
  assert.equal(plan.updates.length, 2);
});

test('AC15: reminders are advanced in their own household time zone', () => {
  const kolkata = { ...reminder, timezone: 'Asia/Kolkata', nextRun: '2026-12-20T03:30:00.000Z' };
  const plan = planReminderRun([kolkata], [], new Date('2026-12-20T03:31:00Z'));
  assert.equal(plan.updates[0].nextRun, '2026-12-27T03:30:00.000Z');
});
