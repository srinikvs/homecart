import { supabase } from '@/lib/supabase';
import type { Household } from '@/lib/types';

export async function getMyHousehold(): Promise<Household | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership, error: memberError } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (memberError) throw memberError;
  if (!membership) return null;

  const { data: household, error } = await supabase
    .from('households')
    .select('*')
    .eq('id', membership.household_id)
    .single();

  if (error) throw error;
  return household;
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
    .insert({ name: trimmed })
    .select()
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