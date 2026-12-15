// Repo backed by a Supabase client that carries the CALLER's access token (anon key), so
// the existing RLS decides everything. No service role key is used here.
import { ToolError } from './errors.ts';
import type { HouseholdSummary, Item, ListInfo, RemovedItem, Repo } from './types.ts';

// Minimal structural type so this file needs no Supabase import (and typechecks in Node).
export type UserDb = { from: (table: string) => any; rpc: (fn: string, args: Record<string, unknown>) => any };

const ITEM_COLUMNS =
  'id, list_id, name, quantity, unit, checked, added_by, purchased_by, purchased_at, updated_at, categories(name)';
const PG_INSUFFICIENT_PRIVILEGE = '42501';
const PG_FK_VIOLATION = '23503';

type Row = {
  id: string; list_id: string; name: string; quantity: number | string; unit: string | null; checked: boolean;
  added_by: string | null; purchased_by: string | null; purchased_at: string | null; updated_at: string;
  categories?: { name: string } | { name: string }[] | null;
};

function fail(error: { message?: string }, what: string): never {
  throw new Error(`${what}: ${error.message ?? 'database error'}`);
}

const normalise = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

function categoryName(row: Row): string | null {
  const c = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  return c?.name ?? null;
}

export function createRepo(db: UserDb, userId: string): Repo {
  async function displayNames(ids: readonly (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((i): i is string => !!i))];
    if (unique.length === 0) return new Map();
    const { data, error } = await db.from('profiles').select('id, display_name').in('id', unique);
    if (error) fail(error, 'profiles');
    return new Map((data ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]));
  }

  async function toItems(rows: readonly Row[]): Promise<Item[]> {
    const names = await displayNames(rows.flatMap((r) => [r.added_by, r.purchased_by]));
    return rows.map((r) => ({
      id: r.id,
      list_id: r.list_id,
      name: r.name,
      quantity: Number(r.quantity),
      unit: r.unit ?? '',
      category: categoryName(r),
      purchased: r.checked,
      added_by_name: (r.added_by && names.get(r.added_by)) || null,
      purchased_by_name: (r.purchased_by && names.get(r.purchased_by)) || null,
      purchased_at: r.purchased_at,
      updated_at: r.updated_at,
    }));
  }

  async function oneItem(id: string): Promise<Item | null> {
    const { data, error } = await db.from('list_items').select(ITEM_COLUMNS).eq('id', id).maybeSingle();
    if (error) fail(error, 'item');
    return data ? (await toItems([data]))[0] : null;
  }

  return {
    async listHouseholds() {
      const { data: members, error } = await db
        .from('household_members')
        .select('role, households(id, name)')
        .eq('user_id', userId); // RLS also shows other members' rows; we want only our own role
      if (error) fail(error, 'households');
      const rows = (members ?? []) as { role: 'owner' | 'member'; households: { id: string; name: string } | null }[];
      const households = rows.filter((m) => m.households);
      const ids = households.map((m) => m.households!.id);
      if (ids.length === 0) return [];

      const { data: lists, error: listError } = await db
        .from('lists').select('id, name, household_id').in('household_id', ids).order('name');
      if (listError) fail(listError, 'lists');
      const listRows = (lists ?? []) as ListInfo[];
      const { data: pending, error: pendingError } = await db
        .from('list_items').select('list_id').in('list_id', listRows.map((l) => l.id)).eq('checked', false);
      if (pendingError) fail(pendingError, 'pending');
      const counts = new Map<string, number>();
      for (const p of (pending ?? []) as { list_id: string }[]) counts.set(p.list_id, (counts.get(p.list_id) ?? 0) + 1);

      return households.map<HouseholdSummary>((m) => ({
        id: m.households!.id,
        name: m.households!.name,
        role: m.role,
        lists: listRows
          .filter((l) => l.household_id === m.households!.id)
          .map((l) => ({ id: l.id, name: l.name, pending_count: counts.get(l.id) ?? 0 })),
      }));
    },

    async getList(listId) {
      const { data, error } = await db.from('lists').select('id, name, household_id').eq('id', listId).maybeSingle();
      if (error) fail(error, 'list');
      return (data as ListInfo | null) ?? null;
    },

    async listItems(listId, { purchased, limit }) {
      let query = db.from('list_items').select(ITEM_COLUMNS).eq('list_id', listId).eq('checked', purchased);
      query = purchased ? query.order('purchased_at', { ascending: false }).limit(limit ?? 50) : query;
      const { data, error } = await query;
      if (error) fail(error, 'items');
      const items = await toItems(data ?? []);
      if (purchased) return items;
      return [...items].sort(
        (a, b) =>
          (a.category ?? '￿').localeCompare(b.category ?? '￿') || a.name.localeCompare(b.name),
      );
    },

    findItemById: oneItem,

    async findPendingByName(listId, name, unit) {
      let query = db
        .from('list_items').select(ITEM_COLUMNS)
        .eq('list_id', listId).eq('checked', false).eq('name_key', normalise(name));
      if (unit !== undefined) query = query.eq('unit_key', unit.trim().toLowerCase());
      const { data, error } = await query;
      if (error) fail(error, 'items');
      return toItems(data ?? []);
    },

    async resolveCategoryId(name) {
      const { data, error } = await db.from('categories').select('id, name');
      if (error) fail(error, 'categories');
      const wanted = name.trim().toLowerCase();
      const hit = (data ?? []).find((c: { name: string }) => c.name.toLowerCase() === wanted);
      return hit ? hit.id : null;
    },

    async addItem({ listId, name, quantity, unit, categoryId }) {
      const { data, error } = await db.rpc('add_list_item', {
        p_list_id: listId, p_name: name, p_quantity: quantity, p_unit: unit, p_category_id: categoryId,
      });
      if (error) {
        if (error.code === PG_INSUFFICIENT_PRIVILEGE || error.code === PG_FK_VIOLATION) {
          throw new ToolError('LIST_NOT_FOUND', 'List not found.');
        }
        fail(error, 'add_list_item');
      }
      const created = await oneItem((data as { id: string }).id);
      if (!created) fail({ message: 'item not readable after add' }, 'add_list_item');
      return created;
    },

    async setQuantity(itemId, quantity) {
      const { data, error } = await db
        .from('list_items')
        .update({ quantity, qty: String(quantity) })
        .eq('id', itemId).eq('checked', false)
        .select('id');
      if (error) fail(error, 'update');
      return data && data.length > 0 ? oneItem(itemId) : null;
    },

    async deleteItem(itemId) {
      const { data, error } = await db
        .from('list_items').delete().eq('id', itemId).eq('checked', false).select('id, name, quantity, unit');
      if (error) fail(error, 'delete');
      const row = (data ?? [])[0] as { id: string; name: string; quantity: number | string; unit: string | null } | undefined;
      return row ? ({ id: row.id, name: row.name, quantity: Number(row.quantity), unit: row.unit ?? '' } satisfies RemovedItem) : null;
    },

    async checkout(listId, itemIds) {
      const { data, error } = await db.rpc('checkout_list', { p_list_id: listId, p_item_ids: itemIds });
      if (error) fail(error, 'checkout_list');
      const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
      if (ids.length === 0) return [];
      const { data: rows, error: readError } = await db.from('list_items').select(ITEM_COLUMNS).in('id', ids);
      if (readError) fail(readError, 'items');
      return toItems(rows ?? []);
    },
  };
}
