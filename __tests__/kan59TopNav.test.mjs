// KAN-59 fix 3: the main navigation is at the top, under the page header, on every platform.
// node --test cannot render .tsx, so the logic is in lib/tabs.ts and the rest is source inspection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { highlightedTab, selectTab, tabNavigators, TABS } from '../lib/tabs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}/${path}`, 'utf8');

function fakeNavigation({ index = 0, stack = true } = {}) {
  const calls = [];
  const tabs = { navigate: (name) => calls.push(['navigate', name]) };
  const screen = { getState: () => ({ index }) };
  if (stack) screen.popToTop = () => calls.push(['popToTop']);
  return { calls, tabs, screen };
}

test('the bars have the four tabs in order, with their icons', () => {
  assert.deepEqual(
    TABS.map((t) => [t.name, t.title, t.icon]),
    [
      ['home', 'Home', 'home-outline'],
      ['lists', 'Cart', 'cart-outline'],
      ['reminders', 'Reminders', 'alarm-outline'],
      ['family', 'Account', 'people-outline'],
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

// UI-01: Home, History and Family & Settings are tab screens. Their navigation also carries the
// root stack's popToTop, so popToTop must not decide which navigator switches tabs.
function tabScreenNavigation({ index = 3 } = {}) {
  const calls = [];
  const rootStack = { navigate: (name) => calls.push(['root.navigate', name]) };
  const navigation = {
    navigate: (name) => calls.push(['tabs.navigate', name]),
    getState: () => ({ index }),
    popToTop: () => calls.push(['root.popToTop']),
    getParent: () => rootStack,
  };
  return { calls, navigation };
}

test('UI-01 a tab screen switches tabs with its own navigation, not the root stack', () => {
  for (const active of ['home', 'history', 'family']) {
    for (const { name } of TABS.filter((t) => t.name !== active)) {
      const { calls, navigation } = tabScreenNavigation();
      const { tabs, screen } = tabNavigators(navigation, false);
      selectTab(name, active, tabs, screen);
      assert.deepEqual(calls, [['tabs.navigate', name]], `${active} -> ${name}`);
    }
  }
});

test('UI-01 pressing the active tab on a tab screen never pops the root stack', () => {
  const { calls, navigation } = tabScreenNavigation({ index: 3 });
  const { tabs, screen } = tabNavigators(navigation, false);
  selectTab('history', 'history', tabs, screen);
  assert.deepEqual(calls, []);
});

test('UI-01 a screen in a tab stack switches tabs through its parent and pops its own stack', () => {
  const calls = [];
  const tabsNav = { navigate: (name) => calls.push(['tabs.navigate', name]) };
  const navigation = {
    navigate: (name) => calls.push(['stack.navigate', name]),
    getState: () => ({ index: 1 }),
    popToTop: () => calls.push(['stack.popToTop']),
    getParent: () => tabsNav,
  };
  const { tabs, screen } = tabNavigators(navigation, true);
  selectTab('home', 'lists', tabs, screen);
  selectTab('lists', 'lists', tabs, screen);
  assert.deepEqual(calls, [['tabs.navigate', 'home'], ['stack.popToTop']]);
});

test('UI-01 only the tab stacks mark their screens as stack screens', () => {
  const nav = read('components/TopNav.tsx');
  assert.match(nav, /<TopNavLayout tab=\{tab\} inStack \{\.\.\.props\} \/>/);
  assert.match(nav, /tabNavigators\(navigation as ScreenNavigationWithParent, inStack\)/);
  assert.doesNotMatch(nav, /screen\.popToTop \?/);
  assert.doesNotMatch(read('app/(app)/_layout.tsx'), /inStack/);
});

test('History keeps Account highlighted, and Account leads back from it', () => {
  assert.equal(highlightedTab('history'), 'family');
  assert.equal(highlightedTab('lists'), 'lists');
});

test('the navigator draws no tab bar; each screen draws one above and one below', () => {
  assert.match(read('components/TopNav.tsx'), /\{bar\('top'\)\}[\s\S]*\{children\}[\s\S]*\{bar\('bottom'\)\}/);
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
