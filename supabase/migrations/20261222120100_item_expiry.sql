-- TestFlight feedback: an "Expiring soon" section for bought food.
-- expires_on is typed by a member after buying; used_up_at takes the item off that section
-- without removing it from History. The existing list_items policies cover both columns.
-- Apply to dev first through homecart-migrate-dev.

alter table public.list_items
  add column if not exists expires_on date,
  add column if not exists used_up_at timestamptz;

-- Moving a bought item back to the list starts over: both values belong to that purchase.
create or replace function public.list_items_reset_expiry()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.checked and not new.checked then
    new.expires_on := null;
    new.used_up_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists list_items_reset_expiry on public.list_items;
create trigger list_items_reset_expiry
  before update on public.list_items
  for each row
  execute function public.list_items_reset_expiry();
