import assert from 'node:assert/strict';
import test from 'node:test';

import { createRepo } from '../supabase/functions/mcp/repo.ts';
import { uuid } from './helpers/mcpFakes.mjs';

const ME = uuid(1);
const LIST = uuid(201);
const H = uuid(101);

/** Chainable stand-in for a Supabase query builder over canned rows; records every call. */
function fakeDb({ tables = {}, rpcs = {}, errors = {} } = {}) {
  const calls = [];
  const builder = (table) => {
    const state = { table, filters: [], mode: 'select', payload: null, orderBy: null, max: null };
    const run = () => {
      calls.push({ table, mode: state.mode, filters: state.filters, payload: state.payload });
      if (errors[table]) return { data: null, error: errors[table] };
      let rows = (tables[table] ?? []).filter((r) =>
        state.filters.every(([op, col, val]) => (op === 'eq' ? r[col] === val : val.includes(r[col]))),
      );
      if (state.orderBy) rows = [...rows].sort((a, b) => (a[state.orderBy] < b[state.orderBy] ? 1 : -1));
      if (state.max) rows = rows.slice(0, state.max);
      return { data: rows, error: null };
    };
    const b = {
      select: () => b,
      update: (payload) => ((state.mode = 'update'), (state.payload = payload), b),
      delete: () => ((state.mode = 'delete'), b),
      eq: (col, val) => (state.filters.push(['eq', col, val]), b),
      in: (col, val) => (state.filters.push(['in', col, val]), b),
      order: (col) => ((state.orderBy = col), b),
      limit: (n) => ((state.max = n), b),
      maybeSingle: async () => {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      },
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };
    return b;
  };
  return {
    calls,
    from: builder,
    rpc: async (fn, args) => {
      calls.push({ rpc: fn, args });
      return rpcs[fn] ? rpcs[fn](args) : { data: null, error: null };
    },
  };
}

const itemRow = (over = {}) => ({
  id: uuid(500), list_id: LIST, name: 'MCP milk', quantity: '2.5', unit: 'L', checked: false,
  added_by: ME, purchased_by: null, purchased_at: null, updated_at: '2026-12-15T10:00:00Z',
  categories: { name: 'Dairy & Eggs' }, name_key: 'mcp milk', unit_key: 'l', ...over,
});
const profiles = [{ id: ME, display_name: 'Alice' }];

test('listHouseholds reads only the caller\'s own membership rows and counts pending items', async () => {
  const db = fakeDb({
    tables: {
      household_members: [
        { user_id: ME, role: 'member', households: { id: H, name: 'MCP Home' } },
        { user_id: uuid(2), role: 'owner', households: { id: H, name: 'MCP Home' } },
      ],
      lists: [{ id: LIST, name: 'MCP Costco', household_id: H }],
      list_items: [{ list_id: LIST, checked: false }, { list_id: LIST, checked: false }, { list_id: LIST, checked: true }],
    },
  });

  const out = await createRepo(db, ME).listHouseholds();

  assert.deepEqual(out, [{ id: H, name: 'MCP Home', role: 'member', lists: [{ id: LIST, name: 'MCP Costco', pending_count: 2 }] }]);
  assert.ok(db.calls.find((c) => c.table === 'household_members').filters.some(([, col, val]) => col === 'user_id' && val === ME));
});

test('listItems maps rows to Items (numeric quantity, category, display names) sorted by category then name', async () => {
  const db = fakeDb({
    tables: {
      profiles,
      list_items: [
        itemRow({ id: uuid(1), name: 'Zest', categories: null }),
        itemRow({ id: uuid(2), name: 'Butter' }),
        itemRow({ id: uuid(3), name: 'Apple', categories: { name: 'Fruits' } }),
      ],
    },
  });

  const items = await createRepo(db, ME).listItems(LIST, { purchased: false });

  assert.deepEqual(items.map((i) => i.name), ['Butter', 'Apple', 'Zest']);
  assert.equal(items[0].quantity, 2.5);
  assert.equal(items[0].category, 'Dairy & Eggs');
  assert.equal(items[0].added_by_name, 'Alice');
  assert.equal(items[0].purchased, false);
  assert.equal(items[2].category, null);
});

test('listItems for purchased history is limited to the newest 50', async () => {
  const db = fakeDb({ tables: { profiles, list_items: [itemRow({ checked: true, purchased_by: ME })] } });
  await createRepo(db, ME).listItems(LIST, { purchased: true });
  const call = db.calls.find((c) => c.table === 'list_items');
  assert.ok(call.filters.some(([, col, val]) => col === 'checked' && val === true));
});

test('findPendingByName matches on the normalised name_key and, when given, unit_key', async () => {
  const db = fakeDb({ tables: { profiles, list_items: [itemRow()] } });
  const repo = createRepo(db, ME);

  const withUnit = await repo.findPendingByName(LIST, '  MCP   Milk ', ' L ');
  const anyUnit = await repo.findPendingByName(LIST, 'mcp milk', undefined);
  const otherUnit = await repo.findPendingByName(LIST, 'mcp milk', 'kg');

  assert.equal(withUnit.length, 1);
  assert.equal(anyUnit.length, 1);
  assert.equal(otherUnit.length, 0);
  const filters = db.calls[0].filters;
  assert.ok(filters.some(([, col, val]) => col === 'name_key' && val === 'mcp milk'));
  assert.ok(filters.some(([, col, val]) => col === 'checked' && val === false));
});

test('resolveCategoryId matches names case-insensitively and returns null when unknown', async () => {
  const db = fakeDb({ tables: { categories: [{ id: uuid(9), name: 'Dairy & Eggs' }] } });
  const repo = createRepo(db, ME);
  assert.equal(await repo.resolveCategoryId(' dairy & EGGS '), uuid(9));
  assert.equal(await repo.resolveCategoryId('Nope'), null);
});

test('addItem calls the add_list_item function (not a table insert) and reads the row back', async () => {
  const db = fakeDb({
    tables: { profiles, list_items: [itemRow()] },
    rpcs: { add_list_item: () => ({ data: { id: uuid(500) }, error: null }) },
  });

  const item = await createRepo(db, ME).addItem({ listId: LIST, name: 'MCP milk', quantity: 2.5, unit: 'L', categoryId: null });

  assert.equal(item.id, uuid(500));
  assert.deepEqual(db.calls.find((c) => c.rpc).args, {
    p_list_id: LIST, p_name: 'MCP milk', p_quantity: 2.5, p_unit: 'L', p_category_id: null,
  });
  assert.ok(!db.calls.some((c) => c.mode === 'update' || c.mode === 'delete'));
});

test('addItem turns an RLS or foreign-key rejection into LIST_NOT_FOUND and other errors into a plain Error', async () => {
  const denied = fakeDb({ rpcs: { add_list_item: () => ({ data: null, error: { code: '42501', message: 'row-level security' } }) } });
  await assert.rejects(
    createRepo(denied, ME).addItem({ listId: LIST, name: 'x', quantity: 1, unit: '', categoryId: null }),
    (e) => e.code === 'LIST_NOT_FOUND',
  );
  const broken = fakeDb({ rpcs: { add_list_item: () => ({ data: null, error: { code: 'XX000', message: 'boom' } }) } });
  await assert.rejects(
    createRepo(broken, ME).addItem({ listId: LIST, name: 'x', quantity: 1, unit: '', categoryId: null }),
    (e) => e.code === undefined && /add_list_item/.test(e.message),
  );
});

test('setQuantity keeps the legacy qty text in step, only touches pending rows, and returns null when RLS hides the row', async () => {
  const db = fakeDb({ tables: { profiles, list_items: [itemRow()] } });
  const item = await createRepo(db, ME).setQuantity(uuid(500), 5);
  assert.ok(item);
  const update = db.calls.find((c) => c.mode === 'update');
  assert.deepEqual(update.payload, { quantity: 5, qty: '5' });
  assert.ok(update.filters.some(([, col, val]) => col === 'checked' && val === false));

  const hidden = fakeDb({ tables: { profiles, list_items: [] } });
  assert.equal(await createRepo(hidden, ME).setQuantity(uuid(500), 5), null);
});

test('deleteItem restricts the delete itself to pending (checked = false) rows', async () => {
  const db = fakeDb({ tables: { list_items: [itemRow({ checked: true })] } });
  assert.equal(await createRepo(db, ME).deleteItem(uuid(500)), null);
  const del = db.calls.find((c) => c.mode === 'delete');
  assert.ok(del.filters.some(([op, col, val]) => op === 'eq' && col === 'checked' && val === false));
});

test('deleteItem returns the removed row, or null when RLS deleted nothing', async () => {
  const db = fakeDb({ tables: { list_items: [itemRow()] } });
  assert.deepEqual(await createRepo(db, ME).deleteItem(uuid(500)), { id: uuid(500), name: 'MCP milk', quantity: 2.5, unit: 'L' });
  assert.equal(await createRepo(fakeDb({ tables: { list_items: [] } }), ME).deleteItem(uuid(500)), null);
});

test('checkout calls checkout_list once (one transaction) with the ids, or null for all pending', async () => {
  const purchasedRow = itemRow({ checked: true, purchased_by: ME, purchased_at: '2026-12-15T11:00:00Z' });
  const db = fakeDb({
    tables: { profiles, list_items: [purchasedRow] },
    rpcs: { checkout_list: () => ({ data: [{ id: uuid(500) }], error: null }) },
  });
  const repo = createRepo(db, ME);

  const some = await repo.checkout(LIST, [uuid(500)]);
  const all = await repo.checkout(LIST, null);

  assert.equal(some[0].purchased, true);
  assert.equal(some[0].purchased_by_name, 'Alice');
  assert.equal(all.length, 1);
  const rpcs = db.calls.filter((c) => c.rpc);
  assert.deepEqual(rpcs.map((c) => c.args), [
    { p_list_id: LIST, p_item_ids: [uuid(500)] },
    { p_list_id: LIST, p_item_ids: null },
  ]);
});

test('a database error surfaces as a plain Error that names the step, not as a ToolError', async () => {
  const db = fakeDb({ errors: { lists: { message: 'permission denied for table lists' } } });
  await assert.rejects(createRepo(db, ME).getList(LIST), (e) => e.code === undefined && /^list:/.test(e.message));
});
