import assert from 'node:assert/strict';
import test from 'node:test';

import { SIGN_IN_ROUTE, getAuthRedirect } from '../lib/authGuard.ts';

const signedOut = { hasSession: false, loading: false };
const signedIn = { hasSession: true, loading: false };

test('does not redirect while the session is loading', () => {
  assert.equal(getAuthRedirect({ hasSession: false, loading: true, segments: ['home'] }), null);
});

test('redirects signed-out deep links to sign-in', () => {
  for (const name of ['home', 'shopping', 'reminders', 'history', 'family', 'settings']) {
    assert.equal(getAuthRedirect({ ...signedOut, segments: [name] }), SIGN_IN_ROUTE, name);
  }
});

test('redirects signed-out users on the not-found route to sign-in', () => {
  assert.equal(getAuthRedirect({ ...signedOut, segments: ['+not-found'] }), SIGN_IN_ROUTE);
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
