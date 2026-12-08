import assert from 'node:assert/strict';
import test from 'node:test';

// Minimal smoke test that runs without Supabase credentials.
test('placeholder env constants are non-empty strings', () => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || 'https://placeholder.supabase.co';
  const key =
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder';
  assert.equal(typeof url, 'string');
  assert.ok(url.length > 0);
  assert.equal(typeof key, 'string');
  assert.ok(key.length > 0);
});