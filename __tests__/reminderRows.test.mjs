import assert from 'node:assert/strict';
import test from 'node:test';

import { formatTimeOfDay } from '../lib/format.ts';
import {
  describeSchedule,
  nextRunOnEnable,
  nextRunOnSkip,
  nextRunOnSnooze,
  scheduleFromRow,
  todayInZone,
} from '../lib/reminderRows.ts';

const row = {
  frequency: 'weekly',
  interval_days: null,
  start_date: '2026-12-14',
  day_of_week: 0,
  day_of_month: null,
  time_of_day: '09:00:00',
};

test('AC12: schedule summaries read naturally for every frequency', () => {
  assert.equal(describeSchedule(row), 'Weekly on Sunday at 9:00 AM');
  assert.equal(describeSchedule({ ...row, frequency: 'biweekly', day_of_week: 3, time_of_day: '18:30' }), 'Every 2 weeks on Wednesday at 6:30 PM');
  assert.equal(describeSchedule({ ...row, frequency: 'monthly', day_of_month: 1 }), 'Monthly on day 1 at 9:00 AM');
  assert.equal(describeSchedule({ ...row, frequency: 'quarterly', day_of_month: 15, time_of_day: '12:00' }), 'Every 3 months on day 15 at 12:00 PM');
  assert.equal(describeSchedule({ ...row, frequency: 'custom', interval_days: 10, time_of_day: '00:05' }), 'Every 10 days at 12:05 AM');
  assert.equal(formatTimeOfDay('09:00'), '9:00 AM');
});

test('AC15: the stored row becomes a schedule in the household time zone', () => {
  const schedule = scheduleFromRow(row, 'America/Chicago');
  assert.equal(schedule.timezone, 'America/Chicago');
  assert.equal(schedule.timeOfDay, '09:00');
  assert.equal(nextRunOnEnable(schedule, new Date('2026-12-14T00:00:00Z')), '2026-12-20T15:00:00.000Z');
});

test('AC15: "today" is the calendar day in the household zone, not UTC', () => {
  const instant = new Date('2026-12-14T03:00:00Z');
  assert.equal(todayInZone(instant, 'UTC'), '2026-12-14');
  assert.equal(todayInZone(instant, 'America/Los_Angeles'), '2026-12-13');
  assert.equal(todayInZone(instant, 'Pacific/Auckland'), '2026-12-14');
});

test('AC14: snooze sets next_run to now plus the snooze length', () => {
  assert.equal(nextRunOnSnooze(new Date('2026-12-20T15:00:00Z'), 180), '2026-12-20T18:00:00.000Z');
});

test('AC14: skip moves past the pending occurrence; with a stale next_run it skips from now', () => {
  const schedule = scheduleFromRow(row, 'America/Chicago');
  const now = new Date('2026-12-14T00:00:00Z');
  assert.equal(nextRunOnSkip(schedule, '2026-12-20T15:00:00.000Z', now), '2026-12-27T15:00:00.000Z');
  assert.equal(nextRunOnSkip(schedule, null, now), '2026-12-20T15:00:00.000Z');
  assert.equal(nextRunOnSkip(schedule, '2026-12-01T15:00:00.000Z', now), '2026-12-20T15:00:00.000Z');
});
