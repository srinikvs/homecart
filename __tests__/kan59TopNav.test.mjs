// KAN-59 fix 3: the main navigation is at the top, under the page header, on every platform.
// node --test cannot render .tsx, so the logic is in lib/tabs.ts and the rest is source inspection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { selectTab, TABS } from '../lib/tabs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}/${path}`, 'utf8');

function fakeNavigation({ index = 0, stack = true } = {}) {
  const calls = [];
  const tabs = { navigate: (name) => calls.push(['navigate', name]) };
  const screen = { getState: () => ({ index }) };
  if (stack) screen.popToTop = () => calls.push(['popToTop']);
  return { calls, tabs, screen };
}

test('the top bar has the five tabs in order, with their icons', () => {
  assert.deepEqual(
    TABS.map((t) => [t.name, t.title, t.icon]),
    [
      ['home', 'Home', 'home-outline'],
      ['lists', 'Shopping', 'cart-outline'],
      ['reminders', 'Reminders', 'alarm-outline'],
      ['history', 'History', 'time-outline'],
      ['family', 'Family & Settings', 'people-outline'],
    ],
  );
  const layout = read('app/(app)/_layout.tsx');
  for (const { name, title } of TABS) assert.ok(layout.includes(`name="${name}" options={{ title: '${title}'`), name);
});

test('pressing another tab switches to it', () => {
  const { calls, tabs, screen } = fakeNavigation({ index: 1 });
  selectTab('history', 'lists', tabs, screen);
  assert.deepEqual(calls, [['navigate', 'history']]);
});

test('pressing the active tab on a detail screen returns to its first screen', () => {
  const { calls, tabs, screen } = fakeNavigation({ index: 1 });
  selectTab('lists', 'lists', tabs, screen);
  assert.deepEqual(calls, [['popToTop']]);
});

test('pressing the active tab on its first screen does nothing', () => {
  for (const options of [{ index: 0 }, { index: 3, stack: false }]) {
    const { calls, tabs, screen } = fakeNavigation(options);
    selectTab('home', 'home', tabs, screen);
    assert.deepEqual(calls, []);
  }
});

test('no bottom tab bar remains', () => {
  const layout = read('app/(app)/_layout.tsx');
  assert.match(layout, /tabBar=\{noTabBar\}/);
  assert.match(layout, /const noTabBar = \(\) => null;/);
  assert.match(layout, /tabBarPosition: 'top'/);
  assert.doesNotMatch(layout, /tabBarStyle|tabBarPosition: 'bottom'/);
});

test('every screen with a header renders the top bar under it', () => {
  const layout = read('app/(app)/_layout.tsx');
  assert.match(layout, /screenLayout=\{/);
  // Shopping and Reminders headers belong to their stacks, so the bar is added there instead.
  assert.match(layout, /options\.headerShown === false \?/);
  for (const name of ['lists', 'reminders']) {
    const stack = read(`app/(app)/${name}/_layout.tsx`);
    assert.match(stack, new RegExp(`screenLayout=\\{topNavLayout\\('${name}'\\)\\}`), name);
  }
});

test('the top bar respects the safe area and is an accessible, scrollable tab list', () => {
  const nav = read('components/TopNav.tsx');
  assert.match(nav, /useSafeAreaInsets\(\)/);
  assert.match(nav, /paddingTop: headerShown \? 0 : insets\.top/);
  assert.match(nav, /headerShown=\{options\.headerShown !== false\}/);
  assert.match(nav, /paddingLeft: insets\.left, paddingRight: insets\.right/);
  assert.match(nav, /paddingBottom: insets\.bottom/);
  assert.match(nav, /<ScrollView[^>]*\shorizontal/s);
  assert.match(nav, /accessibilityRole="tablist"/);
  assert.match(nav, /accessibilityRole="tab"/);
  assert.match(nav, /aria-selected=\{selected\}/);
  assert.match(nav, /numberOfLines=\{1\}/);
  assert.match(nav, /minHeight: TOUCH_TARGET/);
  assert.match(nav, /minWidth: TOUCH_TARGET/);
  assert.match(nav, /selected \? colors\.primary : colors\.textMuted/);
  // The bar comes before the page content, so content scrolls below it, never under it.
  assert.ok(nav.indexOf('<TopNav ') < nav.indexOf('{children}'));
  assert.doesNotMatch(nav, /position: 'absolute'/);
});
