// JSON Schemas advertised by tools/list (inputSchema / outputSchema).
import { MAX_NAME_LENGTH, MAX_UNIT_LENGTH } from './validate.ts';

const uuid = { type: 'string', format: 'uuid' } as const;
const nullableString = { type: ['string', 'null'] } as const;

export const itemSchema = {
  type: 'object',
  properties: {
    id: uuid,
    list_id: uuid,
    name: { type: 'string' },
    quantity: { type: 'number', exclusiveMinimum: 0 },
    unit: { type: 'string' },
    category: nullableString,
    purchased: { type: 'boolean' },
    added_by_name: nullableString,
    purchased_by_name: nullableString,
    purchased_at: nullableString,
    updated_at: { type: 'string' },
  },
  required: [
    'id', 'list_id', 'name', 'quantity', 'unit', 'category', 'purchased',
    'added_by_name', 'purchased_by_name', 'purchased_at', 'updated_at',
  ],
} as const;

const itemRefProperties = {
  item_id: uuid,
  list_id: uuid,
  name: { type: 'string', minLength: 1, maxLength: MAX_NAME_LENGTH },
  unit: { type: 'string', maxLength: MAX_UNIT_LENGTH },
} as const;

const itemRefOneOf = [
  { required: ['item_id'], not: { anyOf: [{ required: ['list_id'] }, { required: ['name'] }, { required: ['unit'] }] } },
  { required: ['list_id', 'name'], not: { required: ['item_id'] } },
];

export const schemas = {
  list_households: {
    input: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      type: 'object',
      properties: {
        households: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: uuid,
              name: { type: 'string' },
              role: { enum: ['owner', 'member'] },
              lists: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { id: uuid, name: { type: 'string' }, pending_count: { type: 'integer', minimum: 0 } },
                  required: ['id', 'name', 'pending_count'],
                },
              },
            },
            required: ['id', 'name', 'role', 'lists'],
          },
        },
      },
      required: ['households'],
    },
  },
  get_list: {
    input: {
      type: 'object',
      properties: { list_id: uuid, include_purchased: { type: 'boolean', default: false } },
      required: ['list_id'],
      additionalProperties: false,
    },
    output: {
      type: 'object',
      properties: {
        list: {
          type: 'object',
          properties: { id: uuid, name: { type: 'string' }, household_id: uuid },
          required: ['id', 'name', 'household_id'],
        },
        items: { type: 'array', items: itemSchema },
      },
      required: ['list', 'items'],
    },
  },
  add_item: {
    input: {
      type: 'object',
      properties: {
        list_id: uuid,
        name: { type: 'string', minLength: 1, maxLength: MAX_NAME_LENGTH },
        quantity: { type: 'number', exclusiveMinimum: 0, multipleOf: 0.001, default: 1 },
        unit: { type: 'string', maxLength: MAX_UNIT_LENGTH, default: '' },
        category: { type: 'string', description: 'A category name, matched case-insensitively.' },
      },
      required: ['list_id', 'name'],
      additionalProperties: false,
    },
    output: {
      type: 'object',
      properties: { item: itemSchema, merged: { type: 'boolean' } },
      required: ['item', 'merged'],
    },
  },
  remove_item: {
    input: { type: 'object', properties: itemRefProperties, oneOf: itemRefOneOf, additionalProperties: false },
    output: {
      type: 'object',
      properties: {
        removed: {
          type: 'object',
          properties: { id: uuid, name: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' } },
          required: ['id', 'name', 'quantity', 'unit'],
        },
      },
      required: ['removed'],
    },
  },
  update_quantity: {
    input: {
      type: 'object',
      properties: { ...itemRefProperties, quantity: { type: 'number', exclusiveMinimum: 0, multipleOf: 0.001 } },
      required: ['quantity'],
      oneOf: itemRefOneOf,
      additionalProperties: false,
    },
    output: { type: 'object', properties: { item: itemSchema }, required: ['item'] },
  },
  checkout: {
    input: {
      type: 'object',
      properties: { list_id: uuid, item_ids: { type: 'array', items: uuid, minItems: 1, maxItems: 200 } },
      required: ['list_id'],
      additionalProperties: false,
    },
    output: {
      type: 'object',
      properties: {
        list_id: uuid,
        purchased_count: { type: 'integer', minimum: 0 },
        purchased: { type: 'array', items: itemSchema },
        skipped: {
          type: 'array',
          items: {
            type: 'object',
            properties: { id: uuid, reason: { enum: ['already_purchased', 'not_on_list'] } },
            required: ['id', 'reason'],
          },
        },
      },
      required: ['list_id', 'purchased_count', 'purchased', 'skipped'],
    },
  },
} as const;
