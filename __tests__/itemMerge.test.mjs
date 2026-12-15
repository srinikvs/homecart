import assert from 'node:assert/strict';
import test from 'node:test';

import { addOrMerge, findPendingMatch, formatQuantity, normalizeName, parseQuantity } from '../lib/itemMerge.ts';

const item = (over) => ({ id: 'i1', name: 'Milk', unit: 'gal', quantity: 1, checked: false, ...over });

test('KAN-51: names match case-insensitively and ignore extra whitespace', () => {
  assert.equal(normalizeName('  Whole   MILK '), 'whole milk');
  assert.equal(findPendingMatch([item()], '  mILk ', 'gal')?.id, 'i1');
});

test('KAN-51: a different unit is a different product', () => {
  assert.equal(findPendingMatch([item()], 'Milk', 'L'), undefined);
  assert.equal(findPendingMatch([item({ unit: '' })], 'Milk', null)?.id, 'i1');
});

test('KAN-51: purchased items are never merge targets', () => {
  assert.equal(findPendingMatch([item({ checked: true })], 'Milk', 'gal'), undefined);
});

test('KAN-51: adding an existing pending item merges quantities instead of duplicating', () => {
  const list = [item({ quantity: 2 })];
  const result = addOrMerge(list, { name: 'milk', unit: 'gal', quantity: 3 }, () => assert.fail('must not create'));
  assert.equal(result.merged, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].quantity, 5);
  assert.equal(result.items[0].name, 'Milk');
});

test('KAN-51: merge does not mutate the input list or item', () => {
  const original = item({ quantity: 2 });
  const list = [original];
  addOrMerge(list, { name: 'Milk', unit: 'gal', quantity: 1 }, () => original);
  assert.equal(original.quantity, 2);
  assert.equal(list.length, 1);
  assert.equal(list[0], original);
});

test('KAN-51: an item with no pending match is appended', () => {
  const created = item({ id: 'i2', name: 'Eggs', unit: '', quantity: 12 });
  const result = addOrMerge([item()], { name: 'Eggs', unit: '', quantity: 12 }, () => created);
  assert.equal(result.merged, false);
  assert.deepEqual(result.items.map((i) => i.id), ['i1', 'i2']);
});

test('KAN-51: a purchased match is not merged into; a new pending row is created', () => {
  const created = item({ id: 'i2' });
  const result = addOrMerge([item({ checked: true })], { name: 'Milk', unit: 'gal', quantity: 1 }, () => created);
  assert.equal(result.merged, false);
  assert.equal(result.items.length, 2);
});

test('parseQuantity: blank is 1, invalid values are rejected', () => {
  assert.equal(parseQuantity(''), 1);
  assert.equal(parseQuantity(' 2.5 '), 2.5);
  for (const bad of ['0', '-1', 'abc', '1e9']) assert.equal(parseQuantity(bad), null);
});

test('formatQuantity shows quantity and unit', () => {
  assert.equal(formatQuantity(2, 'gal'), '2 gal');
  assert.equal(formatQuantity(1.5), '1.5');
});
