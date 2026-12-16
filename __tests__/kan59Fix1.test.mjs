import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { completeAuthCallback, createCodeExchanger, readAuthCallback } from '../lib/authCallback.ts';
import { HOME_ROUTE, SIGN_IN_ROUTE, UPDATE_PASSWORD_ROUTE, getAuthRedirect } from '../lib/authGuard.ts';
import { DEV_WEB_URL, authRedirectUrl } from '../lib/authRedirect.ts';
import { validateNewPassword } from '../lib/newPassword.ts';
import { REMINDER_REFRESH_MS, createPoller } from '../lib/polling.ts';
import { emptyReminderDraft } from '../lib/reminderForm.ts';
import { CHUNK_BYTES, createSessionStorage } from '../lib/secureSessionStorage.ts';
import { COMMON_SUGGESTIONS, applySuggestion, buildSuggestions } from '../lib/suggestions.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// --- 1. PKCE email links ---

const NATIVE = 'homecart://auth-callback';

test('web redirects use the current site origin', () => {
  const url = authRedirectUrl({ platform: 'web', origin: 'http://localhost:8081', envWebUrl: DEV_WEB_URL, nativeUrl: NATIVE });
  assert.equal(url, 'http://localhost:8081/auth-callback');
});

test('web without an origin uses the env URL, then the dev default, never the app link', () => {
  const base = { platform: 'web', nativeUrl: NATIVE };
  assert.equal(authRedirectUrl({ ...base, envWebUrl: ' https://preview.example.test/ ' }), 'https://preview.example.test/auth-callback');
  assert.equal(authRedirectUrl(base), `${DEV_WEB_URL}/auth-callback`);
  assert.equal(authRedirectUrl({ ...base, origin: 'null', envWebUrl: 'homecart://x' }), `${DEV_WEB_URL}/auth-callback`);
});

test('native redirects use the app link, which holds the PKCE verifier', () => {
  for (const platform of ['ios', 'android']) {
    assert.equal(authRedirectUrl({ platform, envWebUrl: DEV_WEB_URL, nativeUrl: NATIVE }), NATIVE);
  }
});

test('the callback reads a code, from the URL or from router params', () => {
  assert.deepEqual(readAuthCallback(`${DEV_WEB_URL}/auth-callback?code=abc`), { kind: 'code', code: 'abc' });
  assert.deepEqual(readAuthCallback(null, { code: 'def' }), { kind: 'code', code: 'def' });
  assert.deepEqual(readAuthCallback('homecart://join?code=invite', {}), { kind: 'none' });
});

test('the callback reports expired links and other errors in plain words', () => {
  const expired = readAuthCallback(`${NATIVE}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid`);
  assert.equal(expired.kind, 'error');
  assert.match(expired.message, /expired or was already used/);
  const other = readAuthCallback(null, { error: 'server_error', error_description: 'Visit evil.example' });
  assert.equal(other.kind, 'error');
  assert.doesNotMatch(other.message, /evil/);
});

const exchanged = (redirectType) => async () => ({ data: { redirectType }, error: null });
const failed = async () => ({ data: { redirectType: null }, error: new Error('bad code') });
const signedOutSession = async () => false;
const signedInSession = async () => true;
const CODE = { kind: 'code', code: 'abc' };

test('a confirmation goes home and a recovery goes to the new password screen', async () => {
  assert.deepEqual(await completeAuthCallback(CODE, { exchange: exchanged(null), hasSession: signedOutSession }), { kind: 'home' });
  assert.deepEqual(await completeAuthCallback(CODE, { exchange: exchanged('recovery'), hasSession: signedOutSession }), { kind: 'recovery' });
});

test('a failed or thrown exchange is an error unless a session already exists', async () => {
  const thrown = async () => {
    throw new Error('network');
  };
  for (const exchange of [failed, thrown]) {
    assert.equal((await completeAuthCallback(CODE, { exchange, hasSession: signedOutSession })).kind, 'error');
    assert.deepEqual(await completeAuthCallback(CODE, { exchange, hasSession: signedInSession }), { kind: 'home' });
  }
});

test('a callback without a code goes home only with a session, and an error never exchanges', async () => {
  const never = async () => assert.fail('must not exchange');
  assert.deepEqual(await completeAuthCallback({ kind: 'none' }, { exchange: never, hasSession: signedInSession }), { kind: 'home' });
  assert.equal((await completeAuthCallback({ kind: 'none' }, { exchange: never, hasSession: signedOutSession })).kind, 'error');
  const error = await completeAuthCallback({ kind: 'error', message: 'nope' }, { exchange: never, hasSession: signedInSession });
  assert.deepEqual(error, { kind: 'error', message: 'nope' });
});

test('one code is exchanged once, even when two callers ask', async () => {
  let calls = 0;
  const once = createCodeExchanger(async (code) => `${code}:${++calls}`);
  assert.deepEqual(await Promise.all([once('a'), once('a')]), ['a:1', 'a:1']);
  assert.equal(await once('b'), 'b:2');
});

test('the Google flow and the callback screen share the single exchanger', () => {
  assert.match(read('lib/socialAuth.ts'), /exchangeCodeOnce\(callback\.code\)/);
  const screen = read('app/auth-callback.tsx');
  assert.match(screen, /exchange: exchangeCodeOnce/);
  assert.match(screen, /isAuthPopup/);
});

test('sign-up and password reset send the platform redirect URL', () => {
  const auth = read('contexts/AuthContext.tsx');
  assert.match(auth, /emailRedirectTo: emailRedirectUrl\(\)/);
  assert.match(auth, /redirectTo: emailRedirectUrl\(\)/);
  assert.doesNotMatch(auth, /homecart:\/\//);
});

test('a new password needs six characters and a matching confirmation', () => {
  assert.ok(validateNewPassword('', '').password);
  assert.ok(validateNewPassword('12345', '12345').password);
  assert.ok(validateNewPassword('123456', '123457').confirm);
  assert.deepEqual(validateNewPassword('123456', '123456'), {});
});

test('a recovery session stays on the new password screen until it is set', () => {
  const recovering = { hasSession: true, loading: false, recovery: true, membership: 'none' };
  for (const segments of [[], ['(app)', 'home'], ['(auth)', 'sign-in'], ['onboarding'], ['login']]) {
    assert.equal(getAuthRedirect({ ...recovering, segments }), UPDATE_PASSWORD_ROUTE, segments.join('/'));
  }
  assert.equal(getAuthRedirect({ ...recovering, segments: ['update-password'] }), null);
  assert.equal(getAuthRedirect({ ...recovering, segments: ['auth-callback'] }), null);
});

test('signed-out users on the callback stay; on new password they go to sign in', () => {
  const out = { hasSession: false, loading: false };
  assert.equal(getAuthRedirect({ ...out, segments: ['auth-callback'] }), null);
  assert.equal(getAuthRedirect({ ...out, segments: ['update-password'] }), SIGN_IN_ROUTE);
  assert.equal(getAuthRedirect({ ...out, hasSession: true, segments: ['(auth)', 'sign-up'] }), HOME_ROUTE);
});

// --- 2. Reminder refresh ---

function fakeTimers() {
  const live = new Map();
  let next = 0;
  return {
    live,
    setInterval: (fn, ms) => (live.set(++next, { fn, ms }), next),
    clearInterval: (id) => live.delete(id),
    tick: () => [...live.values()].forEach((t) => t.fn()),
  };
}

test('the poller runs only while focused and in the foreground', () => {
  const timers = fakeTimers();
  let refreshed = 0;
  const poller = createPoller(() => refreshed++, timers);
  assert.equal(timers.live.size, 0);
  poller.setFocused(true);
  poller.setFocused(true);
  assert.equal(timers.live.size, 1);
  assert.equal([...timers.live.values()][0].ms, REMINDER_REFRESH_MS);
  timers.tick();
  assert.equal(refreshed, 1);
  poller.setActive(false);
  assert.equal(timers.live.size, 0);
  poller.setActive(true);
  assert.equal(timers.live.size, 1);
  poller.setFocused(false);
  assert.equal(timers.live.size, 0);
});

test('the refresh interval is between 15 and 30 seconds', () => {
  assert.ok(REMINDER_REFRESH_MS >= 15_000 && REMINDER_REFRESH_MS <= 30_000);
});

test('Home and Reminders use the live refresh and keep their subscription', () => {
  for (const file of ['app/(app)/home.tsx', 'app/(app)/reminders/index.tsx']) {
    assert.match(read(file), /useLiveRefresh\(/, file);
    assert.match(read(file), /useTableChanges\('reminders'/, file);
  }
});

// --- 3. Suggestion frequency ---

test('common suggestions carry the design table frequency', () => {
  const table = Object.fromEntries(COMMON_SUGGESTIONS.map((s) => [s.name, s.frequency]));
  assert.deepEqual(table, {
    vegetables: 'weekly',
    milk: 'weekly',
    eggs: 'weekly',
    bread: 'weekly',
    pasta: 'monthly',
    rice: 'monthly',
    'paper towels': 'monthly',
    'toilet paper': 'monthly',
    'hand soap': 'monthly',
    toothpaste: 'monthly',
    toothbrush: 'quarterly',
    'tongue cleaner': 'quarterly',
    'cleaning supplies': 'monthly',
  });
});

test('picking a suggestion fills name, category and frequency', () => {
  const draft = emptyReminderDraft('2026-12-16');
  const [toothbrush] = buildSuggestions([], 'toothbrush');
  const next = applySuggestion(draft, toothbrush, [{ id: 'c1', name: 'Personal Care' }]);
  assert.deepEqual([next.productName, next.categoryId, next.frequency], ['toothbrush', 'c1', 'quarterly']);
  assert.equal(draft.frequency, 'weekly', 'the input draft is not changed');
});

test('past items take a matching frequency; others leave category and frequency alone', () => {
  const [milk] = buildSuggestions(['Milk'], 'milk');
  assert.equal(milk.frequency, 'weekly');
  const draft = { ...emptyReminderDraft('2026-12-16'), frequency: 'custom', categoryId: 'keep' };
  const [other] = buildSuggestions(['Dog food'], 'dog');
  const next = applySuggestion(draft, other, []);
  assert.deepEqual([next.frequency, next.categoryId], ['custom', 'keep']);
});

test('picking does not turn the reminder on', () => {
  const sheet = read('components/AddProductSheet.tsx');
  assert.match(sheet, /applySuggestion\(/);
  assert.doesNotMatch(sheet, /setRemind\(true\)/);
});

// --- 4. Unused files ---

// The files still need deleting; this only guards against anything using them again.
test('superseded components are imported nowhere', () => {
  const sources = ['app', 'components', 'contexts', 'hooks', 'lib'].flatMap((dir) =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
      .filter((name) => /\.tsx?$/.test(name))
      .map((name) => `${dir}/${name}`),
  );
  for (const file of sources) {
    assert.doesNotMatch(read(file), /from '(@\/components\/|\.\/)(AdminSettings|ItemForm|Chip)'/, file);
  }
});

// --- 5. Secure session storage ---

function fakeSecureStore({ failing = false } = {}) {
  const data = new Map();
  const check = (key) => {
    if (failing) throw new Error('keystore unavailable');
    assert.match(key, /^[A-Za-z0-9._-]+$/);
  };
  return {
    data,
    getItemAsync: async (key) => (check(key), data.get(key) ?? null),
    setItemAsync: async (key, value) => {
      check(key);
      assert.ok(Buffer.byteLength(value, 'utf8') <= 2048, 'value over the SecureStore limit');
      data.set(key, value);
    },
    deleteItemAsync: async (key) => (check(key), void data.delete(key)),
  };
}

function fakeAsyncStorage() {
  const data = new Map();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
}

function native(options) {
  const secure = fakeSecureStore(options);
  const fallback = fakeAsyncStorage();
  const storage = createSessionStorage({ platform: 'ios', secure, fallback, hasWindow: () => true });
  return { secure, fallback, storage };
}

const KEY = 'sb-test-auth-token';
const big = (n) => 'é€😀a'.repeat(n);

test('a value over 2048 bytes survives the round trip in chunks', async () => {
  const { secure, fallback, storage } = native();
  const value = big(1000);
  await storage.setItem(KEY, value);
  assert.equal(await storage.getItem(KEY), value);
  assert.ok(secure.data.size > 2);
  assert.equal(fallback.data.size, 0);
  assert.ok(CHUNK_BYTES <= 2048);
});

test('overwriting with fewer chunks removes the stale ones', async () => {
  const { secure, storage } = native();
  await storage.setItem(KEY, big(2000));
  await storage.setItem(KEY, 'short');
  assert.equal(await storage.getItem(KEY), 'short');
  assert.equal(secure.data.size, 2, 'manifest and one chunk');
});

test('remove clears every chunk and a missing value is null', async () => {
  const { secure, storage } = native();
  await storage.setItem(KEY, big(2000));
  await storage.removeItem(KEY);
  assert.equal(secure.data.size, 0);
  assert.equal(await storage.getItem(KEY), null);
});

test('concurrent writes leave one whole value', async () => {
  const { secure, storage } = native();
  await Promise.all([storage.setItem(KEY, big(900)), storage.setItem(KEY, 'last')]);
  assert.equal(await storage.getItem(KEY), 'last');
  assert.equal(secure.data.size, 2);
});

test('a missing chunk reads as signed out', async () => {
  const { secure, storage } = native();
  await storage.setItem(KEY, big(1000));
  secure.data.delete([...secure.data.keys()].find((k) => k.endsWith('.1')));
  assert.equal(await storage.getItem(KEY), null);
});

test('SecureStore errors read as signed out and do not throw', async () => {
  const { storage } = native({ failing: true });
  await storage.setItem(KEY, 'value');
  assert.equal(await storage.getItem(KEY), null);
  await storage.removeItem(KEY);
});

test('an older AsyncStorage session moves to the secure store and is deleted', async () => {
  const { fallback, storage } = native();
  fallback.data.set(KEY, 'old-session');
  assert.equal(await storage.getItem(KEY), 'old-session');
  assert.equal(fallback.data.size, 0);
  assert.equal(await storage.getItem(KEY), 'old-session');
});

test('web uses the fallback, and static rendering touches no storage', async () => {
  const secure = fakeSecureStore({ failing: true });
  const fallback = fakeAsyncStorage();
  const web = createSessionStorage({ platform: 'web', secure, fallback, hasWindow: () => true });
  await web.setItem(KEY, big(1000));
  assert.equal(await web.getItem(KEY), big(1000));
  assert.equal(fallback.data.size, 1);
  const server = createSessionStorage({ platform: 'web', secure, fallback, hasWindow: () => false });
  assert.equal(await server.getItem(KEY), null);
  await server.removeItem(KEY);
  assert.equal(fallback.data.size, 1);
});

test('the Supabase client uses the session storage adapter', () => {
  const client = read('lib/supabase.ts');
  assert.match(client, /storage: createSessionStorage\(/);
  assert.match(client, /secure: SecureStore/);
});
