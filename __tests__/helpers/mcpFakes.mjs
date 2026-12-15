// In-memory stand-in for the Supabase-backed Repo. It enforces household membership the way
// RLS does: rows of other households are simply invisible (null / empty), never "forbidden".
import { createMcpHandler } from '../../supabase/functions/mcp/protocol.ts';
import { createRateLimiter } from '../../supabase/functions/mcp/rateLimit.ts';
import { ToolError } from '../../supabase/functions/mcp/errors.ts';

export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const USER_A = uuid(1); // owner of H1
export const USER_B = uuid(2); // member of H1
export const USER_C = uuid(3); // owner of H2
export const H1 = uuid(101);
export const H2 = uuid(102);
export const LIST_1 = uuid(201); // in H1
export const LIST_2 = uuid(202); // in H2
export const CATEGORIES = { Pantry: uuid(301), 'Dairy & Eggs': uuid(302) };

export function createStore() {
  return {
    seq: 1000,
    members: [
      { household_id: H1, user_id: USER_A, role: 'owner' },
      { household_id: H1, user_id: USER_B, role: 'member' },
      { household_id: H2, user_id: USER_C, role: 'owner' },
    ],
    households: [
      { id: H1, name: 'MCP Home' },
      { id: H2, name: 'MCP Other' },
    ],
    lists: [
      { id: LIST_1, name: 'MCP Costco', household_id: H1 },
      { id: LIST_2, name: 'MCP Secret', household_id: H2 },
    ],
    items: [],
    profiles: { [USER_A]: 'Alice', [USER_B]: 'Bob', [USER_C]: 'Cara' },
  };
}

const key = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const clone = (o) => JSON.parse(JSON.stringify(o));

export function addRow(store, listId, fields) {
  store.seq += 1;
  const row = {
    id: uuid(store.seq),
    list_id: listId,
    name: 'x',
    quantity: 1,
    unit: '',
    category: null,
    purchased: false,
    added_by: USER_A,
    purchased_by: null,
    purchased_at: null,
    updated_at: '2026-12-15T10:00:00Z',
    ...fields,
  };
  store.items.push(row);
  return row;
}

export function createFakeRepo(store, userId) {
  const myHouseholds = () => store.members.filter((m) => m.user_id === userId).map((m) => m.household_id);
  const visibleList = (id) => store.lists.find((l) => l.id === id && myHouseholds().includes(l.household_id));
  const visibleItem = (id) => {
    const item = store.items.find((i) => i.id === id);
    return item && visibleList(item.list_id) ? item : undefined;
  };
  const view = (row) => {
    const { added_by, purchased_by, ...rest } = row;
    return clone({
      ...rest,
      added_by_name: store.profiles[added_by] ?? null,
      purchased_by_name: purchased_by ? (store.profiles[purchased_by] ?? null) : null,
    });
  };

  return {
    async listHouseholds() {
      return store.households
        .filter((h) => myHouseholds().includes(h.id))
        .map((h) => ({
          id: h.id,
          name: h.name,
          role: store.members.find((m) => m.household_id === h.id && m.user_id === userId).role,
          lists: store.lists
            .filter((l) => l.household_id === h.id)
            .map((l) => ({
              id: l.id,
              name: l.name,
              pending_count: store.items.filter((i) => i.list_id === l.id && !i.purchased).length,
            })),
        }));
    },
    async getList(listId) {
      const l = visibleList(listId);
      return l ? clone(l) : null;
    },
    async listItems(listId, { purchased, limit }) {
      if (!visibleList(listId)) return [];
      const rows = store.items.filter((i) => i.list_id === listId && i.purchased === purchased);
      return (purchased ? rows.slice(-(limit ?? 50)).reverse() : rows).map(view);
    },
    async findItemById(id) {
      const i = visibleItem(id);
      return i ? view(i) : null;
    },
    async findPendingByName(listId, name, unit) {
      if (!visibleList(listId)) return [];
      return store.items
        .filter(
          (i) =>
            i.list_id === listId && !i.purchased && key(i.name) === key(name) &&
            (unit === undefined || i.unit.trim().toLowerCase() === unit.trim().toLowerCase()),
        )
        .map(view);
    },
    async resolveCategoryId(name) {
      const hit = Object.keys(CATEGORIES).find((c) => c.toLowerCase() === name.trim().toLowerCase());
      return hit ? CATEGORIES[hit] : null;
    },
    async addItem({ listId, name, quantity, unit, categoryId }) {
      if (!visibleList(listId)) throw new ToolError('LIST_NOT_FOUND', 'List not found.');
      const existing = store.items.find(
        (i) => i.list_id === listId && !i.purchased && key(i.name) === key(name) && key(i.unit) === key(unit),
      );
      if (existing) {
        existing.quantity += quantity;
        return view(existing);
      }
      const category = Object.keys(CATEGORIES).find((c) => CATEGORIES[c] === categoryId) ?? null;
      return view(addRow(store, listId, { name, quantity, unit, category, added_by: userId }));
    },
    async setQuantity(id, quantity) {
      const i = visibleItem(id);
      if (!i || i.purchased) return null;
      i.quantity = quantity;
      return view(i);
    },
    async deleteItem(id) {
      const i = visibleItem(id);
      if (!i || i.purchased) return null;
      store.items.splice(store.items.indexOf(i), 1);
      return { id: i.id, name: i.name, quantity: i.quantity, unit: i.unit };
    },
    async checkout(listId, itemIds) {
      if (!visibleList(listId)) return [];
      const rows = store.items.filter((i) => i.list_id === listId && !i.purchased && (!itemIds || itemIds.includes(i.id)));
      rows.forEach((i) => Object.assign(i, { purchased: true, purchased_by: userId, purchased_at: '2026-12-15T11:00:00Z' }));
      return rows.map(view);
    },
  };
}

/** A context for calling tools directly. */
export function createCtx(store, userId, overrides = {}) {
  const notifications = [];
  const logs = [];
  const ctx = {
    userId,
    repo: createFakeRepo(store, userId),
    notify: async (event, info) => {
      notifications.push({ event, ...info });
    },
    log: (message, fields) => logs.push({ message, ...fields }),
    ...overrides,
  };
  return { ctx, notifications, logs };
}

// Obviously fake tokens: token -> user id.
export const TOKENS = { 'test-token-user-a': USER_A, 'test-token-user-b': USER_B, 'test-token-user-c': USER_C };

/** An MCP HTTP handler wired to fakes, plus helpers to call it. */
export function createTestServer(store, { limit = 60, notifyImpl, logs = [] } = {}) {
  const notifications = [];
  const handler = createMcpHandler({
    authenticate: async (token) => {
      const userId = TOKENS[token];
      if (!userId) return null;
      return {
        userId,
        repo: createFakeRepo(store, userId),
        notify: notifyImpl ?? (async (event, info) => void notifications.push({ event, ...info })),
      };
    },
    rateLimiter: createRateLimiter({ limit }),
    log: (message, fields) => logs.push({ message, ...fields }),
    newRequestId: () => 'req-test-1',
  });

  const request = (body, token = 'test-token-user-a', extraHeaders = {}) =>
    handler(
      new Request('https://example.test/functions/v1/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extraHeaders },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );

  let nextId = 1;
  const rpc = async (method, params, token) => {
    const res = await request({ jsonrpc: '2.0', id: nextId++, method, params }, token);
    return { res, body: await res.json() };
  };
  const call = async (name, args, token) => (await rpc('tools/call', { name, arguments: args }, token)).body.result;

  return { handler, request, rpc, call, notifications, logs };
}
