-- HomeCart Fixpack 3 (KAN-43): KAN-51 merge, KAN-52 added/purchased by, KAN-53 roles,
-- KAN-54 delete, plus categories, reminders, time zone, push plumbing and history.
--
-- Do NOT apply to prod. ITE runs this on dev through homecart-migrate-dev, then re-runs
-- supabase/tests/household_rls.sql and supabase/tests/fixpack3_rls.sql.
-- Companion file 20251216120100_reminders_cron.sql schedules the reminder processor.

-- ---------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------

create or replace function public.is_valid_timezone(tz text)
returns boolean
language plpgsql
stable
set search_path = public
as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end;
$$;

-- Owner (admin) check. SECURITY DEFINER so it does not re-enter household_members RLS.
create or replace function public.is_household_owner(hid uuid)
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
      and hm.role = 'owner'
  );
$$;

revoke execute on function public.is_household_owner(uuid) from public, anon;
grant execute on function public.is_household_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------------
-- KAN-53 / AC19: owner decision (Veera, 2026-12-14). Members CAN create and edit lists
-- and items (the existing lists_* / list_items_* policies already allow every member of
-- the household and nobody else, so household isolation is unchanged). Admin-only:
-- invite code/link, inviting, removing members, deleting the household.
-- ---------------------------------------------------------------------------------

-- AC15: household time zone (IANA name), used to compute reminder schedules.
alter table public.households
  add column if not exists timezone text not null default 'UTC';
alter table public.households
  add constraint households_timezone_valid check (public.is_valid_timezone(timezone));

-- Hide the invite code from members: column-level SELECT without invite_code.
-- Owners read it through get_household_invite_code(); service_role is unaffected.
revoke select on public.households from authenticated;
grant select (id, name, created_by, created_at, timezone) on public.households to authenticated;

create or replace function public.get_household_invite_code(hid uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  code text;
begin
  if not public.is_household_owner(hid) then
    raise exception 'Only the household admin can view the invite code' using errcode = '42501';
  end if;
  select h.invite_code into code from public.households h where h.id = hid;
  return code;
end;
$$;

create or replace function public.regenerate_household_invite_code(hid uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  code text;
begin
  if not public.is_household_owner(hid) then
    raise exception 'Only the household admin can generate an invite code' using errcode = '42501';
  end if;
  update public.households h
     set invite_code = lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
   where h.id = hid
  returning h.invite_code into code;
  return code;
end;
$$;

revoke execute on function public.get_household_invite_code(uuid) from public, anon;
revoke execute on function public.regenerate_household_invite_code(uuid) from public, anon;
grant execute on function public.get_household_invite_code(uuid) to authenticated;
grant execute on function public.regenerate_household_invite_code(uuid) to authenticated;

-- Household settings and deletion: owner only.
drop policy if exists households_update on public.households;
create policy households_update on public.households
  for update to authenticated
  using (public.is_household_owner(id))
  with check (public.is_household_owner(id));

drop policy if exists households_delete on public.households;
create policy households_delete on public.households
  for delete to authenticated
  using (public.is_household_owner(id));

-- Removing members: owner only, and never the owner's own row.
drop policy if exists household_members_delete on public.household_members;
create policy household_members_delete on public.household_members
  for delete to authenticated
  using (public.is_household_owner(household_id) and user_id <> (select auth.uid()));

-- ---------------------------------------------------------------------------------
-- KAN-52 / AC10: display names for "added by" / "purchased by".
-- ---------------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) > 0),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.shares_household_with(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = uid
  );
$$;

revoke execute on function public.shares_household_with(uuid) from public, anon;
grant execute on function public.shares_household_with(uuid) to authenticated;

grant select, insert, update on public.profiles to authenticated;

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_household_with(id));

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(new.email, '@', 1), ''),
      'Member'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

insert into public.profiles (id, display_name)
select u.id, coalesce(nullif(split_part(u.email, '@', 1), ''), 'Member')
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------------
-- AC7: preloaded categories.
-- ---------------------------------------------------------------------------------

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null
);

alter table public.categories enable row level security;
grant select on public.categories to authenticated;

create policy categories_select on public.categories
  for select to authenticated
  using (true);

insert into public.categories (name, sort_order) values
  ('Vegetables', 1),
  ('Fruits', 2),
  ('Dairy & Eggs', 3),
  ('Bakery', 4),
  ('Pantry', 5),
  ('Paper Products', 6),
  ('Personal Care', 7),
  ('Cleaning', 8),
  ('Other', 9)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------------
-- list_items: quantity/unit/category, purchase audit, merge key.
-- ---------------------------------------------------------------------------------

alter table public.list_items
  add column if not exists quantity numeric not null default 1 check (quantity > 0),
  add column if not exists unit text not null default '',
  add column if not exists category_id uuid references public.categories (id) on delete set null,
  add column if not exists purchased_by uuid references auth.users (id) on delete set null,
  add column if not exists purchased_at timestamptz,
  add column if not exists name_key text
    generated always as (regexp_replace(lower(btrim(name)), '\s+', ' ', 'g')) stored,
  add column if not exists unit_key text
    generated always as (lower(btrim(unit))) stored;

-- Carry over numeric quantities from the legacy free-text qty column.
update public.list_items
   set quantity = coalesce(
     nullif(case when qty ~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' then qty::numeric end, 0),
     1
   );

update public.list_items
   set purchased_at = updated_at
 where checked and purchased_at is null;

create index if not exists list_items_category_id_idx on public.list_items (category_id);
create index if not exists list_items_purchased_at_idx on public.list_items (list_id, purchased_at desc) where checked;

-- Fold pre-existing pending duplicates (same list, name, unit) into the oldest row so the
-- unique index below can be created.
with dupes as (
  select list_id, name_key, unit_key,
         (array_agg(id order by created_at, id))[1] as keep_id,
         sum(quantity) as total
  from public.list_items
  where not checked
  group by list_id, name_key, unit_key
  having count(*) > 1
),
bumped as (
  update public.list_items li
     set quantity = d.total
    from dupes d
   where li.id = d.keep_id
  returning li.id
)
delete from public.list_items li
using dupes d
where not li.checked
  and li.list_id = d.list_id
  and li.name_key = d.name_key
  and li.unit_key = d.unit_key
  and li.id <> d.keep_id;

-- KAN-51 / AC6: one pending row per product (case-insensitive name) and unit per list.
-- This is what makes concurrent adds by two members merge instead of duplicate.
create unique index if not exists list_items_pending_unique
  on public.list_items (list_id, name_key, unit_key)
  where checked = false;

-- KAN-52 / AC10: purchase audit is written by the database, so it cannot be spoofed.
create or replace function public.list_items_audit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.added_by := coalesce(new.added_by, (select auth.uid()));
    if new.checked then
      new.purchased_by := (select auth.uid());
      new.purchased_at := now();
    else
      new.purchased_by := null;
      new.purchased_at := null;
    end if;
    return new;
  end if;

  new.added_by := old.added_by;
  if new.checked and not old.checked then
    new.purchased_by := (select auth.uid());
    new.purchased_at := now();
  elsif not new.checked and old.checked then
    new.purchased_by := null;
    new.purchased_at := null;
  else
    new.purchased_by := old.purchased_by;
    new.purchased_at := old.purchased_at;
  end if;
  return new;
end;
$$;

drop trigger if exists list_items_audit on public.list_items;
create trigger list_items_audit
  before insert or update on public.list_items
  for each row
  execute function public.list_items_audit();

-- KAN-51: add an item, merging into the pending row for the same product and unit.
-- SECURITY INVOKER: RLS still decides who may write to the list.
create or replace function public.add_list_item(
  p_list_id uuid,
  p_name text,
  p_quantity numeric default 1,
  p_unit text default '',
  p_category_id uuid default null
)
returns public.list_items
language plpgsql
set search_path = public
as $$
declare
  result public.list_items;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;

  insert into public.list_items (list_id, name, quantity, qty, unit, category_id, added_by)
  values (
    p_list_id,
    btrim(p_name),
    p_quantity,
    p_quantity::text,
    coalesce(btrim(p_unit), ''),
    p_category_id,
    (select auth.uid())
  )
  on conflict (list_id, name_key, unit_key) where checked = false
  do update set
    quantity = public.list_items.quantity + excluded.quantity,
    qty = (public.list_items.quantity + excluded.quantity)::text,
    category_id = coalesce(public.list_items.category_id, excluded.category_id)
  returning * into result;

  return result;
end;
$$;

-- Mark purchased / restore. Restoring while an identical pending item exists folds the
-- quantity into that pending item instead of violating the unique index.
create or replace function public.set_item_purchased(p_item_id uuid, p_purchased boolean)
returns public.list_items
language plpgsql
set search_path = public
as $$
declare
  result public.list_items;
  src public.list_items;
begin
  update public.list_items
     set checked = p_purchased
   where id = p_item_id
  returning * into result;

  if not found then
    raise exception 'Item not found';
  end if;
  return result;
exception when unique_violation then
  select * into src from public.list_items where id = p_item_id;
  update public.list_items t
     set quantity = t.quantity + src.quantity,
         qty = (t.quantity + src.quantity)::text
   where t.list_id = src.list_id
     and t.name_key = src.name_key
     and t.unit_key = src.unit_key
     and not t.checked
  returning t.* into result;
  delete from public.list_items where id = p_item_id;
  return result;
end;
$$;

revoke execute on function public.add_list_item(uuid, text, numeric, text, uuid) from public, anon;
revoke execute on function public.set_item_purchased(uuid, boolean) from public, anon;
grant execute on function public.add_list_item(uuid, text, numeric, text, uuid) to authenticated;
grant execute on function public.set_item_purchased(uuid, boolean) to authenticated;

-- KAN-54 / AC5: Realtime DELETE events are delivered without RLS, so the payload carries
-- only the primary key (default replica identity). The client removes by id. Do not set
-- REPLICA IDENTITY FULL: it would broadcast deleted rows to every subscriber.

-- ---------------------------------------------------------------------------------
-- AC12-AC15: reminders. next_run is computed by the app in the household time zone and
-- advanced by the process-reminders Edge Function (service role).
-- ---------------------------------------------------------------------------------

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null references public.lists (id) on delete cascade,
  product_name text not null check (char_length(btrim(product_name)) > 0),
  quantity numeric not null default 1 check (quantity > 0),
  unit text not null default '',
  category_id uuid references public.categories (id) on delete set null,
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly', 'quarterly', 'custom')),
  interval_days integer check (interval_days between 1 and 365),
  start_date date not null default current_date,
  day_of_week smallint check (day_of_week between 0 and 6),
  day_of_month smallint check (day_of_month between 1 and 31),
  time_of_day time not null default '09:00',
  enabled boolean not null default true,
  next_run timestamptz,
  last_run timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reminders_schedule_shape check (
    (frequency <> 'custom' or interval_days is not null)
    and (frequency not in ('weekly', 'biweekly') or day_of_week is not null)
    and (frequency not in ('monthly', 'quarterly') or day_of_month is not null)
  )
);

create index if not exists reminders_household_id_idx on public.reminders (household_id);
create index if not exists reminders_due_idx on public.reminders (next_run) where enabled;

create trigger reminders_set_updated_at
  before update on public.reminders
  for each row
  execute function public.set_updated_at();

alter table public.reminders enable row level security;
grant select, insert, update, delete on public.reminders to authenticated;

create policy reminders_select on public.reminders
  for select to authenticated
  using (public.is_household_member(household_id));

create policy reminders_insert on public.reminders
  for insert to authenticated
  with check (
    public.is_household_member(household_id)
    and exists (select 1 from public.lists l where l.id = list_id and l.household_id = reminders.household_id)
  );

create policy reminders_update on public.reminders
  for update to authenticated
  using (public.is_household_member(household_id))
  with check (
    public.is_household_member(household_id)
    and exists (select 1 from public.lists l where l.id = list_id and l.household_id = reminders.household_id)
  );

create policy reminders_delete on public.reminders
  for delete to authenticated
  using (public.is_household_member(household_id));

-- ---------------------------------------------------------------------------------
-- AC16: push plumbing. Tokens are registered through an RPC (a token that moves to a new
-- signed-in user is reassigned); preferences are per user.
-- ---------------------------------------------------------------------------------

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  platform text,
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_id_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
grant select, delete on public.push_tokens to authenticated;

create policy push_tokens_select on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_tokens_delete on public.push_tokens
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.register_push_token(p_token text, p_platform text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated';
  end if;
  if p_token is null or btrim(p_token) = '' then
    raise exception 'Push token is required';
  end if;
  insert into public.push_tokens (user_id, token, platform)
  values ((select auth.uid()), btrim(p_token), p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create table if not exists public.notification_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  item_added boolean not null default true,
  item_purchased boolean not null default true,
  reminder_run boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
grant select, insert, update on public.notification_preferences to authenticated;

create policy notification_preferences_select on public.notification_preferences
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notification_preferences_insert on public.notification_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy notification_preferences_update on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
