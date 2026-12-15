// Input validation, done in the server before any database call (the database checks
// still apply). Unknown keys are rejected so a client can never smuggle in fields such as
// added_by or purchased_by.
import { ToolError } from './errors.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_NAME_LENGTH = 200;
export const MAX_UNIT_LENGTH = 20;
export const MAX_QUANTITY = 100000;
const QUANTITY_DECIMALS = 1000;
const MAX_CHECKOUT_IDS = 200;

export type Args = Record<string, unknown>;

export function parseArgs(raw: unknown, allowed: readonly string[]): Args {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ToolError('INVALID_ARGUMENTS', 'Arguments must be an object.');
  }
  const unknown = Object.keys(raw).filter((k) => !allowed.includes(k));
  if (unknown.length > 0) {
    throw new ToolError('INVALID_ARGUMENTS', `Unknown argument: ${unknown.slice(0, 3).join(', ')}.`);
  }
  return raw as Args;
}

export function parseUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new ToolError('INVALID_ARGUMENTS', `${field} must be a UUID.`);
  }
  return value.toLowerCase();
}

export function parseName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    throw new ToolError('INVALID_NAME', `name must be 1 to ${MAX_NAME_LENGTH} characters.`);
  }
  return name;
}

export function parseQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_QUANTITY) {
    throw new ToolError('INVALID_QUANTITY', `quantity must be a number greater than 0 and at most ${MAX_QUANTITY}.`);
  }
  if (Math.abs(value * QUANTITY_DECIMALS - Math.round(value * QUANTITY_DECIMALS)) > 1e-6) {
    throw new ToolError('INVALID_QUANTITY', 'quantity can have at most 3 decimals.');
  }
  return value;
}

export function parseUnit(value: unknown): string {
  if (typeof value !== 'string') throw new ToolError('INVALID_ARGUMENTS', 'unit must be a string.');
  const unit = value.trim();
  if (unit.length > MAX_UNIT_LENGTH) {
    throw new ToolError('INVALID_ARGUMENTS', `unit must be at most ${MAX_UNIT_LENGTH} characters.`);
  }
  return unit;
}

export function parseCategory(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ToolError('UNKNOWN_CATEGORY', 'category must be a category name.');
  }
  return value.trim();
}

export function parseItemIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_CHECKOUT_IDS) {
    throw new ToolError('INVALID_ARGUMENTS', `item_ids must be 1 to ${MAX_CHECKOUT_IDS} UUIDs.`);
  }
  return [...new Set(value.map((v) => parseUuid(v, 'item_ids')))];
}

export type ItemRef =
  | { kind: 'id'; itemId: string }
  | { kind: 'name'; listId: string; name: string; unit: string | undefined };

/** Exactly one of `item_id`, or `list_id` + `name` (+ optional `unit`). */
export function parseItemRef(args: Args): ItemRef {
  const hasId = args.item_id !== undefined;
  const hasName = args.list_id !== undefined || args.name !== undefined || args.unit !== undefined;
  if (hasId === hasName) {
    throw new ToolError('INVALID_ARGUMENTS', 'Give either item_id, or list_id and name (and optionally unit).');
  }
  if (hasId) return { kind: 'id', itemId: parseUuid(args.item_id, 'item_id') };
  if (args.list_id === undefined || args.name === undefined) {
    throw new ToolError('INVALID_ARGUMENTS', 'list_id and name are both required when item_id is not given.');
  }
  return {
    kind: 'name',
    listId: parseUuid(args.list_id, 'list_id'),
    name: parseName(args.name),
    unit: args.unit === undefined ? undefined : parseUnit(args.unit),
  };
}
