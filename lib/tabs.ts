// The main tabs, in order, and what pressing one does. Used by the top and bottom bars.
export const TABS = [
  { name: 'home', title: 'Home', icon: 'home-outline' },
  { name: 'lists', title: 'Cart', icon: 'cart-outline' },
  { name: 'reminders', title: 'Reminders', icon: 'alarm-outline' },
  { name: 'family', title: 'Account', icon: 'people-outline' },
] as const;

/** History opens from Account, so Account stays highlighted while it shows. */
export const highlightedTab = (name: string) => (name === 'history' ? 'family' : name);

export type TabsNavigation = { navigate: (name: string) => void };

/** The current screen's navigation. popToTop exists only inside a stack. */
export type ScreenNavigation = { getState: () => { index: number }; popToTop?: () => void };

/**
 * Another tab: switch to it (its stack stays as it was left). The active tab: go back to the
 * first screen of its stack, if there is anything above it.
 */
export type ScreenNavigationWithParent = ScreenNavigation & TabsNavigation & { getParent: () => TabsNavigation | undefined };

/**
 * Which navigators the top bar acts on. `inStack` is true for a screen inside a tab's own stack
 * (Shopping, Reminders): it switches tabs through its parent, the tab navigator, and pops its own
 * stack. A tab screen's own navigation is the tab navigator. It must not be told apart by
 * `popToTop`: React Navigation gives every screen its parents' actions too, so a tab screen also
 * has the root stack's popToTop, and treating it as a stack screen sends tab presses to the root
 * stack, which has no such routes (UI-01).
 */
export function tabNavigators(navigation: ScreenNavigationWithParent, inStack: boolean): { tabs: TabsNavigation; screen: ScreenNavigation } {
  if (inStack) return { tabs: navigation.getParent() ?? navigation, screen: navigation };
  // A tab screen has no stack of its own to pop, so pressing its own tab does nothing.
  return { tabs: navigation, screen: { getState: () => ({ index: 0 }) } };
}

export function selectTab(name: string, activeName: string, tabs: TabsNavigation, screen: ScreenNavigation): void {
  if (name !== activeName) {
    tabs.navigate(name);
    return;
  }
  if (screen.getState().index > 0) screen.popToTop?.();
}
