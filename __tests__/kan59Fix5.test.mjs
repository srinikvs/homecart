// KAN-59 fix 5: MM/DD/YYYY dates, the user's time zone and the unit presets.
// node --test cannot render .tsx, so the screens are checked by source inspection.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { isoToUsDate, maskDateInput, usDateError, usToIsoDate } from '../lib/dates.ts';
import { loadProfileTimeZone, saveProfileTimeZone } from '../lib/profileTimeZone.ts';
import { buildReminderPayload, emptyReminderDraft, keepStoredSchedule } from '../lib/reminderForm.ts';
import { nextOccurrence } from '../lib/reminders.ts';
import { convertSchedule, rowInZone } from '../lib/scheduleZone.ts';
import { UNIT_OPTIONS } from '../lib/suggestions.ts';
import { normalizeTimeZone, pickTimeZone, zoneLabel } from '../lib/timeZone.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// ---- Dates ------------------------------------------------------------------------

test('ISO dates show as MM/DD/YYYY and round trip', () => {
  for (const iso of ['2026-12-17', '2027-01-05', '2028-02-29', '2027-12-31']) {
    assert.equal(usToIsoDate(isoToUsDate(iso)), iso);
  }
  assert.equal(isoToUsDate('2027-01-05'), '01/05/2027');
  assert.equal(usToIsoDate(' 12/21/2027 '), '2027-12-21');
  // Anything that is not an ISO date is left as it is rather than rearranged.
  assert.equal(isoToUsDate('soon'), 'soon');
});

test('impossible or badly formed dates are rejected with a plain message', () => {
  for (const bad of ['02/30/2027', '02/29/2027', '04/31/2027', '13/01/2027', '00/10/2027', '01/00/2027']) {
    assert.equal(usToIsoDate(bad), null, bad);
    assert.equal(usDateError(bad), 'That date does not exist', bad);
  }
  for (const bad of ['', '2027-12-21', '1/5/2027', '12/21/27', 'abc', '12/21/0000']) {
    assert.equal(usToIsoDate(bad), null, bad);
    assert.ok(usDateError(bad), bad);
  }
  assert.equal(usDateError('2027-12-21'), 'Enter the date as MM/DD/YYYY');
  assert.equal(usDateError('02/29/2028'), null);
});

test('the date mask adds slashes while typing and never blocks deleting', () => {
  const type = (keys) => [...keys].reduce((value, key) => maskDateInput(value + key, value), '');
  assert.equal(type('12212027'), '12/21/2027');
  assert.equal(type('1/5/2027'), '01/05/2027');
  assert.equal(type('12/21/2027'), '12/21/2027');
  assert.equal(type('122120279'), '12/21/2027');
  assert.equal(maskDateInput('12212027', ''), '12/21/2027');
  // Deletions and mid-text edits are kept as typed.
  assert.equal(maskDateInput('12', '12/'), '12');
  assert.equal(maskDateInput('1/21/2027', '12/21/2027'), '1/21/2027');
});

// ---- Time zones -------------------------------------------------------------------

test('only real IANA zone names are accepted', () => {
  assert.equal(normalizeTimeZone(' America/Chicago '), 'America/Chicago');
  assert.equal(normalizeTimeZone('america/new_york'), 'America/New_York');
  assert.equal(normalizeTimeZone('Asia/Kolkata'), 'Asia/Kolkata');
  assert.equal(normalizeTimeZone('UTC'), 'UTC');
  for (const bad of ['', 'Mars/Base', 'EST', '+05:00', 'Chicago', null, undefined]) {
    assert.equal(normalizeTimeZone(bad), null, String(bad));
  }
});

test('the saved zone wins, then the device, then the household, then UTC', () => {
  const all = { saved: 'Asia/Tokyo', device: 'America/Chicago', household: 'Europe/Paris' };
  assert.equal(pickTimeZone(all), 'Asia/Tokyo');
  assert.equal(pickTimeZone({ ...all, saved: null }), 'America/Chicago');
  assert.equal(pickTimeZone({ ...all, saved: 'nope', device: undefined }), 'Europe/Paris');
  assert.equal(pickTimeZone({}), 'UTC');
});

test('UTC is never shown as a zone name', () => {
  for (const zone of ['UTC', 'Etc/UTC', 'Etc/GMT', 'GMT', 'Etc/Universal']) assert.equal(zoneLabel(zone), '', zone);
  assert.equal(zoneLabel('America/New_York'), 'America/New_York');
});

const weekly = (timezone, extra = {}) => ({
  frequency: 'weekly',
  intervalDays: null,
  startDate: '2027-03-07',
  dayOfWeek: 0,
  dayOfMonth: null,
  timeOfDay: '09:00',
  timezone,
  ...extra,
});
const runs = (schedule, from, count) => {
  const out = [];
  let after = new Date(from);
  for (let i = 0; i < count; i += 1) {
    after = nextOccurrence(schedule, after);
    out.push(after.toISOString());
  }
  return out;
};

test('local 9:00 stays 9:00 across the New York spring forward', () => {
  assert.deepEqual(runs(weekly('America/New_York'), '2027-03-01T00:00:00Z', 2), [
    '2027-03-07T14:00:00.000Z',
    '2027-03-14T13:00:00.000Z',
  ]);
});

test('local 9:00 stays 9:00 across the New York fall back', () => {
  assert.deepEqual(runs(weekly('America/New_York', { startDate: '2027-10-31' }), '2027-10-01T00:00:00Z', 2), [
    '2027-10-31T13:00:00.000Z',
    '2027-11-07T14:00:00.000Z',
  ]);
});

test('a zone without DST keeps the same UTC time all year', () => {
  assert.deepEqual(runs(weekly('Asia/Kolkata'), '2027-03-01T00:00:00Z', 2), [
    '2027-03-07T03:30:00.000Z',
    '2027-03-14T03:30:00.000Z',
  ]);
});

test('converting between zones keeps the instant of the next run', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  const chicago = weekly('America/Chicago');
  const ny = convertSchedule(chicago, 'America/Chicago', 'America/New_York', now);
  assert.equal(ny.timeOfDay, '10:00');
  assert.equal(ny.startDate, '2027-03-07');
  // Both zones change clocks together, so every later run matches too.
  assert.deepEqual(runs(ny, now, 20), runs(chicago, now, 20));
});

test('conversion uses the offset in force at the next run', () => {
  const winter = convertSchedule(weekly('America/New_York', { startDate: '2027-01-03' }), 'America/New_York', 'UTC', new Date('2027-01-01T00:00:00Z'));
  const summer = convertSchedule(weekly('America/New_York', { startDate: '2027-06-06' }), 'America/New_York', 'UTC', new Date('2027-06-01T00:00:00Z'));
  assert.equal(winter.timeOfDay, '14:00');
  assert.equal(summer.timeOfDay, '13:00');
});

test('a conversion that crosses midnight moves the weekday and start date, and back again', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  const local = weekly('Asia/Tokyo', { startDate: '2027-01-03', timeOfDay: '07:00' });
  const utc = convertSchedule(local, 'Asia/Tokyo', 'UTC', now);
  assert.deepEqual([utc.startDate, utc.dayOfWeek, utc.timeOfDay], ['2027-01-02', 6, '22:00']);
  assert.deepEqual(runs(utc, now, 8), runs(local, now, 8));
  assert.deepEqual(convertSchedule(utc, 'UTC', 'Asia/Tokyo', now), local);
});

test('monthly on the 1st and quarterly survive a date change', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  for (const frequency of ['monthly', 'quarterly']) {
    const local = { ...weekly('Asia/Tokyo'), frequency, dayOfWeek: null, dayOfMonth: 1, startDate: '2027-01-15', timeOfDay: '07:00' };
    const utc = convertSchedule(local, 'Asia/Tokyo', 'UTC', now);
    assert.equal(utc.dayOfMonth, 31, frequency);
    assert.deepEqual(runs(utc, now, 6), runs(local, now, 6), frequency);
  }
});

test('converting a zone to itself changes nothing', () => {
  const s = weekly('America/New_York', { startDate: '2027-03-14', timeOfDay: '02:30' });
  assert.deepEqual(convertSchedule(s, 'America/New_York', 'America/New_York', new Date('2027-03-01T00:00:00Z')), s);
});

// ---- Reminder form ----------------------------------------------------------------

const NOW = new Date('2026-12-17T12:00:00Z');
const draftFor = (extra = {}) => ({ ...emptyReminderDraft('2026-12-20'), productName: 'Milk', listId: 'l1', ...extra });
const row = (payload) => ({ ...payload, id: 'r1', last_run: null, created_by: null, time_of_day: `${payload.time_of_day}:00` });

test('the form shows MM/DD/YYYY and stores YYYY-MM-DD', () => {
  assert.equal(draftFor().startDate, '12/20/2026');
  const built = buildReminderPayload(draftFor({ startDate: '01/03/2027' }), 'h1', 'UTC', NOW);
  assert.equal(built.payload.start_date, '2027-01-03');
  assert.equal(buildReminderPayload(draftFor({ startDate: '02/30/2027' }), 'h1', 'UTC', NOW).error, 'That date does not exist');
});

test('the typed time is the user local time; storage stays on the household clock', () => {
  const { payload } = buildReminderPayload(draftFor(), 'h1', 'UTC', NOW, 'America/New_York');
  assert.equal(payload.next_run, '2026-12-20T14:00:00.000Z');
  assert.equal(payload.time_of_day, '14:00');
  assert.equal(payload.start_date, '2026-12-20');
  const shown = rowInZone(row(payload), 'UTC', 'America/New_York', NOW);
  assert.equal(shown.time_of_day, '09:00');
  assert.equal(shown.day_of_week, 0);
});

test('an existing reminder that is not rescheduled keeps its stored columns and next run', () => {
  const stored = row(buildReminderPayload(draftFor(), 'h1', 'UTC', NOW).payload);
  const loaded = draftFor({ startDate: '12/20/2026', timeOfDay: '04:00' });
  const edited = { ...loaded, productName: 'Oat milk' };
  // Months later the offset differs, so a plain rebuild would move the stored time.
  const later = new Date('2027-06-01T12:00:00Z');
  const rebuilt = buildReminderPayload(edited, 'h1', 'UTC', later, 'America/New_York').payload;
  const kept = keepStoredSchedule(stored, loaded, edited, rebuilt);
  assert.equal(kept.product_name, 'Oat milk');
  assert.equal(kept.time_of_day.slice(0, 5), '09:00');
  assert.equal(kept.start_date, stored.start_date);
  assert.equal(kept.next_run, stored.next_run);

  const moved = { ...loaded, timeOfDay: '05:00' };
  const next = buildReminderPayload(moved, 'h1', 'UTC', later, 'America/New_York').payload;
  assert.equal(keepStoredSchedule(stored, loaded, moved, next), next);
});

// ---- Profile ----------------------------------------------------------------------

/** Records the calls a supabase-js query chain receives and answers with `result`. */
function fakeClient(result) {
  const calls = [];
  const chain = new Proxy(
    {},
    {
      get(_, name) {
        if (name === 'then') return (resolve) => resolve(result);
        return (...args) => (calls.push([name, ...args]), chain);
      },
    },
  );
  return { calls, from: (table) => (calls.push(['from', table]), chain) };
}

test('a missing timezone column is reported, not thrown', async () => {
  for (const code of ['42703', 'PGRST204']) {
    const client = fakeClient({ data: null, error: { code, message: 'no column' } });
    assert.deepEqual(await loadProfileTimeZone(client, 'u1', 'Asia/Tokyo'), { supported: false, saved: null });
    assert.equal(await saveProfileTimeZone(client, 'u1', 'Asia/Tokyo'), false);
  }
  const broken = fakeClient({ data: null, error: { code: '500', message: 'boom' } });
  await assert.rejects(loadProfileTimeZone(broken, 'u1', 'Asia/Tokyo'));
});

test('the detected zone is saved only when none is saved', async () => {
  const empty = fakeClient({ data: { timezone: null }, error: null });
  assert.deepEqual(await loadProfileTimeZone(empty, 'u1', 'Asia/Tokyo'), { supported: true, saved: 'Asia/Tokyo' });
  assert.deepEqual(empty.calls.find(([name]) => name === 'update'), ['update', { timezone: 'Asia/Tokyo' }]);
  // The database condition also refuses to overwrite a choice saved meanwhile.
  assert.ok(empty.calls.some(([name, column, value]) => name === 'is' && column === 'timezone' && value === null));
  assert.ok(empty.calls.some(([name, column, value]) => name === 'eq' && column === 'id' && value === 'u1'));

  const chosen = fakeClient({ data: { timezone: 'Europe/Paris' }, error: null });
  assert.deepEqual(await loadProfileTimeZone(chosen, 'u1', 'Asia/Tokyo'), { supported: true, saved: 'Europe/Paris' });
  assert.ok(!chosen.calls.some(([name]) => name === 'update'));

  const unknown = fakeClient({ data: { timezone: null }, error: null });
  assert.deepEqual(await loadProfileTimeZone(unknown, 'u1', null), { supported: true, saved: null });
  assert.ok(!unknown.calls.some(([name]) => name === 'update'));
});

// ---- Units, screens and migration --------------------------------------------------

test('unit presets are exactly the new list and the custom field stays', () => {
  assert.deepEqual([...UNIT_OPTIONS], ['gallon', 'dozen', 'pack', 'bottle', 'Lbs', 'Oz', 'Kg(s)']);
  const fields = read('components/QuantityFields.tsx');
  assert.match(fields, /label="Unit \(or type your own\)"/);
  assert.match(fields, /selected=\{values\.unit === unit\}/);
});

test('the schedule form asks for MM/DD/YYYY and never labels the zone UTC', () => {
  const source = read('components/ScheduleFields.tsx');
  assert.match(source, /label="Start date \(MM\/DD\/YYYY\)"/);
  assert.match(source, /maskDateInput/);
  assert.match(source, /error=\{dateError\}/);
  assert.match(source, /zoneLabel\(timeZone\)/);
  assert.doesNotMatch(source, /YYYY-MM-DD|UTC/);
  assert.match(read('app/(app)/reminders/index.tsx'), /zoneLabel\(timeZone\)/);
});

test('reminder screens use the user time zone', () => {
  for (const file of [
    'app/(app)/reminders/edit.tsx',
    'app/(app)/reminders/index.tsx',
    'app/(app)/home.tsx',
    'components/AddProductSheet.tsx',
  ]) {
    assert.match(read(file), /useUserTimeZone\(\)/, file);
  }
});

test('phones detect the zone with expo-localization, web with Intl', () => {
  assert.match(read('lib/detectTimeZone.native.ts'), /getCalendars\(\)/);
  assert.match(read('lib/detectTimeZone.ts'), /Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone/);
});

test('Family & Settings has an editable, validated user time zone', () => {
  const family = read('app/(app)/family.tsx');
  assert.match(family, /label="Time zone"/);
  assert.match(family, /normalizeTimeZone\(/);
  assert.match(family, /label="Household time zone"/);
});

test('the migration only adds the profile time zone column', () => {
  const dir = new URL('../supabase/migrations/', import.meta.url);
  const name = '20251217130000_profile_timezone.sql';
  assert.equal(readdirSync(dir).sort().at(-1), name);
  const sql = readFileSync(new URL(name, dir), 'utf8').replace(/--.*$/gm, '');
  const statements = sql.split(';').map((s) => s.trim()).filter(Boolean);
  assert.ok(statements.length > 0);
  for (const s of statements) assert.match(s, /^alter table public\.profiles\s/i);
  assert.match(sql, /add column if not exists timezone text/i);
  assert.doesNotMatch(sql, /\b(policy|grant|revoke|drop column|disable|update|delete|insert)\b/i);
});
