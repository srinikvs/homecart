import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const strip = (sql) => sql.replace(/--.*$/gm, '');
const mainName = files.find((f) => f.includes('fixpack3'));
const cronName = files.find((f) => f.includes('reminders_cron'));
const sql = mainName ? strip(readFileSync(new URL(mainName, dir), 'utf8')) : '';
const cron = cronName ? strip(readFileSync(new URL(cronName, dir), 'utf8')) : '';
const rlsScript = readFileSync(new URL('../supabase/tests/fixpack3_rls.sql', import.meta.url), 'utf8');

function fn(name) {
  return sql.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`, 'i'))?.[0] ?? '';
}
function policy(name) {
  return sql.match(new RegExp(`create policy ${name} on [\\s\\S]*?;`, 'i'))?.[0] ?? '';
}

test('Fixpack 3 SQL is new numbered migrations sorted after all earlier ones', () => {
  assert.ok(mainName && cronName);
  assert.equal(files.indexOf(mainName), 4);
  assert.equal(files.indexOf(cronName), 5);
  assert.match(mainName, /^\d{14}_/);
});

test('KAN-51: one pending row per list/name/unit is enforced by a partial unique index', () => {
  assert.match(sql, /create unique index[^;]*list_items_pending_unique[^;]*\(list_id, name_key, unit_key\)[^;]*where checked = false/i);
  assert.match(sql, /name_key text\s+generated always as \(regexp_replace\(lower\(btrim\(name\)\)/i);
});

test('KAN-51: add_list_item merges on conflict, runs as invoker so RLS applies', () => {
  const body = fn('add_list_item');
  assert.match(body, /on conflict \(list_id, name_key, unit_key\) where checked = false/i);
  assert.match(body, /quantity = public\.list_items\.quantity \+ excluded\.quantity/i);
  assert.doesNotMatch(body, /security definer/i);
});

test('KAN-51: existing duplicates are folded before the unique index is created', () => {
  assert.ok(sql.search(/having count\(\*\) > 1/i) < sql.search(/create unique index[^;]*list_items_pending_unique/i));
});

test('KAN-52: the database stamps purchased_by/purchased_at and clears them on restore', () => {
  const body = fn('list_items_audit');
  assert.match(body, /new\.checked and not old\.checked[\s\S]*purchased_by := \(select auth\.uid\(\)\)[\s\S]*purchased_at := now\(\)/i);
  assert.match(body, /not new\.checked and old\.checked[\s\S]*purchased_by := null[\s\S]*purchased_at := null/i);
  assert.match(body, /new\.added_by := old\.added_by/i);
  assert.match(sql, /create trigger list_items_audit\s+before insert or update on public\.list_items/i);
});

test('KAN-52: members can read display names only for people in a shared household', () => {
  assert.match(policy('profiles_select'), /id = \(select auth\.uid\(\)\) or public\.shares_household_with\(id\)/i);
});

test('KAN-53: the invite code column is not selectable by authenticated users', () => {
  assert.match(sql, /revoke select on public\.households from authenticated/i);
  const grant = sql.match(/grant select \(([^)]*)\) on public\.households to authenticated/i)?.[1] ?? '';
  assert.ok(grant.length > 0);
  assert.doesNotMatch(grant, /invite_code/);
});

test('KAN-53: viewing/generating the invite code is owner-only inside the RPCs', () => {
  for (const name of ['get_household_invite_code', 'regenerate_household_invite_code']) {
    const body = fn(name);
    assert.match(body, /security definer/i, name);
    assert.match(body, /if not public\.is_household_owner\(hid\) then\s+raise exception/i, name);
  }
  assert.match(sql, /revoke execute on function public\.get_household_invite_code\(uuid\) from public, anon/i);
});

test('KAN-53: household update/delete and member removal are owner-only', () => {
  assert.match(policy('households_update'), /is_household_owner\(id\)/i);
  assert.match(policy('households_delete'), /is_household_owner\(id\)/i);
  assert.match(policy('household_members_delete'), /is_household_owner\(household_id\)[\s\S]*user_id <> \(select auth\.uid\(\)\)/i);
});

test('KAN-53 owner decision: list and item policies are not narrowed to owners', () => {
  assert.doesNotMatch(sql, /create policy lists_(insert|update|select)/i);
  assert.doesNotMatch(sql, /create policy list_items_(insert|update|select)/i);
  assert.doesNotMatch(sql, /drop policy[^;]*lists_/i);
  assert.doesNotMatch(sql, /drop policy[^;]*list_items_/i);
});

test('AC15: households get a validated time zone', () => {
  assert.match(sql, /add column if not exists timezone text not null default 'UTC'/i);
  assert.match(sql, /check \(public\.is_valid_timezone\(timezone\)\)/i);
});

test('AC7: the nine default categories are seeded', () => {
  for (const name of ['Vegetables', 'Fruits', 'Dairy & Eggs', 'Bakery', 'Pantry', 'Paper Products', 'Personal Care', 'Cleaning', 'Other']) {
    assert.ok(sql.includes(`'${name}'`), name);
  }
});

test('AC12/AC16: reminders, tokens and preferences have RLS enabled', () => {
  for (const table of ['reminders', 'push_tokens', 'notification_preferences', 'profiles', 'categories']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'), table);
  }
  assert.match(policy('reminders_select'), /is_household_member\(household_id\)/i);
  assert.match(policy('notification_preferences_update'), /user_id = \(select auth\.uid\(\)\)/i);
});

test('AC13: the cron job calls the Edge Function with secrets read from Vault only', () => {
  assert.match(cron, /cron\.schedule\(\s*'process-reminders'/i);
  assert.match(cron, /vault\.decrypted_secrets/i);
  assert.match(cron, /\/functions\/v1\/process-reminders/);
  assert.doesNotMatch(cron, /eyJ[A-Za-z0-9_-]{10,}/, 'no JWT in migration');
  assert.doesNotMatch(cron, /https:\/\/[a-z0-9]{15,}\.supabase\.co/i, 'no project URL in migration');
});

test('live RLS script covers member-can-create-list, member-cannot-see-invite and isolation', () => {
  assert.match(rlsScript, /member_can_create_list/);
  assert.match(rlsScript, /member_cannot_read_invite_code/);
  assert.match(rlsScript, /member_cannot_remove_members/);
  assert.match(rlsScript, /outsider_cannot_see_lists/);
  assert.match(rlsScript, /merge/i);
  assert.match(rlsScript, /rollback;/i);
});
