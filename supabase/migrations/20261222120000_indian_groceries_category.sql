-- TestFlight feedback: an "Indian Groceries" category, listed just before "Other".
-- Apply to dev first through homecart-migrate-dev.

insert into public.categories (name, sort_order) values ('Indian Groceries', 9)
on conflict (name) do nothing;

update public.categories set sort_order = 10 where name = 'Other';
