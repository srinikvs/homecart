-- Lock down EXECUTE on SECURITY DEFINER functions.
-- Supabase default privileges grant EXECUTE to anon/authenticated directly,
-- so revoking from PUBLIC alone is not enough; revoke from roles explicitly.

-- Trigger function: never callable directly by API roles.
revoke execute on function public.handle_new_household() from public, anon, authenticated;

-- RPC called by the app as a signed-in user only.
revoke execute on function public.join_household_by_invite(text) from public, anon;
grant execute on function public.join_household_by_invite(text) to authenticated;
