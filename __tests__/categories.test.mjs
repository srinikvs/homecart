import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_CATEGORY_NAMES,
  EMPTY_FILTER,
  filterItems,
  groupByCategory,
} from '../lib/categories.ts';

const categories = DEFAULT_CATEGORY_NAMES.map((name, i) => ({ id: `c${i + 1}`, name, sort_order: i + 1 }));
const veg = 'c1';
const dairy = 'c3';
const other = 'c10';
const item = (id, name, category_id, checked = false) => ({ id, name, category_id, checked });
const items = [
  item('1', 'Carrots', veg),
  item('2', 'Milk', dairy),
  item('3', 'Cheddar', dairy, true),
  item('4', 'Batteries', null),
  item('5', 'Spinach', veg, true),
];

test('AC7: the preloaded categories are exactly the ten defaults', () => {
  assert.deepEqual(DEFAULT_CATEGORY_NAMES, [
    'Vegetables',
    'Fruits',
    'Dairy & Eggs',
    'Bakery',
    'Pantry',
    'Paper Products',
    'Personal Care',
    'Cleaning',
    'Indian Groceries',
    'Other',
  ]);
});

test('AC11: text filter is case-insensitive substring match', () => {
  assert.deepEqual(filterItems(items, { ...EMPTY_FILTER, text: ' CHED' }).map((i) => i.name), ['Cheddar']);
  assert.deepEqual(filterItems(items, { ...EMPTY_FILTER, text: 'S' }).map((i) => i.name).sort(), [
    'Batteries',
    'Carrots',
    'Spinach',
  ]);
});

test('AC11: status filter separates pending from purchased', () => {
  assert.deepEqual(filterItems(items, { ...EMPTY_FILTER, status: 'pending' }).map((i) => i.id), ['1', '2', '4']);
  assert.deepEqual(filterItems(items, { ...EMPTY_FILTER, status: 'purchased' }).map((i) => i.id), ['3', '5']);
});

test('AC11: category filter and combined filters', () => {
  assert.deepEqual(filterItems(items, { ...EMPTY_FILTER, categoryId: dairy }).map((i) => i.id), ['2', '3']);
  assert.deepEqual(
    filterItems(items, { text: 'i', status: 'pending', categoryId: dairy }).map((i) => i.id),
    ['2'],
  );
  assert.equal(filterItems(items, EMPTY_FILTER).length, items.length);
});

test('AC11: items are grouped by category in sort order, uncategorized under Other', () => {
  const sections = groupByCategory(items, categories);
  assert.deepEqual(sections.map((s) => s.title), ['Vegetables', 'Dairy & Eggs', 'Other']);
  assert.equal(sections[2].categoryId, other);
  assert.deepEqual(sections[2].data.map((i) => i.name), ['Batteries']);
});

test('AC11: pending items come before purchased ones inside a group', () => {
  const veggies = groupByCategory(items, categories)[0].data.map((i) => i.name);
  assert.deepEqual(veggies, ['Carrots', 'Spinach']);
  const dairyGroup = groupByCategory(items, categories)[1].data.map((i) => i.name);
  assert.deepEqual(dairyGroup, ['Milk', 'Cheddar']);
});

test('AC11: unknown category ids fall back to Other and empty input gives no sections', () => {
  const sections = groupByCategory([item('9', 'Mystery', 'nope')], categories);
  assert.deepEqual(sections.map((s) => s.title), ['Other']);
  assert.deepEqual(groupByCategory([], categories), []);
});
