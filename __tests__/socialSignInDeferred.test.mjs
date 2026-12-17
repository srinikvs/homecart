// UI-04 / AC9: Google and Apple sign-in are deferred, so their buttons are hidden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SOCIAL_SIGN_IN_ENABLED } from '../lib/features.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}/${path}`, 'utf8');

test('UI-04 social sign-in is switched off while AC9 is deferred', () => {
  assert.equal(SOCIAL_SIGN_IN_ENABLED, false);
});

test('UI-04 the auth screen shows the Google / Apple buttons and the "or" divider only when enabled', () => {
  const screen = read('components/AuthScreen.tsx');
  const gate = screen.indexOf('{SOCIAL_SIGN_IN_ENABLED ? (');
  assert.ok(gate > 0, 'gate present');
  assert.ok(gate < screen.indexOf('styles.divider}'), 'divider inside the gate');
  assert.ok(gate < screen.indexOf('<SocialButtons'), 'buttons inside the gate');
  // Sign in and Sign up both render AuthScreen; nothing else renders the buttons.
  for (const path of ['app/(auth)/sign-in.tsx', 'app/(auth)/sign-up.tsx']) assert.doesNotMatch(read(path), /SocialButtons|Continue with Google/, path);
});
