import assert from 'node:assert/strict';
import test from 'node:test';

import { HOME_ROUTE, SIGN_IN_ROUTE, getAuthRedirect } from '../lib/authGuard.ts';

const signedOut = { hasSession: false, loading: false };
const signedIn = { hasSession: true, loading: false };

test('does not redirect while the session is loading', () => {
  assert.equal(getAuthRedirect({ hasSession: false, loading: true, segments: ['home'] }), null);
});

test('KAN-48: signed-out users on unknown URLs stay put so the not-found screen shows', () => {
  for (const name of ['home', 'shopping', 'reminders', 'history', 'family', 'settings']) {
    assert.equal(getAuthRedirect({ ...signedOut, segments: [name] }), null, name);
  }
  assert.equal(getAuthRedirect({ ...signedOut, segments: ['+not-found'] }), null);
});

test('KAN-45: /login alias sends signed-in users home and signed-out users to sign-in', () => {
  assert.equal(getAuthRedirect({ ...signedIn, segments: ['login'] }), HOME_ROUTE);
  assert.equal(getAuthRedirect({ ...signedOut, segments: ['login'] }), SIGN_IN_ROUTE);
});

test('KAN-45: /login waits for session restore before redirecting', () => {
  assert.equal(getAuthRedirect({ hasSession: true, loading: true, segments: ['login'] }), null);
});

test('redirects signed-out users in the protected group to sign-in', () => {
  assert.equal(getAuthRedirect({ ...signedOut, segments: ['(app)', 'household'] }), SIGN_IN_ROUTE);
});

test('redirects signed-out users with no segments (unresolved route) to sign-in', () => {
  assert.equal(getAuthRedirect({ ...signedOut, segments: [] }), SIGN_IN_ROUTE);
});

test('leaves signed-out users on auth screens alone', () => {
  assert.equal(getAuthRedirect({ ...signedOut, segments: ['(auth)', 'sign-up'] }), null);
});

test('sends signed-in users away from auth screens', () => {
  assert.equal(getAuthRedirect({ ...signedIn, segments: ['(auth)', 'sign-in'] }), '/');
});

test('does not redirect signed-in users elsewhere (including not-found)', () => {
  assert.equal(getAuthRedirect({ ...signedIn, segments: ['(app)', 'household'] }), null);
  assert.equal(getAuthRedirect({ ...signedIn, segments: ['+not-found'] }), null);
});
