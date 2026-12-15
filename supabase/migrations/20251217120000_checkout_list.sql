-- HomeCart KAN-57 (MCP): checkout_list.
--
-- "Checkout" in HomeCart means "we bought these": mark the list's pending items (all, or the
-- given ids) as purchased in ONE transaction, so a checkout is all-or-nothing. It reuses
-- set_item_purchased, so the list_items_audit trigger still stamps purchased_by / purchased_at
-- from auth.uid(). SECURITY INVOKER: RLS decides what the caller can see and change; there is
-- no new permission and no new table.
--
-- Do NOT apply to prod. ITE applies this to dev through homecart-migrate-dev.

create or replace function public.checkout_list(
  p_list_id uuid,
  p_item_ids uuid[] default null
)
returns setof public.list_items
language plpgsql
set search_path = public
as $$
declare
  r public.list_items;
  purchased public.list_items;
begin
  for r in
    select li.*
      from public.list_items li
     where li.list_id = p_list_id
       and not li.checked
       and (p_item_ids is null or li.id = any (p_item_ids))
     order by li.created_at, li.id
  loop
    purchased := public.set_item_purchased(r.id, true);
    return next purchased;
  end loop;
  return;
end;
$$;

revoke execute on function public.checkout_list(uuid, uuid[]) from public, anon;
grant execute on function public.checkout_list(uuid, uuid[]) to authenticated;
