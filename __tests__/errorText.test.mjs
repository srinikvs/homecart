import assert from 'node:assert/strict';
import test from 'node:test';

import { ERROR_BACKGROUND, ERROR_TEXT_STYLE, contrastRatio } from '../lib/errorText.ts';

test('KAN-48: error text is at least 14px', () => {
  assert.ok(ERROR_TEXT_STYLE.fontSize >= 14);
});

test('error text has WCAG AA contrast on white and on the page background', () => {
  assert.ok(contrastRatio(ERROR_TEXT_STYLE.color, '#ffffff') >= 4.5);
  assert.ok(contrastRatio(ERROR_TEXT_STYLE.color, ERROR_BACKGROUND) >= 4.5);
});

test('contrastRatio is 21 for black on white and 1 for identical colors', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
});
