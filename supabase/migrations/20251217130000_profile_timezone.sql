-- KAN-59 fix 5: each user's own IANA time zone, used to type and show reminder times.
-- Apply to dev only, after approval. The existing profiles RLS policies already limit
-- inserts and updates to the user's own row, and they cover the new column.
alter table public.profiles add column if not exists timezone text;

-- Shape check only; the app validates that the name is a real zone.
alter table public.profiles drop constraint if exists profiles_timezone_format;
alter table public.profiles add constraint profiles_timezone_format
  check (timezone is null or (char_length(timezone) <= 64 and timezone ~ '^[A-Za-z][A-Za-z0-9_+/-]*$'));
