-- HomeCart MVP schema: households, members, lists, items

create type public.household_role as enum ('owner', 'member');

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  invite_code text not null unique default lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.household_role not null default 'member',
  joined_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  qty text not null default '1',
  checked boolean not null default false,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index household_members_user_id_idx on public.household_members (user_id);
create index household_members_household_id_idx on public.household_members (household_id);
create index lists_household_id_idx on public.lists (household_id);
create index list_items_list_id_idx on public.list_items (list_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger list_items_set_updated_at
  before update on public.list_items
  for each row
  execute function public.set_updated_at();

create or replace function public.handle_new_household()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.created_by is distinct from auth.uid() then
    raise exception 'Household creator mismatch';
  end if;
  insert into public.household_members (household_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger on_household_created
  after insert on public.households
  for each row
  execute function public.handle_new_household();

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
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
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.lists l
    inner join public.household_members hm on hm.household_id = l.household_id
    where l.id = lid
      and hm.user_id = (select auth.uid())
  );
$$;

create or replace function public.join_household_by_invite(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  normalized text;
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  normalized := lower(trim(code));
  if normalized = '' then
    raise exception 'Invite code is required';
  end if;

  select h.id into hid
  from public.households h
  where h.invite_code = normalized;

  if hid is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (hid, uid, 'member')
  on conflict (household_id, user_id) do nothing;

  return hid;
end;
$$;

revoke all on function public.join_household_by_invite(text) from public;
revoke all on function public.handle_new_household() from public;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.households to authenticated;
grant select, insert, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.lists to authenticated;
grant select, insert, update, delete on public.list_items to authenticated;
grant execute on function public.join_household_by_invite(text) to authenticated;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_list_member(uuid) to authenticated;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;

create policy households_select on public.households
  for select to authenticated
  using (public.is_household_member(id));

create policy households_insert on public.households
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy households_update on public.households
  for update to authenticated
  using (public.is_household_member(id))
  with check (public.is_household_member(id));

create policy household_members_select on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

create policy lists_select on public.lists
  for select to authenticated
  using (public.is_household_member(household_id));

create policy lists_insert on public.lists
  for insert to authenticated
  with check (public.is_household_member(household_id));

create policy lists_update on public.lists
  for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy lists_delete on public.lists
  for delete to authenticated
  using (public.is_household_member(household_id));

create policy list_items_select on public.list_items
  for select to authenticated
  using (public.is_list_member(list_id));

create policy list_items_insert on public.list_items
  for insert to authenticated
  with check (
    public.is_list_member(list_id)
    and (added_by is null or added_by = (select auth.uid()))
  );

create policy list_items_update on public.list_items
  for update to authenticated
  using (public.is_list_member(list_id))
  with check (public.is_list_member(list_id));

create policy list_items_delete on public.list_items
  for delete to authenticated
  using (public.is_list_member(list_id));

alter publication supabase_realtime add table public.list_items;