// KAN-59 fix 4: item row controls and icon fonts on the web export.
// node --test cannot render .tsx, so the components are checked by source inspection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}/${path}`, 'utf8');
const require = createRequire(import.meta.url);

const stepper = () => {
  const source = read('components/ui/Stepper.tsx');
  return source.slice(source.indexOf('export function Stepper'), source.indexOf('const styles'));
};
const row = () => read('components/ItemRow.tsx');

test('quantity buttons are visible "-" and "+" text on either side of the number', () => {
  const source = stepper();
  const minus = source.indexOf('symbol="-"');
  const value = source.indexOf('{value}');
  const plus = source.indexOf('symbol="+"');
  assert.ok(minus > 0 && minus < value && value < plus);
  assert.doesNotMatch(source, /Ionicons|IconButton|icon=/);
  assert.match(source, /label=\{`Decrease \$\{label\}`\}/);
  assert.match(source, /label=\{`Increase \$\{label\}`\}/);
  assert.match(row(), /label=\{`\$\{item\.name\} quantity`\}/);
});

test('quantity buttons keep the 48 dp target and the disabled state', () => {
  const source = read('components/ui/Stepper.tsx');
  assert.match(source, /<Text style=\{styles\.symbol\}>\{symbol\}<\/Text>/);
  assert.match(source, /width: TOUCH_TARGET,\s*height: TOUCH_TARGET/);
  assert.match(source, /accessibilityState=\{\{ disabled: Boolean\(disabled\) \}\}/);
  assert.match(source, /disabled=\{disabled\}/);
});

test('the item name is the edit link', () => {
  const source = row();
  assert.match(source, /accessibilityRole="link"\s*accessibilityLabel=\{`Edit \$\{item\.name\}`\}/);
  assert.match(source, /onPress=\{props\.onEdit\}/);
  assert.match(source, /nameLink: \{ color: colors\.primary, textDecorationLine: 'underline' \}/);
  assert.match(source, /nameLinkPurchased: \{ textDecorationLine: 'underline line-through', color: colors\.purchasedText \}/);
  // Without edit rights the name is plain text.
  assert.match(source, /\{canEdit \? \(\s*<Pressable/);
  assert.match(read('components/ShoppingList.tsx'), /onEdit=\{\(\) => setEditing\(item\)\}/);
});

test('there is no separate edit button', () => {
  assert.doesNotMatch(row(), /create-outline/);
  assert.equal(row().match(/props\.onEdit/g).length, 1);
});

test('delete is a trash icon and still asks for confirmation', () => {
  assert.match(row(), /icon="trash-outline"\s*label=\{`Delete \$\{item\.name\}`\}/);
  const list = read('components/ShoppingList.tsx');
  assert.match(list, /onDelete=\{\(\) => setDeleting\(item\)\}/);
  assert.match(list, /<ConfirmSheet[\s\S]*confirmLabel="Delete"[\s\S]*onConfirm=\{\(\) => deleting && remove\(deleting\)\}/);
});

test('the root layout loads the icon font before showing screens', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /useFonts\(Ionicons\.font\)/);
  // A font that fails to load must not leave the app on the splash screen.
  assert.match(layout, /const starting = loading \|\| \(!fontsLoaded && !fontError\);/);
  assert.match(layout, /if \(starting\) return;/);
  assert.match(layout, /if \(starting\) \{/);
});

test('exported assets are not placed in a node_modules folder', () => {
  const rename = require('../scripts/webAssetPaths.js');
  const font = '/assets?export_path=/assets/node_modules/@expo/vector-icons/Fonts';
  const asset = { name: 'Ionicons', httpServerLocation: font };
  assert.equal(rename(asset).httpServerLocation, '/assets?export_path=/assets/vendor_modules/@expo/vector-icons/Fonts');
  assert.equal(asset.httpServerLocation, font);
  const nested = { httpServerLocation: '/assets?export_path=/assets/node_modules/a/node_modules' };
  assert.equal(rename(nested).httpServerLocation, '/assets?export_path=/assets/vendor_modules/a/vendor_modules');
});

test('dev server asset URLs are left alone', () => {
  const rename = require('../scripts/webAssetPaths.js');
  const asset = { httpServerLocation: '/assets/?unstable_path=./node_modules/pkg' };
  assert.equal(rename(asset), asset);
});

test('Metro runs the asset path plugin after the default plugins', () => {
  const config = read('metro.config.js');
  assert.match(config, /getDefaultConfig\(__dirname\)/);
  assert.match(config, /\.\.\.config\.transformer\.assetPlugins/);
  assert.match(config, /require\.resolve\('\.\/scripts\/webAssetPaths\.js'\)/);
});
