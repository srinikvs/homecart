import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const fixName = files.find((f) => f.includes('household_members_rls_recursion'));
const code = fixName ? readFileSync(new URL(fixName, dir), 'utf8').replace(/--.*$/gm, '') : '';
const policy = code.match(/create policy household_members_select[\s\S]*?\);/i)?.[0] ?? '';

function functionBody(name) {
  const match = code.match(
    new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`, 'i'),
  );
  return match ? match[0] : '';
}

test('recursion fix is a new migration sorted after every earlier one', () => {
  assert.ok(fixName);
  // Later fixpacks may add newer migrations; the fix must come after the three it repairs.
  assert.equal(files.indexOf(fixName), 3);
  assert.ok(files.length >= 4);
});

test('is_household_member is stable security definer with fixed search_path', () => {
  const fn = functionBody('is_household_member');
  assert.match(fn, /returns boolean/i);
  assert.match(fn, /\bstable\b/i);
  assert.match(fn, /security definer/i);
  assert.match(fn, /set search_path = public/i);
  assert.match(fn, /hm\.user_id = \(select auth\.uid\(\)\)/i);
});

test('is_list_member is also security definer so it cannot re-enter household_members RLS', () => {
  assert.match(functionBody('is_list_member'), /security definer[\s\S]*set search_path = public/i);
});

test('helpers are executable by authenticated only', () => {
  for (const fn of ['is_household_member\\(uuid\\)', 'is_list_member\\(uuid\\)']) {
    assert.match(code, new RegExp(`revoke execute on function public\\.${fn} from public, anon`, 'i'));
    assert.match(code, new RegExp(`grant execute on function public\\.${fn} to authenticated`, 'i'));
  }
});

test('household_members select policy uses the helper and stays per-household', () => {
  assert.match(code, /drop policy if exists household_members_select/i);
  assert.match(policy, /for select to authenticated/i);
  assert.match(policy, /is_household_member\(household_id\)/i);
  assert.match(policy, /user_id = \(select auth\.uid\(\)\)/i);
});

test('policy does not query household_members directly (no self-reference)', () => {
  assert.ok(policy.length > 0);
  assert.doesNotMatch(policy, /from\s+public\.household_members/i);
  assert.doesNotMatch(policy, /select\s+1\s+from/i);
});

test('no INSERT policy on household_members is introduced (join stays RPC-only)', () => {
  assert.doesNotMatch(code, /create policy \w+ on public\.household_members\s+for insert/i);
});

test('earlier migrations are not edited to carry the fix', () => {
  for (const f of files.filter((n) => n !== fixName)) {
    assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /KAN-50/);
  }
});

test('live RLS script covers members/lists load, list create and cross-household isolation', () => {
  const sql = readFileSync(new URL('../supabase/tests/household_rls.sql', import.meta.url), 'utf8');
  assert.match(sql, /creator_can_load_members/);
  assert.match(sql, /creator_can_load_lists/);
  assert.match(sql, /creator_can_create_list/);
  assert.match(sql, /non_member_cannot_read_members/);
});
