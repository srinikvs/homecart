// TestFlight 1.0.0 (3) feedback: expiry, household zones, new migrations and Home layout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { addDays, asksForExpiry, expiryLabel, supportsExpiry } from '../lib/shelf.ts';
import { canonicalHouseholdZone, HOUSEHOLD_ZONES, householdZoneLabel, normalizeTimeZone } from '../lib/timeZone.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('expiry labels count whole days, across months and years', () => {
  assert.equal(expiryLabel('2026-12-22', '2026-12-22'), 'Expires today');
  assert.equal(expiryLabel('2026-12-23', '2026-12-22'), 'Expires in 1 day');
  assert.equal(expiryLabel('2027-01-01', '2026-12-30'), 'Expires in 2 days');
  assert.equal(expiryLabel('2026-12-19', '2026-12-22'), 'Expired 3 days ago');
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
});

test('only food asks for an expiry date, and only once the column exists', () => {
  for (const name of ['Vegetables', 'Dairy & Eggs', 'Indian Groceries', 'Other']) assert.equal(asksForExpiry(name), true, name);
  for (const name of ['Paper Products', 'Personal Care', 'Cleaning']) assert.equal(asksForExpiry(name), false, name);
  assert.equal(supportsExpiry({ expires_on: null }), true);
  assert.equal(supportsExpiry({}), false);
});

test('the household zones are real US and India zones', () => {
  for (const { value } of HOUSEHOLD_ZONES) {
    assert.equal(normalizeTimeZone(value), value);
    assert.match(value, /^(America|Pacific)\/|^Asia\/Kolkata$/);
  }
  assert.equal(canonicalHouseholdZone('Asia/Calcutta'), 'Asia/Kolkata');
  assert.equal(householdZoneLabel('Asia/Calcutta'), 'India (Kolkata)');
  assert.equal(householdZoneLabel('UTC'), 'UTC');
});

test('the new migrations add the category and the expiry columns', () => {
  const category = read('supabase/migrations/20261222120000_indian_groceries_category.sql');
  assert.match(category, /values \('Indian Groceries', 9\)/);
  assert.match(category, /set sort_order = 10 where name = 'Other'/);
  const expiry = read('supabase/migrations/20261222120100_item_expiry.sql');
  assert.match(expiry, /add column if not exists expires_on date/);
  assert.match(expiry, /if old\.checked and not new\.checked then\s+new\.expires_on := null;\s+new\.used_up_at := null;/);
});

test('Home shows Upcoming reminders below Quick Add Item', () => {
  const home = read('app/(app)/home.tsx');
  assert.ok(home.indexOf('label="Quick Add Item"') < home.indexOf('title="Upcoming reminders"'));
});
