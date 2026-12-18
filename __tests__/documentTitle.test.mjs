import assert from 'node:assert/strict';
import test from 'node:test';

import { APP_NAME, LOADING_LABEL, getDocumentTitle } from '../lib/documentTitle.ts';

test('KAN-47: each known route gets a distinct title ending in the app name', () => {
  const cases = [
    [['(auth)', 'sign-in'], 'Sign in'],
    [['(auth)', 'sign-up'], 'Create account'],
    [['(auth)', 'reset-password'], 'Reset password'],
    [['(app)', 'household'], 'Household'],
    [['(app)', 'lists'], 'Shopping'],
    [['(app)', 'reminders'], 'Reminders'],
    [['(app)', 'history'], 'History'],
    [['(app)', 'settings'], 'Settings'],
    [['+not-found'], 'Page not found'],
  ];
  const titles = cases.map(([segments, label]) => {
    const title = getDocumentTitle(segments);
    assert.equal(title, `${label} — ${APP_NAME}`);
    return title;
  });
  assert.equal(new Set(titles).size, titles.length);
});

test('root and unknown segments fall back to the plain app name', () => {
  assert.equal(getDocumentTitle([]), APP_NAME);
  assert.equal(getDocumentTitle(['something-else']), APP_NAME);
});

test('KAN-47 follow-up: list detail title is the list name, never a generic label', () => {
  const segments = ['(app)', 'lists', '[id]'];
  assert.equal(getDocumentTitle(segments, 'Weekly groceries'), `Weekly groceries — ${APP_NAME}`);
  assert.equal(getDocumentTitle(segments, '  Costco run '), `Costco run — ${APP_NAME}`);
});

test('KAN-47 follow-up: while the list name loads the title is a neutral placeholder, not bare RestockBuddy', () => {
  const segments = ['(app)', 'lists', '[id]'];
  for (const pending of [undefined, null, '', '   ']) {
    const title = getDocumentTitle(segments, pending);
    assert.equal(title, `${LOADING_LABEL} — ${APP_NAME}`);
    assert.notEqual(title, APP_NAME);
    assert.ok(!title.startsWith('Shopping list'));
  }
});

test('login alias is titled as sign in', () => {
  assert.equal(getDocumentTitle(['login']), `Sign in — ${APP_NAME}`);
});
