import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const fix = files.find((f) => f.includes('household_create_rls'));
const sql = fix ? readFileSync(new URL(fix, dir), 'utf8') : '';
const code = sql.replace(/--.*$/gm, '');

test('a household RLS fix migration exists and sorts after the applied ones', () => {
  assert.ok(fix);
  assert.ok(files.indexOf(fix) >= 2);
});

test('created_by defaults to auth.uid()', () => {
  assert.match(code, /alter column created_by set default auth\.uid\(\)/i);
});

test('select policy lets the creator read the row returned by insert', () => {
  assert.match(code, /drop policy if exists households_select/i);
  assert.match(
    code,
    /create policy households_select[\s\S]*?created_by = \(select auth\.uid\(\)\)[\s\S]*?is_household_member\(id\)/i,
  );
});

test('insert policy requires created_by = auth.uid()', () => {
  assert.match(
    code,
    /create policy households_insert[\s\S]*?with check \(created_by = \(select auth\.uid\(\)\)\)/i,
  );
});

test('no direct insert policy on household_members (join goes through the RPC)', () => {
  assert.doesNotMatch(code, /create policy \w+ on public\.household_members\s+for insert/i);
});

test('creator trigger is security definer with a fixed search_path', () => {
  assert.match(code, /handle_new_household[\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(code, /revoke execute on function public\.handle_new_household\(\)/i);
});
