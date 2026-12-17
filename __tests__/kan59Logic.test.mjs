import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { HOME_ROUTE, ONBOARDING_ROUTE, SIGN_IN_ROUTE, getAuthRedirect } from '../lib/authGuard.ts';
import { filterItems, groupByCategory } from '../lib/categories.ts';
import { isNetworkError, isSessionError, userMessage } from '../lib/errorText.ts';
import { groupHistory } from '../lib/history.ts';
import { greetingFor, recentPending, splitUpcoming } from '../lib/home.ts';
import { buildInviteLink, parseInviteCode } from '../lib/invite.ts';
import { displayNameUpdate, initials } from '../lib/members.ts';
import { parseAuthCallback } from '../lib/oauth.ts';
import { buildReminderPayload, emptyReminderDraft, keepNextRun } from '../lib/reminderForm.ts';
import { canStepDown, pickList, purchasedCount, stepQuantity } from '../lib/shopping.ts';
import { COMMON_SUGGESTIONS, buildSuggestions } from '../lib/suggestions.ts';

const signedIn = { hasSession: true, loading: false };
const signedOut = { hasSession: false, loading: false };

test('AC29 signed-out tab and onboarding routes go to Sign in', () => {
  const routes = [['(app)', 'home'], ['(app)', 'lists'], ['(app)', 'reminders'], ['(app)', 'history'], ['(app)', 'family'], ['onboarding']];
  for (const segments of routes) {
    assert.equal(getAuthRedirect({ ...signedOut, segments }), SIGN_IN_ROUTE, segments.join('/'));
  }
});

test('AC29 signed-in without a household is sent to onboarding from tab routes', () => {
  assert.equal(getAuthRedirect({ ...signedIn, membership: 'none', segments: ['(app)', 'history'] }), ONBOARDING_ROUTE);
  assert.equal(getAuthRedirect({ ...signedIn, membership: 'none', segments: ['onboarding'] }), null);
});

test('AC29 signed-in with a household, or an unresolved lookup, stays on tabs', () => {
  for (const membership of ['member', 'loading', 'error']) {
    assert.equal(getAuthRedirect({ ...signedIn, membership, segments: ['(app)', 'home'] }), null, membership);
  }
  assert.equal(getAuthRedirect({ ...signedIn, membership: 'member', segments: ['(auth)', 'sign-in'] }), HOME_ROUTE);
});

test('AC12 greeting follows the household time zone', () => {
  const at = new Date('2026-12-16T15:00:00Z');
  assert.equal(greetingFor(at, 'America/Chicago'), 'Good morning'); // 09:00
  assert.equal(greetingFor(at, 'Europe/Berlin'), 'Good afternoon'); // 16:00
  assert.equal(greetingFor(at, 'Asia/Kolkata'), 'Good evening'); // 20:30
  assert.equal(greetingFor(at, 'Not/AZone'), 'Good afternoon'); // falls back to UTC
});

const rem = (id, frequency, next_run, extra = {}) => ({ id, frequency, next_run, enabled: true, interval_days: null, ...extra });

test('AC12 upcoming reminders split into weekly, monthly and custom, soonest first', () => {
  const out = splitUpcoming([
    rem('q', 'quarterly', '2027-01-02T00:00:00Z'),
    rem('b', 'biweekly', '2026-12-30T00:00:00Z'),
    rem('w', 'weekly', '2026-12-20T00:00:00Z'),
    rem('m', 'monthly', '2027-01-01T00:00:00Z'),
    rem('c', 'custom', '2026-12-21T00:00:00Z', { interval_days: 10 }),
    rem('off', 'weekly', null, { enabled: false }),
  ]);
  assert.deepEqual(out.weekly.map((r) => r.id), ['w', 'b']);
  assert.deepEqual(out.monthly.map((r) => r.id), ['m', 'q']);
  assert.deepEqual(out.custom.map((r) => r.id), ['c']);
});

test('AC12 recently added shows the latest pending items without mutating input', () => {
  const rows = [
    { id: 'a', checked: false, created_at: '2026-12-01T00:00:00Z' },
    { id: 'b', checked: true, created_at: '2026-12-03T00:00:00Z' },
    { id: 'c', checked: false, created_at: '2026-12-02T00:00:00Z' },
  ];
  assert.deepEqual(recentPending(rows, 5).map((r) => r.id), ['c', 'a']);
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b', 'c']);
});

test('AC15 search, filter and category sort order', () => {
  const cats = [
    { id: 'd', name: 'Dairy & Eggs', sort_order: 3 },
    { id: 'v', name: 'Vegetables', sort_order: 1 },
    { id: 'o', name: 'Other', sort_order: 9 },
  ];
  const items = [
    { name: 'Milk', checked: false, category_id: 'd' },
    { name: 'Kale', checked: true, category_id: 'v' },
    { name: 'Tape', checked: false, category_id: null },
  ];
  assert.deepEqual(groupByCategory(items, cats).map((s) => s.title), ['Vegetables', 'Dairy & Eggs', 'Other']);
  assert.deepEqual(filterItems(items, { text: 'mi', status: 'all', categoryId: null }).map((i) => i.name), ['Milk']);
  assert.equal(purchasedCount(items), 1);
});

test('AC15 / UI-06 quantity stepper changes by 1 and minus never goes below 1', () => {
  assert.deepEqual(stepQuantity(2, 1), { kind: 'set', quantity: 3 });
  assert.deepEqual(stepQuantity(0, 1), { kind: 'set', quantity: 1 });
  assert.deepEqual(stepQuantity(3, -1), { kind: 'set', quantity: 2 });
  assert.deepEqual(stepQuantity(2, -1), { kind: 'set', quantity: 1 });
  assert.deepEqual(stepQuantity(1.5, -1), { kind: 'set', quantity: 1 });
  assert.deepEqual(stepQuantity(1, -1), { kind: 'atMinimum' });
  assert.deepEqual(stepQuantity(0.5, -1), { kind: 'atMinimum' });
  assert.equal(canStepDown(2), true);
  assert.equal(canStepDown(1.5), true);
  assert.equal(canStepDown(1), false);
  assert.equal(canStepDown(0.5), false);
});

test('UI-06 minus at 1 does not open the delete sheet; only the trash button does', () => {
  const list = readFileSync(new URL('../components/ShoppingList.tsx', import.meta.url), 'utf8');
  assert.match(list, /if \(result\.kind === 'atMinimum'\) return;/);
  assert.doesNotMatch(list, /confirmDelete/);
  assert.equal((list.match(/setDeleting\(item\)/g) ?? []).length, 1);
  assert.match(list, /onDelete=\{\(\) => setDeleting\(item\)\}/);
  const row = readFileSync(new URL('../components/ItemRow.tsx', import.meta.url), 'utf8');
  assert.match(row, /canDecrease=\{canStepDown\(Number\(item\.quantity\)\)\}/);
  const stepper = readFileSync(new URL('../components/ui/Stepper.tsx', import.meta.url), 'utf8');
  assert.match(stepper, /disabled=\{disabled \|\| !canDecrease\}/);
});

test('AC13 one shared list by default: the selected list, else the first', () => {
  const lists = [{ id: '1' }, { id: '2' }];
  assert.equal(pickList(lists, null).id, '1');
  assert.equal(pickList(lists, '2').id, '2');
  assert.equal(pickList(lists, 'gone').id, '1');
  assert.equal(pickList([], null), null);
});

test('AC13 suggestions: household past items first, then the common list, deduped', () => {
  const out = buildSuggestions(['Oat milk', 'Milk', 'milk ', 'Coffee'], '', 50).map((s) => s.name);
  assert.deepEqual(out.slice(0, 3), ['Oat milk', 'Milk', 'Coffee']);
  assert.equal(out.filter((n) => n.toLowerCase() === 'milk').length, 1);
  assert.ok(out.indexOf('Coffee') < out.indexOf('vegetables'));
  assert.deepEqual(buildSuggestions(['Oat milk'], 'milk', 5).map((s) => s.name), ['Oat milk', 'milk']);
  assert.equal(COMMON_SUGGESTIONS.length, 13);
  assert.equal(COMMON_SUGGESTIONS.find((s) => s.name === 'milk').category, 'Dairy & Eggs');
});

test('AC20 history grouped by date in the household time zone, newest first', () => {
  const rows = [
    { id: 'old', checked: true, purchased_at: '2026-12-14T12:00:00Z' },
    { id: 'late', checked: true, purchased_at: '2026-12-16T03:00:00Z' },
    { id: 'pending', checked: false, purchased_at: null },
    { id: 'early', checked: true, purchased_at: '2026-12-15T20:00:00Z' },
  ];
  const groups = groupHistory(rows, 'America/Chicago');
  assert.deepEqual(groups.map((g) => g.dateKey), ['2026-12-15', '2026-12-14']);
  assert.deepEqual(groups[0].data.map((r) => r.id), ['late', 'early']);
});

test('AC11 invite links carry the code; junk codes are rejected', () => {
  assert.equal(parseInviteCode(' AB12cd34 '), 'ab12cd34');
  assert.equal(parseInviteCode(['ab12cd34']), 'ab12cd34');
  for (const bad of ['', undefined, 'a b', '<x>', 'a'.repeat(65)]) assert.equal(parseInviteCode(bad), null);
  assert.equal(buildInviteLink('ab12', null), 'homecart://join?code=ab12');
  assert.equal(buildInviteLink('ab12', 'https://homecart-dev.pages.dev'), 'https://homecart-dev.pages.dev/join?code=ab12');
});

test('AC16 member initials and social display-name fallback', () => {
  assert.equal(initials('Sam Lee'), 'SL');
  assert.equal(initials('sam'), 'S');
  assert.equal(initials('  '), '?');
  assert.equal(displayNameUpdate('sam.lee', 'sam.lee@example.test', 'Sam Lee'), 'Sam Lee');
  assert.equal(displayNameUpdate('Sammy', 'sam.lee@example.test', 'Sam Lee'), null);
  assert.equal(displayNameUpdate('sam.lee', 'sam.lee@example.test', ''), null);
});

test('AC9 OAuth callback parsing; a cancel is silent', () => {
  assert.deepEqual(parseAuthCallback('homecart://auth-callback?code=fake-code'), { kind: 'code', code: 'fake-code' });
  assert.deepEqual(parseAuthCallback('homecart://auth-callback#access_token=a&refresh_token=b'), {
    kind: 'tokens',
    access_token: 'a',
    refresh_token: 'b',
  });
  assert.equal(parseAuthCallback('homecart://auth-callback?error=access_denied').kind, 'cancelled');
  assert.equal(parseAuthCallback('homecart://auth-callback?error=server_error').kind, 'error');
  assert.equal(parseAuthCallback('homecart://auth-callback').kind, 'error');
});

test('AC28 errors are plain words and never raw database text', () => {
  assert.equal(userMessage({ message: 'relation "x" does not exist', code: '42P01' }, 'Could not load'), 'Could not load');
  assert.equal(userMessage({ message: 'x', code: '42501' }, 'f'), 'Only the household admin can do this');
  assert.equal(userMessage({ message: 'Invalid invite code', code: 'P0001' }, 'f'), 'Invite code not found');
  assert.equal(userMessage({ name: 'AuthApiError', message: 'Invalid login credentials' }, 'f'), 'Invalid login credentials');
  assert.equal(userMessage(new TypeError('Network request failed'), 'f'), "You're offline. Showing last loaded data.");
  assert.equal(isNetworkError({ message: 'TypeError: Failed to fetch' }), true);
  assert.equal(isSessionError({ code: 'PGRST301', message: 'JWT expired' }), true);
  assert.equal(userMessage({ code: 'PGRST301', message: 'JWT expired' }, 'f'), 'Please sign in again.');
});

test('AC19 editing other fields keeps a snoozed or skipped next run', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const draft = { ...emptyReminderDraft('2026-12-16'), productName: 'Milk', listId: 'l1' };
  const built = buildReminderPayload(draft, 'h1', 'UTC', now).payload;
  const stored = { ...built, time_of_day: '09:00:00', next_run: '2026-12-27T09:00:00.000Z' };
  assert.equal(keepNextRun(stored, { ...built, quantity: 2 }).next_run, '2026-12-27T09:00:00.000Z');
  assert.equal(keepNextRun(stored, { ...built, day_of_week: 1 }).next_run, built.next_run);
  assert.equal(keepNextRun({ ...stored, enabled: false, next_run: null }, built).next_run, built.next_run);
});

test('AC18 reminder form: validation and payload', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const draft = { ...emptyReminderDraft('2026-12-16'), productName: ' Milk ', listId: 'l1' };
  const ok = buildReminderPayload(draft, 'h1', 'UTC', now);
  assert.equal(ok.error, null);
  assert.equal(ok.payload.product_name, 'Milk');
  assert.equal(ok.payload.day_of_week, 0);
  assert.equal(ok.payload.next_run, '2026-12-20T09:00:00.000Z');
  assert.equal(buildReminderPayload({ ...draft, productName: ' ' }, 'h1', 'UTC', now).error, 'Product name is required');
  assert.equal(buildReminderPayload({ ...draft, quantity: '0' }, 'h1', 'UTC', now).error, 'Enter a quantity greater than 0');
  assert.ok(buildReminderPayload({ ...draft, timeOfDay: '99:00' }, 'h1', 'UTC', now).error);
});
