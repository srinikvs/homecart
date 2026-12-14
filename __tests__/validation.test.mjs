import assert from 'node:assert/strict';
import test from 'node:test';

import { validateCredentials } from '../lib/validation.ts';

test('returns email error when email is empty', () => {
  const result = validateCredentials('', 'secret');
  assert.equal(result.valid, false);
  assert.equal(result.errors.email, 'Enter your email address.');
  assert.equal(result.errors.password, undefined);
});

test('returns email error when email is only whitespace', () => {
  assert.equal(validateCredentials('   ', 'secret').errors.email, 'Enter your email address.');
});

test('returns malformed-email error for invalid addresses', () => {
  for (const bad of ['foo', 'foo@', '@bar.com', 'foo@bar', 'foo bar@baz.com', 'a@b@c.com']) {
    const result = validateCredentials(bad, 'secret');
    assert.equal(result.valid, false, bad);
    assert.equal(result.errors.email, 'Enter a valid email address.', bad);
  }
});

test('returns password error when password is empty', () => {
  const result = validateCredentials('a@b.co', '');
  assert.equal(result.valid, false);
  assert.equal(result.errors.password, 'Enter your password.');
  assert.equal(result.errors.email, undefined);
});

test('reports both errors at once', () => {
  const result = validateCredentials('', '');
  assert.equal(result.valid, false);
  assert.ok(result.errors.email && result.errors.password);
});

test('accepts a well-formed email and non-empty password', () => {
  const result = validateCredentials('  user@example.com ', 'x');
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
});
