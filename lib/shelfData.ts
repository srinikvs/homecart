import { UserError } from '@/lib/errorText';
import { supabase } from '@/lib/supabase';
import type { ListItem } from '@/lib/types';

/** Postgres and PostgREST codes for a column that does not exist (migration not applied). */
const MISSING_COLUMN = new Set(['42703', 'PGRST204']);

/** Bought items expiring on or before `until`, soonest first. Null while expiry is unavailable. */
export async function fetchExpiring(householdId: string, until: string): Promise<ListItem[] | null> {
  const { data, error } = await supabase
    .from('list_items')
    .select('*, lists!inner(household_id)')
    .eq('lists.household_id', householdId)
    .eq('checked', true)
    .is('used_up_at', null)
    .lte('expires_on', until)
    .order('expires_on', { ascending: true });
  if (error && MISSING_COLUMN.has(error.code)) return null;
  if (error) throw error;
  return (data ?? []) as ListItem[];
}

async function patchBought(itemId: string, patch: { expires_on?: string | null; used_up_at?: string }): Promise<void> {
  const { data, error } = await supabase.from('list_items').update(patch).eq('id', itemId).eq('checked', true).select('id');
  if (error) throw error;
  if (!data?.length) throw new UserError('This item changed or was removed. Check the list and try again.');
}

export const setExpiry = (itemId: string, expiresOn: string | null) => patchBought(itemId, { expires_on: expiresOn });

export const markUsedUp = (itemId: string) => patchBought(itemId, { used_up_at: new Date().toISOString() });
