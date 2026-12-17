// KAN-59 fix 6: the reminder toggle and schedule on the Edit item sheet.
// node --test cannot render .tsx, so the sheet is checked by source inspection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { applyItemReminderPlan, findItemReminders, itemReminderForm, planItemReminder } from '../lib/itemReminder.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const NOW = new Date('2027-01-04T12:00:00Z');
const ZONE = 'America/New_York';
const ITEM = { list_id: 'list-1', name: 'Milk', quantity: 3, unit: 'gallon', category_id: 'cat-1' };
const DETAILS = { name: 'Milk', quantity: 3, unit: 'gallon', categoryId: 'cat-1' };

const row = (extra = {}) => ({
  id: 'r1',
  household_id: 'house-1',
  list_id: 'list-1',
  product_name: 'Milk',
  quantity: 1,
  unit: 'gallon',
  category_id: null,
  frequency: 'weekly',
  interval_days: null,
  start_date: '2027-01-01',
  day_of_week: 2,
  day_of_month: null,
  time_of_day: '09:30:00',
  enabled: true,
  next_run: '2027-01-12T14:30:00.000Z',
  last_run: null,
  created_by: null,
  ...extra,
});

/** The sheet as opened on `rows`, then saved with the given changes. */
function plan(rows, { remind, draft = {}, details = {}, latest = rows, householdZone = ZONE } = {}) {
  const form = itemReminderForm(rows, ITEM, householdZone, ZONE, NOW);
  return planItemReminder({
    rows: latest,
    item: ITEM,
    details: { ...DETAILS, ...details },
    link: form.link,
    loaded: form.draft,
    draft: { ...form.draft, ...draft },
    remind: remind ?? form.remind,
    householdId: 'house-1',
    householdZone,
    timeZone: ZONE,
    now: NOW,
  });
}

// ---- Matching ---------------------------------------------------------------------

test('a reminder matches on list, product name and unit, ignoring case and spacing', () => {
  const rows = [
    row({ id: 'other-list', list_id: 'list-2' }),
    row({ id: 'other-unit', unit: 'bottle' }),
    row({ id: 'other-name', product_name: 'Oat milk' }),
    row({ id: 'hit', product_name: '  mILK ', unit: 'Gallon' }),
  ];
  assert.deepEqual(findItemReminders(rows, ITEM).map((r) => r.id), ['hit']);
});

test('an enabled reminder is preferred over a disabled one, then the oldest', () => {
  const rows = [row({ id: 'off', enabled: false }), row({ id: 'first' }), row({ id: 'second' })];
  assert.deepEqual(findItemReminders(rows, ITEM).map((r) => r.id), ['first', 'second', 'off']);
});

// ---- Loading ----------------------------------------------------------------------

test('an existing reminder loads into the fields on the user clock, as MM/DD/YYYY', () => {
  const form = itemReminderForm([row({ time_of_day: '14:30:00' })], ITEM, 'UTC', ZONE, NOW);
  assert.equal(form.link.id, 'r1');
  assert.equal(form.remind, true);
  assert.equal(form.draft.timeOfDay, '09:30');
  assert.equal(form.draft.startDate, '01/01/2027');
  assert.equal(form.draft.dayOfWeek, 2);
});

test('a disabled reminder loads its schedule with the toggle off', () => {
  const form = itemReminderForm([row({ enabled: false })], ITEM, ZONE, ZONE, NOW);
  assert.equal(form.link.id, 'r1');
  assert.equal(form.remind, false);
  assert.equal(form.draft.timeOfDay, '09:30');
});

test('without a reminder the toggle is off and the defaults start today', () => {
  const form = itemReminderForm([], ITEM, ZONE, ZONE, NOW);
  assert.equal(form.link, null);
  assert.equal(form.remind, false);
  assert.equal(form.draft.startDate, '01/04/2027');
});

// ---- Saving -----------------------------------------------------------------------

test('toggle on with no reminder creates one from the item and the entered schedule', () => {
  const result = plan([], { remind: true, draft: { timeOfDay: '18:00' }, details: { quantity: 2 } });
  assert.equal(result.error, null);
  assert.equal(result.action.type, 'save');
  assert.equal(result.action.id, null);
  const { payload } = result.action;
  assert.equal(payload.household_id, 'house-1');
  assert.equal(payload.list_id, 'list-1');
  assert.equal(payload.product_name, 'Milk');
  assert.equal(payload.quantity, 2);
  assert.equal(payload.unit, 'gallon');
  assert.equal(payload.category_id, 'cat-1');
  assert.equal(payload.time_of_day, '18:00');
  assert.equal(payload.enabled, true);
  assert.ok(payload.next_run);
});

test('toggle on with a reminder updates it instead of creating another', () => {
  const result = plan([row()], { draft: { timeOfDay: '18:00' } });
  assert.equal(result.action.type, 'save');
  assert.equal(result.action.id, 'r1');
  assert.equal(result.action.payload.time_of_day, '18:00');
});

test('a changed name and unit follow onto the reminder; untouched amounts are kept', () => {
  const result = plan([row()], { details: { name: 'Whole milk', unit: 'bottle' } });
  const { id, payload } = result.action;
  assert.equal(id, 'r1');
  assert.equal(payload.product_name, 'Whole milk');
  assert.equal(payload.unit, 'bottle');
  // The list row's quantity (3) is what is on the list now, not what the reminder adds.
  assert.equal(payload.quantity, 1);
  assert.equal(payload.category_id, null);
  // The schedule was not touched, so a snooze or skip survives.
  assert.equal(payload.next_run, '2027-01-12T14:30:00.000Z');
  assert.equal(payload.time_of_day, '09:30:00');
});

test('a changed quantity and category follow onto the reminder', () => {
  const { payload } = plan([row()], { details: { quantity: 5, categoryId: 'cat-2' } }).action;
  assert.equal(payload.quantity, 5);
  assert.equal(payload.category_id, 'cat-2');
});

test('saving with nothing changed leaves the reminder alone', () => {
  assert.deepEqual(plan([row()]).action, { type: 'none' });
  assert.deepEqual(plan([]).action, { type: 'none' });
  assert.deepEqual(plan([row({ enabled: false })]).action, { type: 'none' });
});

test('turning the toggle on again re-enables the reminder with a fresh next run', () => {
  const stored = row({ enabled: false, next_run: '2026-01-06T14:30:00.000Z' });
  const { id, payload } = plan([stored], { remind: true }).action;
  assert.equal(id, 'r1');
  assert.equal(payload.enabled, true);
  assert.ok(new Date(payload.next_run) > NOW);
});

test('turning the toggle off disables every enabled matching reminder', () => {
  const rows = [row(), row({ id: 'r2' }), row({ id: 'r3', enabled: false })];
  const result = plan(rows, { remind: false, draft: { startDate: 'junk' } });
  assert.equal(result.error, null);
  assert.deepEqual(result.action, { type: 'disable', ids: ['r1', 'r2'] });
});

test('renaming onto a product that already has a reminder updates that one', () => {
  const rows = [row({ id: 'eggs', product_name: 'Eggs' })];
  const result = plan(rows, { remind: true, details: { name: 'eggs' } });
  assert.equal(result.action.id, 'eggs');
});

test('a bad date or time is reported in plain words while the toggle is on', () => {
  const date = plan([], { remind: true, draft: { startDate: '02/30/2027' } });
  assert.equal(date.error, 'That date does not exist');
  assert.equal(date.action, null);
  const time = plan([row()], { draft: { timeOfDay: '25:00' } });
  assert.ok(time.error);
  assert.equal(time.action, null);
});

test('the plan is applied by saving, disabling or doing nothing', async () => {
  const calls = [];
  const store = {
    saveReminder: async (...args) => void calls.push(['save', ...args]),
    patchReminder: async (...args) => void calls.push(['patch', ...args]),
  };
  await applyItemReminderPlan({ type: 'none' }, store);
  await applyItemReminderPlan({ type: 'save', id: 'r1', payload: { a: 1 } }, store);
  await applyItemReminderPlan({ type: 'disable', ids: ['r1', 'r2'] }, store);
  assert.deepEqual(calls, [
    ['save', 'r1', { a: 1 }],
    ['patch', 'r1', { enabled: false }],
    ['patch', 'r2', { enabled: false }],
  ]);
});

// ---- Wiring -----------------------------------------------------------------------

test('Edit item has the reminder toggle and the shared schedule fields', () => {
  const sheet = read('components/EditItemSheet.tsx');
  assert.match(sheet, /accessibilityLabel="Set a reminder"/);
  assert.match(sheet, /<ScheduleFields draft=\{reminder\.draft\} timeZone=\{reminder\.timeZone\}/);
  assert.match(sheet, /useUserTimeZone\(\)/);
  assert.match(sheet, /fetchReminders\(householdId\)/);
  assert.match(sheet, /planItemReminder\(/);
  assert.match(sheet, /applyItemReminderPlan\(/);
  // The concurrency check and unit controls are still there.
  assert.match(sheet, /Number\(saved\.quantity\)/);
  assert.match(sheet, /<QuantityFields/);
});
