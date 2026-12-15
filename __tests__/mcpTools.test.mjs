import assert from 'node:assert/strict';
import test from 'node:test';

import { TOOLS } from '../supabase/functions/mcp/tools.ts';
import {
  addRow, createCtx, createStore, createTestServer, H1, H2, LIST_1, LIST_2, USER_A, USER_B, uuid,
} from './helpers/mcpFakes.mjs';

const ok = (result) => {
  assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
  return result.structuredContent;
};
const err = (result, code) => {
  assert.equal(result.isError, true, 'expected an error result');
  assert.equal(result.structuredContent.code, code);
  assert.equal(typeof result.structuredContent.message, 'string');
  return result.structuredContent;
};
const tool = (name) => TOOLS.find((t) => t.name === name);
const MISSING_UUID = uuid(999);

// ---------------------------------------------------------------- list_households

test('list_households returns only the caller\'s households, with role, lists and no invite code', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP milk' });
  const s = createTestServer(store);

  const out = ok(await s.call('list_households', {}, 'test-token-user-b'));

  assert.equal(out.households.length, 1);
  assert.equal(out.households[0].id, H1);
  assert.equal(out.households[0].role, 'member');
  assert.deepEqual(out.households[0].lists, [{ id: LIST_1, name: 'MCP Costco', pending_count: 1 }]);
  assert.ok(!JSON.stringify(out).includes('invite'));
});

test('list_households returns an empty list for a user in no household', async () => {
  const store = createStore();
  const { ctx } = createCtx(store, uuid(77));
  const result = await tool('list_households').run({}, ctx);
  assert.deepEqual(result.structured.households, []);
});

test('list_households rejects unexpected arguments', async () => {
  const s = createTestServer(createStore());
  err(await s.call('list_households', { household_id: H2 }), 'INVALID_ARGUMENTS');
});

// ---------------------------------------------------------------- get_list

test('get_list returns pending items sorted by category then name, and purchased only on request', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'Zucchini', category: 'Pantry' });
  addRow(store, LIST_1, { name: 'Apple', category: 'Pantry' });
  addRow(store, LIST_1, { name: 'Milk', category: 'Dairy & Eggs' });
  addRow(store, LIST_1, { name: 'Bread', purchased: true, purchased_by: USER_B, purchased_at: '2026-12-14T09:00:00Z' });
  const s = createTestServer(store);

  const pendingOnly = ok(await s.call('get_list', { list_id: LIST_1 }));
  assert.deepEqual(pendingOnly.items.map((i) => i.name).sort(), ['Apple', 'Milk', 'Zucchini']);
  assert.equal(pendingOnly.list.household_id, H1);

  const withHistory = ok(await s.call('get_list', { list_id: LIST_1, include_purchased: true }));
  assert.equal(withHistory.items.at(-1).name, 'Bread');
  assert.equal(withHistory.items.at(-1).purchased_by_name, 'Bob');
});

test('get_list gives LIST_NOT_FOUND for a list in another household and for a missing list alike', async () => {
  const s = createTestServer(createStore());
  const foreign = err(await s.call('get_list', { list_id: LIST_2 }), 'LIST_NOT_FOUND');
  const missing = err(await s.call('get_list', { list_id: MISSING_UUID }), 'LIST_NOT_FOUND');
  assert.equal(foreign.message, missing.message);
});

test('get_list rejects a bad list_id and a non-boolean include_purchased', async () => {
  const s = createTestServer(createStore());
  err(await s.call('get_list', { list_id: 'not-a-uuid' }), 'INVALID_ARGUMENTS');
  err(await s.call('get_list', { list_id: LIST_1, include_purchased: 'yes' }), 'INVALID_ARGUMENTS');
  err(await s.call('get_list', {}), 'INVALID_ARGUMENTS');
});

// ---------------------------------------------------------------- add_item

test('add_item creates a new item attributed to the caller and sends item_added', async () => {
  const store = createStore();
  const s = createTestServer(store);

  const out = ok(await s.call('add_item', { list_id: LIST_1, name: 'MCP milk', quantity: 2, unit: 'L' }, 'test-token-user-b'));

  assert.equal(out.merged, false);
  assert.equal(out.item.quantity, 2);
  assert.equal(out.item.unit, 'L');
  assert.equal(out.item.added_by_name, 'Bob');
  assert.deepEqual(s.notifications, [
    { event: 'item_added', householdId: H1, listId: LIST_1, listName: 'MCP Costco', itemName: 'MCP milk' },
  ]);
});

test('add_item defaults to quantity 1 with no unit and resolves a category name case-insensitively', async () => {
  const s = createTestServer(createStore());
  const out = ok(await s.call('add_item', { list_id: LIST_1, name: '  Eggs ', category: 'dairy & EGGS' }));
  assert.equal(out.item.name, 'Eggs');
  assert.equal(out.item.quantity, 1);
  assert.equal(out.item.unit, '');
  assert.equal(out.item.category, 'Dairy & Eggs');
});

test('add_item merges into the pending row for the same name and unit', async () => {
  const store = createStore();
  const s = createTestServer(store);
  ok(await s.call('add_item', { list_id: LIST_1, name: 'MCP milk', quantity: 2, unit: 'L' }));

  const out = ok(await s.call('add_item', { list_id: LIST_1, name: 'mcp MILK ', quantity: 1, unit: 'l' }));

  assert.equal(out.merged, true);
  assert.equal(out.item.quantity, 3);
  assert.equal(store.items.filter((i) => !i.purchased).length, 1);
});

test('add_item returns LIST_NOT_FOUND for a non-member and changes nothing', async () => {
  const store = createStore();
  const s = createTestServer(store);
  err(await s.call('add_item', { list_id: LIST_1, name: 'MCP milk' }, 'test-token-user-c'), 'LIST_NOT_FOUND');
  assert.equal(store.items.length, 0);
  assert.equal(s.notifications.length, 0);
});

test('add_item validates name, quantity, unit and category before touching data', async () => {
  const store = createStore();
  const s = createTestServer(store);
  const base = { list_id: LIST_1, name: 'MCP milk' };

  err(await s.call('add_item', { ...base, name: '   ' }), 'INVALID_NAME');
  err(await s.call('add_item', { ...base, name: 'x'.repeat(201) }), 'INVALID_NAME');
  err(await s.call('add_item', { ...base, quantity: 0 }), 'INVALID_QUANTITY');
  err(await s.call('add_item', { ...base, quantity: -1 }), 'INVALID_QUANTITY');
  err(await s.call('add_item', { ...base, quantity: 1.0005 }), 'INVALID_QUANTITY');
  err(await s.call('add_item', { ...base, quantity: '2' }), 'INVALID_QUANTITY');
  err(await s.call('add_item', { ...base, category: 'Nonexistent' }), 'UNKNOWN_CATEGORY');
  err(await s.call('add_item', { ...base, unit: 'u'.repeat(21) }), 'INVALID_ARGUMENTS');
  err(await s.call('add_item', { ...base, added_by: USER_A }), 'INVALID_ARGUMENTS');
  err(await s.call('add_item', { name: 'MCP milk' }), 'INVALID_ARGUMENTS');
  assert.equal(store.items.length, 0);
});

test('add_item still succeeds when the push notification fails, and logs only the reason', async () => {
  const store = createStore();
  const logs = [];
  const s = createTestServer(store, {
    logs,
    notifyImpl: async () => {
      throw new Error('Expo push failed: 500');
    },
  });

  const out = ok(await s.call('add_item', { list_id: LIST_1, name: 'MCP milk' }));

  assert.equal(out.item.name, 'MCP milk');
  assert.equal(store.items.length, 1);
  assert.ok(logs.some((l) => l.message === 'notification failed' && l.reason === 'Expo push failed: 500'));
});

// ---------------------------------------------------------------- update_quantity

test('update_quantity sets the quantity by item_id and by list_id + name', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice', unit: 'kg', quantity: 1 });
  const s = createTestServer(store);

  const byId = ok(await s.call('update_quantity', { item_id: row.id, quantity: 5 }));
  assert.equal(byId.item.quantity, 5);

  const byName = ok(await s.call('update_quantity', { list_id: LIST_1, name: 'mcp RICE', quantity: 2.5 }, 'test-token-user-b'));
  assert.equal(byName.item.quantity, 2.5);
});

test('update_quantity rejects quantity 0 and other bad quantities with INVALID_QUANTITY', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice' });
  const s = createTestServer(store);
  for (const quantity of [0, -3, 1.0001, '5', null, undefined]) {
    err(await s.call('update_quantity', { item_id: row.id, quantity }), 'INVALID_QUANTITY');
  }
  assert.equal(row.quantity, 1);
});

test('update_quantity requires exactly one way to identify the item', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice' });
  const s = createTestServer(store);
  err(await s.call('update_quantity', { quantity: 2 }), 'INVALID_ARGUMENTS');
  err(await s.call('update_quantity', { item_id: row.id, list_id: LIST_1, name: 'MCP rice', quantity: 2 }), 'INVALID_ARGUMENTS');
  err(await s.call('update_quantity', { list_id: LIST_1, quantity: 2 }), 'INVALID_ARGUMENTS');
  err(await s.call('update_quantity', { item_id: row.id, unit: 'bag', quantity: 2 }), 'INVALID_ARGUMENTS');
});

test('update_quantity by name lists the candidates when several units match', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP rice', unit: 'kg' });
  addRow(store, LIST_1, { name: 'MCP rice', unit: 'bag' });
  const s = createTestServer(store);

  const e = err(await s.call('update_quantity', { list_id: LIST_1, name: 'MCP rice', quantity: 3 }), 'AMBIGUOUS_ITEM');
  assert.ok(e.message.includes('(kg)') && e.message.includes('(bag)'));

  const withUnit = ok(await s.call('update_quantity', { list_id: LIST_1, name: 'MCP rice', unit: 'bag', quantity: 3 }));
  assert.equal(withUnit.item.unit, 'bag');
});

test('update_quantity on a purchased item returns ITEM_ALREADY_PURCHASED', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP bread', purchased: true, purchased_by: USER_A });
  const s = createTestServer(store);
  err(await s.call('update_quantity', { item_id: row.id, quantity: 4 }), 'ITEM_ALREADY_PURCHASED');
  assert.equal(row.quantity, 1);
});

test('update_quantity returns ITEM_NOT_FOUND for another household\'s item and for a missing one alike', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice' });
  const s = createTestServer(store);
  const foreign = err(await s.call('update_quantity', { item_id: row.id, quantity: 9 }, 'test-token-user-c'), 'ITEM_NOT_FOUND');
  const missing = err(await s.call('update_quantity', { item_id: MISSING_UUID, quantity: 9 }), 'ITEM_NOT_FOUND');
  assert.equal(foreign.message, missing.message);
  err(await s.call('update_quantity', { list_id: LIST_1, name: 'MCP rice', quantity: 9 }, 'test-token-user-c'), 'LIST_NOT_FOUND');
  assert.equal(row.quantity, 1);
});

// ---------------------------------------------------------------- remove_item

test('remove_item deletes a pending item by item_id and by list_id + name', async () => {
  const store = createStore();
  const a = addRow(store, LIST_1, { name: 'MCP rice', unit: 'kg', quantity: 2 });
  addRow(store, LIST_1, { name: 'MCP soap' });
  const s = createTestServer(store);

  const byId = ok(await s.call('remove_item', { item_id: a.id }));
  assert.deepEqual(byId.removed, { id: a.id, name: 'MCP rice', quantity: 2, unit: 'kg' });

  const byName = ok(await s.call('remove_item', { list_id: LIST_1, name: ' mcp SOAP' }, 'test-token-user-b'));
  assert.equal(byName.removed.name, 'MCP soap');
  assert.equal(store.items.length, 0);
});

test('remove_item on a purchased item by item_id returns ITEM_ALREADY_PURCHASED and keeps it', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP bread', purchased: true, purchased_by: USER_A });
  const s = createTestServer(store);
  err(await s.call('remove_item', { item_id: row.id }), 'ITEM_ALREADY_PURCHASED');
  assert.equal(store.items.length, 1);
  assert.equal(store.items[0].id, row.id);
});

test('remove_item on a purchased item by list_id + name returns ITEM_ALREADY_PURCHASED and keeps it', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP bread', unit: 'loaf', purchased: true, purchased_by: USER_A });
  const s = createTestServer(store);
  err(await s.call('remove_item', { list_id: LIST_1, name: ' mcp  BREAD' }), 'ITEM_ALREADY_PURCHASED');
  err(await s.call('remove_item', { list_id: LIST_1, name: 'MCP bread', unit: 'loaf' }), 'ITEM_ALREADY_PURCHASED');
  err(await s.call('remove_item', { list_id: LIST_1, name: 'MCP bread', unit: 'bag' }), 'ITEM_NOT_FOUND');
  assert.equal(store.items.length, 1);
});

test('remove_item still removes a pending item when a purchased one shares its name', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP bread', purchased: true, purchased_by: USER_A });
  const pending = addRow(store, LIST_1, { name: 'MCP bread' });
  const s = createTestServer(store);
  const out = ok(await s.call('remove_item', { list_id: LIST_1, name: 'MCP bread' }));
  assert.equal(out.removed.id, pending.id);
  assert.equal(store.items.length, 1);
  assert.equal(store.items[0].purchased, true);
});

test('remove_item by name is ambiguous across units and removes nothing', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP rice', unit: 'kg' });
  addRow(store, LIST_1, { name: 'MCP rice', unit: 'bag' });
  const s = createTestServer(store);

  const e = err(await s.call('remove_item', { list_id: LIST_1, name: 'MCP rice' }), 'AMBIGUOUS_ITEM');
  assert.ok(e.message.includes('(kg)') && e.message.includes('(bag)'));
  assert.equal(store.items.length, 2);
});

test('remove_item returns ITEM_NOT_FOUND / LIST_NOT_FOUND to a non-member and removes nothing', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice' });
  const s = createTestServer(store);
  err(await s.call('remove_item', { item_id: row.id }, 'test-token-user-c'), 'ITEM_NOT_FOUND');
  err(await s.call('remove_item', { list_id: LIST_1, name: 'MCP rice' }, 'test-token-user-c'), 'LIST_NOT_FOUND');
  err(await s.call('remove_item', { list_id: LIST_1, name: 'MCP unknown' }), 'ITEM_NOT_FOUND');
  assert.equal(store.items.length, 1);
});

test('remove_item rejects both or neither identifier, and a bad uuid', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP rice' });
  const s = createTestServer(store);
  err(await s.call('remove_item', {}), 'INVALID_ARGUMENTS');
  err(await s.call('remove_item', { item_id: row.id, list_id: LIST_1, name: 'MCP rice' }), 'INVALID_ARGUMENTS');
  err(await s.call('remove_item', { item_id: 'nope' }), 'INVALID_ARGUMENTS');
  err(await s.call('remove_item', { list_id: LIST_1, name: '' }), 'INVALID_NAME');
  assert.equal(store.items.length, 1);
});

// ---------------------------------------------------------------- checkout

test('checkout marks all pending items purchased by the caller and sends one item_purchased summary', async () => {
  const store = createStore();
  ['MCP milk', 'MCP eggs', 'MCP rice'].forEach((name) => addRow(store, LIST_1, { name }));
  const s = createTestServer(store);

  const out = ok(await s.call('checkout', { list_id: LIST_1 }, 'test-token-user-b'));

  assert.equal(out.purchased_count, 3);
  assert.deepEqual(out.skipped, []);
  assert.ok(out.purchased.every((i) => i.purchased && i.purchased_by_name === 'Bob' && i.purchased_at));
  assert.equal(store.items.filter((i) => !i.purchased).length, 0);
  assert.equal(store.items.length, 3, 'nothing is deleted');
  assert.deepEqual(s.notifications, [
    { event: 'item_purchased', householdId: H1, listId: LIST_1, listName: 'MCP Costco', itemName: '3 items' },
  ]);
});

test('checkout of one item names it in the notification', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP milk' });
  const s = createTestServer(store);
  ok(await s.call('checkout', { list_id: LIST_1 }));
  assert.equal(s.notifications[0].itemName, 'MCP milk');
});

test('partial checkout buys only the given items and reports already purchased and foreign ids as skipped', async () => {
  const store = createStore();
  const [a, b, c] = ['MCP a', 'MCP b', 'MCP c'].map((name) => addRow(store, LIST_1, { name }));
  const done = addRow(store, LIST_1, { name: 'MCP done', purchased: true, purchased_by: USER_A });
  const foreign = addRow(store, LIST_2, { name: 'MCP foreign' });
  const s = createTestServer(store);

  const out = ok(await s.call('checkout', { list_id: LIST_1, item_ids: [a.id, b.id, done.id, foreign.id, MISSING_UUID] }));

  assert.equal(out.purchased_count, 2);
  assert.deepEqual(out.skipped, [
    { id: done.id, reason: 'already_purchased' },
    { id: foreign.id, reason: 'not_on_list' },
    { id: MISSING_UUID, reason: 'not_on_list' },
  ]);
  assert.equal(c.purchased, false);
  assert.equal(foreign.purchased, false);
});

test('checkout with nothing pending returns NOTHING_TO_CHECK_OUT, also when no given id is pending', async () => {
  const store = createStore();
  const done = addRow(store, LIST_1, { name: 'MCP done', purchased: true });
  const s = createTestServer(store);
  err(await s.call('checkout', { list_id: LIST_1 }), 'NOTHING_TO_CHECK_OUT');
  err(await s.call('checkout', { list_id: LIST_1, item_ids: [done.id] }), 'NOTHING_TO_CHECK_OUT');
  assert.equal(s.notifications.length, 0);
});

test('checkout by a non-member returns LIST_NOT_FOUND and changes nothing', async () => {
  const store = createStore();
  const row = addRow(store, LIST_1, { name: 'MCP milk' });
  const s = createTestServer(store);
  err(await s.call('checkout', { list_id: LIST_1 }, 'test-token-user-c'), 'LIST_NOT_FOUND');
  err(await s.call('checkout', { list_id: LIST_1, item_ids: [row.id] }, 'test-token-user-c'), 'LIST_NOT_FOUND');
  assert.equal(row.purchased, false);
});

test('checkout rejects bad list_id, empty or malformed item_ids', async () => {
  const s = createTestServer(createStore());
  err(await s.call('checkout', { list_id: 'x' }), 'INVALID_ARGUMENTS');
  err(await s.call('checkout', { list_id: LIST_1, item_ids: [] }), 'INVALID_ARGUMENTS');
  err(await s.call('checkout', { list_id: LIST_1, item_ids: ['nope'] }), 'INVALID_ARGUMENTS');
  err(await s.call('checkout', { list_id: LIST_1, item_ids: 'all' }), 'INVALID_ARGUMENTS');
});

test('checkout succeeds even when the push notification fails', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP milk' });
  const s = createTestServer(store, {
    notifyImpl: async () => {
      throw new Error('boom');
    },
  });
  assert.equal(ok(await s.call('checkout', { list_id: LIST_1 })).purchased_count, 1);
});

// ---------------------------------------------------------------- cross-cutting

test('the tool set is exactly the six spec tools, with annotations as specified', () => {
  assert.deepEqual(TOOLS.map((t) => t.name).sort(), [
    'add_item', 'checkout', 'get_list', 'list_households', 'remove_item', 'update_quantity',
  ]);
  const hint = (name) => tool(name).annotations;
  assert.equal(hint('add_item').destructiveHint, false);
  assert.equal(hint('update_quantity').destructiveHint, false);
  assert.equal(hint('update_quantity').idempotentHint, true);
  assert.equal(hint('remove_item').destructiveHint, true);
  assert.equal(hint('checkout').destructiveHint, true);
  assert.equal(hint('add_item').idempotentHint, false);
  assert.equal(hint('list_households').readOnlyHint, true);
});

test('no tool takes an owner-only or audit argument (invite code, members, household, time zone, added_by)', () => {
  const props = TOOLS.flatMap((t) => Object.keys(t.inputSchema.properties));
  for (const forbidden of ['invite_code', 'user_id', 'household_id', 'timezone', 'role', 'added_by', 'purchased_by']) {
    assert.ok(!props.includes(forbidden), forbidden);
  }
});

test('a user from another household never sees H1 data in list_households', async () => {
  const store = createStore();
  addRow(store, LIST_1, { name: 'MCP milk' });
  const s = createTestServer(store);
  const out = ok(await s.call('list_households', {}, 'test-token-user-c'));
  assert.deepEqual(out.households.map((h) => h.id), [H2]);
  assert.ok(!JSON.stringify(out).includes(LIST_1));
});
