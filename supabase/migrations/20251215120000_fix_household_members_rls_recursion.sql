-- KAN-50: after creating a household, GET /rest/v1/household_members returned 500
-- (Postgres 54001 "stack depth limit exceeded"), so lists failed to load and the
-- invite/members screen was unreachable.
--
-- Root cause: public.is_household_member() was SECURITY INVOKER and reads
-- public.household_members. The household_members SELECT policy calls
-- is_household_member(), so evaluating the policy re-entered the policy forever.
-- is_list_member() has the same shape (lists JOIN household_members).
--
-- Fix: the membership helpers run as SECURITY DEFINER (owner bypasses RLS, so the
-- lookup does not re-evaluate the policy) with a fixed search_path. They only ever
-- answer "is the CALLER a member?" via auth.uid(), so they leak nothing about
-- other users or households. Per-household isolation is unchanged.
--
-- Existing behavior kept from 20251214120000_household_create_rls.sql:
--   * creator becomes owner via the SECURITY DEFINER trigger
--   * households_select also lets the creator read the row returned by insert
--   * joining as 'member' is RPC-only (join_household_by_invite); there is
--     deliberately no INSERT policy on household_members
--
-- Do not apply to prod. Verify on dev with supabase/tests/household_rls.sql.

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = hid
      and hm.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_list_member(lid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lists l
    inner join public.household_members hm on hm.household_id = l.household_id
    where l.id = lid
      and hm.user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_household_member(uuid) from public, anon;
revoke execute on function public.is_list_member(uuid) from public, anon;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_list_member(uuid) to authenticated;

-- Members can read the members of their own household(s); a user can always read
-- their own membership row. No other household's members are visible.
drop policy if exists household_members_select on public.household_members;
create policy household_members_select on public.household_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_household_member(household_id)
  );
