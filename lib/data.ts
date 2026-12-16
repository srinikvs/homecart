import { UserError } from '@/lib/errorText';
import { supabase } from '@/lib/supabase';
import type { HouseholdMember, ListItem, ShoppingList } from '@/lib/types';

/** Name of the one shared list created for a household that has none. */
export const DEFAULT_LIST_NAME = 'Shopping';

const PAST_ITEM_LIMIT = 500;

export async function fetchLists(householdId: string): Promise<ShoppingList[]> {
  const { data, error } = await supabase
    .from('lists')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createList(householdId: string, name: string): Promise<ShoppingList> {
  const trimmed = name.trim();
  if (!trimmed) throw new UserError('Enter a list name');
  const { data, error } = await supabase.from('lists').insert({ household_id: householdId, name: trimmed }).select('*').single();
  if (error) throw error;
  return data;
}

/** The household's first list, creating the shared one on the first write. */
export async function ensureDefaultList(householdId: string): Promise<ShoppingList> {
  const [first] = await fetchLists(householdId);
  return first ?? createList(householdId, DEFAULT_LIST_NAME);
}

/** Names of the household's own items, newest first, for suggestions. */
export async function fetchPastItemNames(householdId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('list_items')
    .select('name, lists!inner(household_id)')
    .eq('lists.household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(PAST_ITEM_LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => row.name as string);
}

export async function fetchPendingSummary(householdId: string, limit: number): Promise<{ count: number; latest: ListItem[] }> {
  const { data, count, error } = await supabase
    .from('list_items')
    .select('*, lists!inner(household_id)', { count: 'exact' })
    .eq('lists.household_id', householdId)
    .eq('checked', false)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return { count: count ?? 0, latest: (data ?? []) as ListItem[] };
}

export async function fetchMembers(householdId: string): Promise<HouseholdMember[]> {
  const { data, error } = await supabase
    .from('household_members')
    .select('*')
    .eq('household_id', householdId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as HouseholdMember[];
}
