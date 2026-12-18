import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { LOADING_LABEL, getDocumentTitle } from '../lib/documentTitle.ts';

const source = readFileSync(new URL('../app/(app)/lists/[id].tsx', import.meta.url), 'utf8');

test('KAN-56: the list detail page renders no in-page heading for the list name', () => {
  assert.doesNotMatch(source, /accessibilityRole="header"/);
  assert.doesNotMatch(source, /styles\.heading/);
  // The only place the list name is rendered as a title is the screen header option.
  assert.equal((source.match(/title: listName/g) ?? []).length, 1);
  assert.equal((source.match(/\{listName\}/g) ?? []).length, 0);
});

test('KAN-47 kept: neutral placeholder while loading, never a generic RestockBuddy title', () => {
  assert.match(source, /headerTitle: listName \? undefined : \(\) => <TitleSkeleton \/>/);
  assert.match(source, /title: listName \?\? ''/);
  assert.equal(getDocumentTitle(['(app)', 'lists', '[id]']), `${LOADING_LABEL} — RestockBuddy`);
  assert.equal(getDocumentTitle(['(app)', 'lists', '[id]'], 'Groceries'), 'Groceries — RestockBuddy');
});
