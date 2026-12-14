import assert from 'node:assert/strict';
import test from 'node:test';

import { APP_NAME, getDocumentTitle } from '../lib/documentTitle.ts';

test('KAN-47: each known route gets a distinct title ending in the app name', () => {
  const cases = [
    [['(auth)', 'sign-in'], 'Sign in'],
    [['(auth)', 'sign-up'], 'Create account'],
    [['(auth)', 'reset-password'], 'Reset password'],
    [['(app)', 'household'], 'Household'],
    [['(app)', 'lists'], 'Shopping'],
    [['(app)', 'lists', '[id]'], 'Shopping list'],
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

test('login alias is titled as sign in', () => {
  assert.equal(getDocumentTitle(['login']), `Sign in — ${APP_NAME}`);
});
