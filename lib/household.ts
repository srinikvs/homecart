import { supabase } from '@/lib/supabase';
import type { Household, HouseholdRole } from '@/lib/types';

// invite_code is intentionally not selectable by members (KAN-53); never use select('*').
const HOUSEHOLD_COLUMNS = 'id, name, created_by, created_at, timezone';

export type Membership = { household: Household; role: HouseholdRole };

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export async function getMyMembership(): Promise<Membership | null> {
  // The stored session, not getUser(): a failed network call must never read as "no household".
  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError;
  const user = auth.session?.user;
  if (!user) throw new Error('Not signed in');

  const { data: membership,error: memberError } = await supabase
    .from('household_members')
    .select('household_id, role')
    .eq('user_id', user.id)
    .order('joined_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (memberError) throw memberError;
  if (!membership) return null;

  const { data: household, error } = await supabase
    .from('households')
    .select(HOUSEHOLD_COLUMNS)
    .eq('id', membership.household_id)
    .single();

  if (error) throw error;
  return { household, role: membership.role as HouseholdRole };
}

export async function getMyHousehold(): Promise<Household | null> {
  return (await getMyMembership())?.household ?? null;
}

export async function createHousehold(name: string): Promise<Household> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const trimmed = name.trim();
  if (!trimmed) throw new Error('Household name is required');

  const { data, error } = await supabase
    .from('households')
    // created_by defaults to auth.uid() in the database and is enforced by RLS.
    .insert({ name: trimmed, timezone: deviceTimeZone() })
    .select(HOUSEHOLD_COLUMNS)
    .single();

  if (error) throw error;
  return data;
}

export async function joinHouseholdByInvite(inviteCode: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_household_by_invite', {
    code: inviteCode.trim(),
  });
  if (error) throw error;
  return data as string;
}

/** Owner only: the database raises 42501 for members. */
export async function getInviteCode(householdId: string): Promise<string> {
  const { data, error } = await supabase.rpc('get_household_invite_code', { hid: householdId });
  if (error) throw error;
  return data as string;
}

/** Owner only. */
export async function regenerateInviteCode(householdId: string): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_household_invite_code', { hid: householdId });
  if (error) throw error;
  return data as string;
}

/** Owner only (RLS). Reminder schedules use this zone (AC15). */
export async function updateHouseholdTimezone(householdId: string, timezone: string): Promise<void> {
  const { data, error } = await supabase
    .from('households')
    .update({ timezone })
    .eq('id', householdId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Only the household admin can change the time zone');
}
