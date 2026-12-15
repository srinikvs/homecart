// The six MCP tools. Each is a thin layer over Repo (Supabase tables, functions and RLS).
import { itemNotFound, listNotFound, ToolError } from './errors.ts';
import { schemas } from './schemas.ts';
import type { Item, NotifyEvent, NotifyInfo, ToolContext, ToolResult } from './types.ts';
import {
  parseArgs, parseCategory, parseItemIds, parseItemRef, parseName, parseQuantity, parseUnit, parseUuid,
  type Args, type ItemRef,
} from './validate.ts';

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: object;
  outputSchema: object;
  annotations: Record<string, boolean>;
  run: (rawArgs: unknown, ctx: ToolContext) => Promise<ToolResult>;
};

/** A push failure must never fail the tool call: log the reason and carry on. */
async function notifySafely(ctx: ToolContext, event: NotifyEvent, info: NotifyInfo): Promise<void> {
  try {
    await ctx.notify(event, info);
  } catch (e) {
    ctx.log('notification failed', { event, reason: e instanceof Error ? e.message.slice(0, 120) : 'unknown' });
  }
}

function describeCandidates(items: readonly Item[]): string {
  return items.map((i) => `${i.name}${i.unit ? ` (${i.unit})` : ''} [id ${i.id}]`).join(', ');
}

async function resolvePending(ref: ItemRef, ctx: ToolContext): Promise<Item> {
  if (ref.kind === 'id') {
    const item = await ctx.repo.findItemById(ref.itemId);
    if (!item) throw itemNotFound();
    return item;
  }
  if (!(await ctx.repo.getList(ref.listId))) throw listNotFound();
  const matches = await ctx.repo.findPendingByName(ref.listId, ref.name, ref.unit);
  if (matches.length === 0) throw itemNotFound();
  if (matches.length > 1) {
    throw new ToolError('AMBIGUOUS_ITEM', `More than one item matches. Say which unit: ${describeCandidates(matches)}.`);
  }
  return matches[0];
}

const alreadyPurchased = () =>
  new ToolError('ITEM_ALREADY_PURCHASED', 'That item is already purchased; purchased items are history.');

async function resolveById(itemId: string, ctx: ToolContext): Promise<string> {
  const item = await ctx.repo.findItemById(itemId);
  if (!item) throw itemNotFound();
  if (item.purchased) throw alreadyPurchased();
  return item.id;
}

const normaliseKey = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const PURCHASED_LOOKUP_LIMIT = 1000;

/** Pending match by name; if there is none but a purchased item matches, say so rather than "not found". */
async function resolveRemovableByName(ref: Extract<ItemRef, { kind: 'name' }>, ctx: ToolContext): Promise<string> {
  if (!(await ctx.repo.getList(ref.listId))) throw listNotFound();
  const pending = await ctx.repo.findPendingByName(ref.listId, ref.name, ref.unit);
  if (pending.length === 1) return pending[0].id;
  if (pending.length > 1) {
    throw new ToolError('AMBIGUOUS_ITEM', `More than one item matches. Say which unit: ${describeCandidates(pending)}.`);
  }
  const purchased = await ctx.repo.listItems(ref.listId, { purchased: true, limit: PURCHASED_LOOKUP_LIMIT });
  const wantedUnit = ref.unit === undefined ? undefined : normaliseKey(ref.unit);
  const hit = purchased.some(
    (i) => normaliseKey(i.name) === normaliseKey(ref.name) && (wantedUnit === undefined || normaliseKey(i.unit) === wantedUnit),
  );
  throw hit ? alreadyPurchased() : itemNotFound();
}

const listHouseholds: ToolDefinition = {
  name: 'list_households',
  description: 'List the households you belong to, with their lists and how many pending items each has. Use it to find list IDs.',
  inputSchema: schemas.list_households.input,
  outputSchema: schemas.list_households.output,
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  async run(rawArgs, ctx) {
    parseArgs(rawArgs, []);
    const households = await ctx.repo.listHouseholds();
    return { structured: { households }, text: `You belong to ${households.length} household(s).` };
  },
};

const getList: ToolDefinition = {
  name: 'get_list',
  description: 'Get a list and its items (pending by category then name; purchased items, newest first, last 50, on request). Use it to find item IDs.',
  inputSchema: schemas.get_list.input,
  outputSchema: schemas.get_list.output,
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  async run(rawArgs, ctx) {
    const args = parseArgs(rawArgs, ['list_id', 'include_purchased']);
    const listId = parseUuid(args.list_id, 'list_id');
    if (args.include_purchased !== undefined && typeof args.include_purchased !== 'boolean') {
      throw new ToolError('INVALID_ARGUMENTS', 'include_purchased must be a boolean.');
    }
    const list = await ctx.repo.getList(listId);
    if (!list) throw listNotFound();
    const pending = await ctx.repo.listItems(listId, { purchased: false });
    const history = args.include_purchased ? await ctx.repo.listItems(listId, { purchased: true, limit: 50 }) : [];
    return {
      structured: { list, items: [...pending, ...history] },
      text: `${list.name}: ${pending.length} pending item(s)${history.length ? `, ${history.length} purchased` : ''}.`,
    };
  },
};

const addItem: ToolDefinition = {
  name: 'add_item',
  description: 'Add an item to a list. If a pending item with the same name and unit exists, the quantity is added to it.',
  inputSchema: schemas.add_item.input,
  outputSchema: schemas.add_item.output,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  async run(rawArgs, ctx) {
    const args = parseArgs(rawArgs, ['list_id', 'name', 'quantity', 'unit', 'category']);
    const listId = parseUuid(args.list_id, 'list_id');
    const name = parseName(args.name);
    const quantity = args.quantity === undefined ? 1 : parseQuantity(args.quantity);
    const unit = args.unit === undefined ? '' : parseUnit(args.unit);
    const category = args.category === undefined ? null : parseCategory(args.category);

    const list = await ctx.repo.getList(listId);
    if (!list) throw listNotFound();
    let categoryId: string | null = null;
    if (category !== null) {
      categoryId = await ctx.repo.resolveCategoryId(category);
      if (!categoryId) throw new ToolError('UNKNOWN_CATEGORY', `Unknown category: ${category}.`);
    }

    const item = await ctx.repo.addItem({ listId, name, quantity, unit, categoryId });
    const merged = item.quantity > quantity + 1e-9;
    await notifySafely(ctx, 'item_added', { householdId: list.household_id, listId, listName: list.name, itemName: item.name });
    return {
      structured: { item, merged },
      text: merged ? `Added to the existing ${item.name}; now ${item.quantity}.` : `Added ${item.quantity} ${item.name}.`,
    };
  },
};

const removeItem: ToolDefinition = {
  name: 'remove_item',
  description: 'Remove a pending item, by item_id or by list_id + name (+ unit). Fails with AMBIGUOUS_ITEM if the name matches several units.',
  inputSchema: schemas.remove_item.input,
  outputSchema: schemas.remove_item.output,
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
  async run(rawArgs, ctx) {
    const ref = parseItemRef(parseArgs(rawArgs, ['item_id', 'list_id', 'name', 'unit']));
    const target = ref.kind === 'id' ? await resolveById(ref.itemId, ctx) : await resolveRemovableByName(ref, ctx);
    // The delete is itself restricted to pending rows, so a purchased row can never be removed here.
    const removed = await ctx.repo.deleteItem(target);
    if (!removed) throw itemNotFound();
    return { structured: { removed }, text: `Removed ${removed.name}.` };
  },
};

const updateQuantity: ToolDefinition = {
  name: 'update_quantity',
  description: 'Set the quantity of a pending item, by item_id or by list_id + name (+ unit). Quantity must be above 0; use remove_item to delete.',
  inputSchema: schemas.update_quantity.input,
  outputSchema: schemas.update_quantity.output,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  async run(rawArgs, ctx) {
    const args: Args = parseArgs(rawArgs, ['item_id', 'list_id', 'name', 'unit', 'quantity']);
    const ref = parseItemRef({ ...args, quantity: undefined });
    const quantity = parseQuantity(args.quantity);
    const current = await resolvePending(ref, ctx);
    if (current.purchased) {
      throw new ToolError('ITEM_ALREADY_PURCHASED', 'That item is already purchased; purchased items are history.');
    }
    const item = await ctx.repo.setQuantity(current.id, quantity);
    if (!item) throw itemNotFound();
    return { structured: { item }, text: `${item.name} is now ${item.quantity}${item.unit ? ` ${item.unit}` : ''}.` };
  },
};

const checkout: ToolDefinition = {
  name: 'checkout',
  description: 'Mark a list\'s pending items as purchased ("we bought these"), all or only the given item_ids. Nothing is deleted; no payment happens.',
  inputSchema: schemas.checkout.input,
  outputSchema: schemas.checkout.output,
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
  async run(rawArgs, ctx) {
    const args = parseArgs(rawArgs, ['list_id', 'item_ids']);
    const listId = parseUuid(args.list_id, 'list_id');
    const requested = args.item_ids === undefined ? null : parseItemIds(args.item_ids);

    const list = await ctx.repo.getList(listId);
    if (!list) throw listNotFound();
    const pending = await ctx.repo.listItems(listId, { purchased: false });
    const pendingIds = new Set(pending.map((i) => i.id));

    const chosen = requested === null ? null : requested.filter((id) => pendingIds.has(id));
    const skippedIds = requested === null ? [] : requested.filter((id) => !pendingIds.has(id));
    const skipped = await Promise.all(
      skippedIds.map(async (id) => {
        const known = await ctx.repo.findItemById(id);
        const reason = known && known.list_id === listId && known.purchased ? 'already_purchased' : 'not_on_list';
        return { id, reason };
      }),
    );

    if ((chosen === null ? pending.length : chosen.length) === 0) {
      throw new ToolError('NOTHING_TO_CHECK_OUT', 'There are no pending items to check out.');
    }

    const purchased = await ctx.repo.checkout(listId, chosen);
    if (purchased.length > 0) {
      const itemName = purchased.length === 1 ? purchased[0].name : `${purchased.length} items`;
      await notifySafely(ctx, 'item_purchased', { householdId: list.household_id, listId, listName: list.name, itemName });
    }
    return {
      structured: { list_id: listId, purchased_count: purchased.length, purchased, skipped },
      text: `Checked out ${purchased.length} item(s) from ${list.name}${skipped.length ? `; skipped ${skipped.length}` : ''}.`,
    };
  },
};

export const TOOLS: readonly ToolDefinition[] = [listHouseholds, getList, addItem, removeItem, updateQuantity, checkout];
