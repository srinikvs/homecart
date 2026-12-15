import { supabase } from '@/lib/supabase';
import type { ListItem, Profile } from '@/lib/types';

/** Add via the merge RPC so concurrent adds by two members never duplicate (KAN-51). */
export async function addItem(args: {
  listId: string;
  name: string;
  quantity: number;
  unit: string;
  categoryId: string | null;
}): Promise<ListItem> {
  const { data, error } = await supabase.rpc('add_list_item', {
    p_list_id: args.listId,
    p_name: args.name,
    p_quantity: args.quantity,
    p_unit: args.unit,
    p_category_id: args.categoryId,
  });
  if (error) throw error;
  return data as ListItem;
}

export async function setPurchased(itemId: string, purchased: boolean): Promise<ListItem> {
  const { data, error } = await supabase.rpc('set_item_purchased', {
    p_item_id: itemId,
    p_purchased: purchased,
  });
  if (error) throw error;
  return data as ListItem;
}

export async function updateItem(
  itemId: string,
  patch: { name: string; quantity: number; unit: string; categoryId: string | null },
): Promise<void> {
  const { error } = await supabase
    .from('list_items')
    .update({
      name: patch.name,
      quantity: patch.quantity,
      qty: String(patch.quantity),
      unit: patch.unit,
      category_id: patch.categoryId,
    })
    .eq('id', itemId);
  if (error) throw error;
}

export async function deleteItemRemote(itemId: string): Promise<{ error: { message: string } | null }> {
  const { error } = await supabase.from('list_items').delete().eq('id', itemId);
  return { error };
}

/** Display names for the given user ids (profiles are visible within a shared household). */
export async function fetchProfileNames(userIds: readonly string[]): Promise<Record<string, string>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return {};
  const { data, error } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((p: Profile) => [p.id, p.display_name]));
}

const UNIQUE_VIOLATION = '23505';

/** Readable message from an Error or a PostgREST error object. */
export function messageOf(e: unknown, fallback: string): string {
  if (e && typeof e === 'object') {
    const { message, code } = e as { message?: unknown; code?: unknown };
    if (code === UNIQUE_VIOLATION) return 'An identical pending item already exists on this list.';
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

export function personLabel(id: string | null, names: Record<string, string>, fallback = 'Reminder'): string {
  return id ? (names[id] ?? 'A member') : fallback;
}

/** Fire-and-forget push for item_added / item_purchased; never blocks or fails the UI. */
export function notifyItemEvent(event: 'item_added' | 'item_purchased', itemId: string): void {
  void supabase.functions.invoke('notify', { body: { event, itemId } }).catch(() => undefined);
}
