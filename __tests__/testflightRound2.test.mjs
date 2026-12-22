import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { cartItems, EMPTY_FILTER } from '../lib/categories.ts';

const require = createRequire(import.meta.url);
const { isWebExport } = require('../scripts/isWebExport.js');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('asset folders are renamed for the website export only, never for a phone build', () => {
  const expo = (...args) => ['node', 'expo', ...args];
  assert.equal(isWebExport(expo('export', '--platform', 'web')), true);
  assert.equal(isWebExport(expo('export', '-p', 'web')), true);
  assert.equal(isWebExport(expo('export', '--platform=web')), true);
  assert.equal(isWebExport(expo('export:embed', '--platform', 'ios')), false);
  assert.equal(isWebExport(expo('export', '--platform', 'android')), false);
  assert.equal(isWebExport(expo('export', '--platform', 'all')), false);
  assert.equal(isWebExport(expo('export')), false);
  assert.equal(isWebExport(expo('start')), false);
});

const item = (id, checked) => ({ id, name: id, checked, category_id: null });
const items = [item('rice', false), item('eggs', true), item('milk', true)];
const toBuy = { ...EMPTY_FILTER, status: 'pending' };
const ids = (rows) => rows.map((r) => r.id);

test('the Cart leaves out bought items, except ones struck off just now', () => {
  assert.deepEqual(ids(cartItems(items, toBuy, new Set())), ['rice']);
  assert.deepEqual(ids(cartItems(items, toBuy, new Set(['milk']))), ['rice', 'milk']);
  assert.deepEqual(ids(cartItems(items, { ...toBuy, status: 'purchased' }, new Set())), ['eggs', 'milk']);
  assert.deepEqual(ids(cartItems(items, { ...toBuy, text: 'ri' }, new Set(['milk']))), ['rice']);
});

test('saving a bought item adds it to the cart once, and Home counts what is expiring', () => {
  const sheet = read('components/EditItemSheet.tsx');
  assert.match(sheet, /addsBack && !readded/);
  assert.match(sheet, /addItem\(\{ listId: item\.list_id, \.\.\.details \}\)/);
  assert.match(read('app/(app)/home.tsx'), /<StatCard label="Expiring" value=\{data\.expiring\.length\}/);
});
