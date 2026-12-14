-- Manual RLS/RPC check for Fixpack 3. Run on homecart-dev (never prod) AFTER
-- 20251216120000_fixpack3.sql is applied, in the SQL editor or via psql.
-- Everything is rolled back; no data is kept. Look for FAIL in the output / exceptions.
begin;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fp3-a@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fp3-b@example.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fp3-c@example.invalid');

set local role authenticated;

-- A (owner) creates a household and reads the invite code through the RPC.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
insert into public.households (name) values ('FP3 home');
select public.get_household_invite_code((select id from public.households where name = 'FP3 home')) as invite \gset
select case when :'invite' <> '' then 'PASS' else 'FAIL' end as owner_can_read_invite_code;

-- B joins as a member.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select public.join_household_by_invite(:'invite') is not null as b_joined;

-- KAN-53: member CAN create a list (owner decision 2026-12-14).
with l as (
  insert into public.lists (household_id, name)
  select id, 'Weekly' from public.households where name = 'FP3 home'
  returning id
)
select case when count(*) = 1 then 'PASS' else 'FAIL' end as member_can_create_list from l;

-- KAN-53: member cannot read the invite code (RPC and direct column read both denied).
do $$
begin
  perform public.get_household_invite_code((select id from public.households where name = 'FP3 home'));
  raise exception 'FAIL: member_cannot_read_invite_code (rpc)';
exception when insufficient_privilege then
  raise notice 'PASS: member_cannot_read_invite_code (rpc)';
end $$;
do $$
begin
  perform invite_code from public.households;
  raise exception 'FAIL: member_cannot_read_invite_code (column)';
exception when insufficient_privilege then
  raise notice 'PASS: member_cannot_read_invite_code (column)';
end $$;
do $$
begin
  perform public.regenerate_household_invite_code((select id from public.households where name = 'FP3 home'));
  raise exception 'FAIL: member_cannot_generate_invite_code';
exception when insufficient_privilege then
  raise notice 'PASS: member_cannot_generate_invite_code';
end $$;

-- KAN-53: member cannot remove members or delete / rename the household (0 rows affected).
with d as (delete from public.household_members where user_id = '00000000-0000-0000-0000-0000000000a1' returning 1)
select case when count(*) = 0 then 'PASS' else 'FAIL' end as member_cannot_remove_members from d;
with d as (delete from public.households where name = 'FP3 home' returning 1)
select case when count(*) = 0 then 'PASS' else 'FAIL' end as member_cannot_delete_household from d;
with u as (update public.households set timezone = 'America/Chicago' where name = 'FP3 home' returning 1)
select case when count(*) = 0 then 'PASS' else 'FAIL' end as member_cannot_edit_household_settings from u;

-- KAN-51: two members adding the same product (different case) merge into one pending row.
select public.add_list_item((select id from public.lists where name = 'Weekly'), 'Milk', 1, 'gal') is not null as b_added_milk;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select public.add_list_item((select id from public.lists where name = 'Weekly'), '  milk ', 2, 'GAL') is not null as a_added_milk;
select case when count(*) = 1 and max(quantity) = 3 then 'PASS' else 'FAIL' end as merge_no_duplicate
from public.list_items where name_key = 'milk' and not checked;
-- A different unit is a different product.
select public.add_list_item((select id from public.lists where name = 'Weekly'), 'Milk', 1, 'L') is not null as different_unit_ok;
select case when count(*) = 2 then 'PASS' else 'FAIL' end as different_unit_separate_row
from public.list_items where name_key = 'milk' and not checked;

-- KAN-52: added_by is the adder; purchased_by/at are set on purchase and cleared on restore.
select case when added_by = '00000000-0000-0000-0000-0000000000b2' then 'PASS' else 'FAIL' end as added_by_is_first_adder
from public.list_items where name_key = 'milk' and unit_key = 'gal';
select public.set_item_purchased((select id from public.list_items where name_key = 'milk' and unit_key = 'gal'), true) is not null as a_purchased;
select case when purchased_by = '00000000-0000-0000-0000-0000000000a1' and purchased_at is not null then 'PASS' else 'FAIL' end as purchased_by_recorded
from public.list_items where name_key = 'milk' and unit_key = 'gal';

-- Display names are visible within the household.
select case when count(*) = 2 then 'PASS' else 'FAIL' end as profiles_visible_to_household
from public.profiles where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2');

-- Restore with a pending twin: quantities fold into the pending row (no unique violation).
select public.add_list_item((select id from public.lists where name = 'Weekly'), 'Milk', 4, 'gal') is not null as readded_while_purchased;
select public.set_item_purchased((select id from public.list_items where name_key = 'milk' and unit_key = 'gal' and checked), false) is not null as restored;
select case when count(*) = 1 and max(quantity) = 7 then 'PASS' else 'FAIL' end as restore_merges_into_pending
from public.list_items where name_key = 'milk' and unit_key = 'gal';

-- KAN-54: a member can delete an item.
with d as (delete from public.list_items where name_key = 'milk' and unit_key = 'l' returning 1)
select case when count(*) = 1 then 'PASS' else 'FAIL' end as member_can_delete_item from d;

-- AC7: categories are readable.
select case when count(*) = 9 then 'PASS' else 'FAIL' end as nine_default_categories from public.categories;

-- AC12: a member can create a reminder for a list in their household.
insert into public.reminders (household_id, list_id, product_name, frequency, day_of_week, next_run)
select l.household_id, l.id, 'Bread', 'weekly', 0, now() + interval '1 day' from public.lists l where l.name = 'Weekly';
select case when count(*) = 1 then 'PASS' else 'FAIL' end as member_can_create_reminder from public.reminders;

-- AC16: token registration and preferences are per user.
select public.register_push_token('ExponentPushToken[fp3-test]', 'android');
insert into public.notification_preferences (user_id, item_added) values ('00000000-0000-0000-0000-0000000000a1', false);
select case when count(*) = 1 then 'PASS' else 'FAIL' end as own_token_visible from public.push_tokens;

-- Household isolation: outsider C sees nothing and cannot write into A's household.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select case when count(*) = 0 then 'PASS' else 'FAIL' end as outsider_cannot_see_lists from public.lists;
select case when count(*) = 0 then 'PASS' else 'FAIL' end as outsider_cannot_see_items from public.list_items;
select case when count(*) = 0 then 'PASS' else 'FAIL' end as outsider_cannot_see_reminders from public.reminders;
select case when count(*) = 0 then 'PASS' else 'FAIL' end as outsider_cannot_see_other_tokens from public.push_tokens;
select case when count(*) = 1 then 'PASS' else 'FAIL' end as outsider_sees_only_own_profile from public.profiles;
do $$
begin
  perform public.add_list_item((select id from public.lists limit 1), 'Intruder', 1, '');
  raise exception 'FAIL: outsider_cannot_add_item';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: outsider_cannot_add_item (%)', sqlerrm;
end $$;

rollback;
