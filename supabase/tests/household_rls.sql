-- Manual RLS check for household creation. Run on homecart-dev (never prod) in the
-- SQL editor or via psql. Everything is rolled back; no data is kept.
begin;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@example.invalid');

set local role authenticated;

-- User A creates a household (created_by omitted -> default auth.uid()), with RETURNING.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
with h as (insert into public.households (name) values ('A home') returning id, created_by)
select case when created_by = '00000000-0000-0000-0000-0000000000a1' then 'PASS' else 'FAIL' end as a_creates_with_returning from h;

select case when exists (select 1 from public.household_members where user_id = auth.uid() and role = 'owner')
  then 'PASS' else 'FAIL' end as creator_is_owner;

-- Spoofing created_by must be rejected (expect 42501).
do $$
begin
  insert into public.households (name, created_by) values ('spoof', '00000000-0000-0000-0000-0000000000b2');
  raise exception 'FAIL: spoofed insert succeeded';
exception when insufficient_privilege then
  raise notice 'PASS: spoofed insert rejected';
end $$;

-- Capture A's invite code while still A, then switch to B.
-- Fixpack 3 (KAN-53) hides households.invite_code from direct SELECT; owners use the RPC.
select public.get_household_invite_code((select id from public.households where name = 'A home')) as a_invite_code \gset

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select case when count(*) = 0 then 'PASS' else 'FAIL' end as b_cannot_see_a from public.households;

select public.join_household_by_invite(:'a_invite_code') is not null as b_joined;
select case when role = 'member' then 'PASS' else 'FAIL' end as b_is_member
from public.household_members where user_id = auth.uid();

-- KAN-50: B (a member) can load members without 54001 recursion and sees both rows.
select case when count(*) = 2 then 'PASS' else 'FAIL' end as creator_can_load_members
from public.household_members;

-- Back to A (owner): load members and lists, then create a list.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select case when count(*) = 2 then 'PASS' else 'FAIL' end as creator_can_load_members_as_owner
from public.household_members;
select case when count(*) = 0 then 'PASS' else 'FAIL' end as creator_can_load_lists
from public.lists;
with l as (
  insert into public.lists (household_id, name)
  select id, 'Groceries' from public.households where name = 'A home'
  returning id
)
select case when count(*) = 1 then 'PASS' else 'FAIL' end as creator_can_create_list from l;

-- A third user with no household must not see A's members, lists or household.
reset role;
insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select case when count(*) = 0 then 'PASS' else 'FAIL' end as non_member_cannot_read_members
from public.household_members;
select case when count(*) = 0 then 'PASS' else 'FAIL' end as non_member_cannot_read_lists
from public.lists;

-- Back to B for the direct-insert check.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

-- Direct membership insert is not allowed (expect 42501).
do $$
begin
  insert into public.household_members (household_id, user_id, role)
  select id, auth.uid(), 'owner' from public.households limit 1;
  raise exception 'FAIL: direct member insert succeeded';
exception when insufficient_privilege then
  raise notice 'PASS: direct member insert rejected';
end $$;

rollback;
