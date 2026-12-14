-- KAN-43 D1: creating a household failed with 42501 (RLS violation) for every user.
--
-- Root cause: the client does insert(...).select(). PostgreSQL checks the SELECT
-- policy on the RETURNING row immediately after the insert, BEFORE the AFTER
-- trigger has added the creator to household_members, so is_household_member(id)
-- was false and the whole statement was rejected.
--
-- Fix:
--   * households_select also allows the creator (created_by = auth.uid()).
--     This only exposes rows the user created themselves; isolation is intact.
--   * created_by defaults to auth.uid(), so clients need not send it. The insert
--     policy still requires created_by = auth.uid(), so it cannot be spoofed.
--   * The creator trigger runs SECURITY DEFINER with an empty search_path and
--     makes the creator the 'owner' (admin) member.
--   * Joining as 'member' stays RPC-only (join_household_by_invite, SECURITY
--     DEFINER). There is deliberately no direct INSERT policy on household_members.
--
-- Apply to homecart-dev ONLY (project ref omguciptbhaiaawmgtyo, never prod):
--   supabase link --project-ref omguciptbhaiaawmgtyo && supabase db push
-- or paste this file into the dev project's SQL editor. Verify with
-- supabase/tests/household_rls.sql.

alter table public.households
  alter column created_by set default auth.uid();

drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select to authenticated
  using (
    created_by = (select auth.uid())
    or public.is_household_member(id)
  );

drop policy if exists households_insert on public.households;
create policy households_insert on public.households
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create or replace function public.handle_new_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is distinct from auth.uid() then
    raise exception 'Household creator mismatch';
  end if;
  insert into public.household_members (household_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (household_id, user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_household() from public, anon, authenticated;
