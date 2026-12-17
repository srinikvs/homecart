// The five main tabs, in order, and what pressing one does. Used by the top navigation bar.
export const TABS = [
  { name: 'home', title: 'Home', icon: 'home-outline' },
  { name: 'lists', title: 'Shopping', icon: 'cart-outline' },
  { name: 'reminders', title: 'Reminders', icon: 'alarm-outline' },
  { name: 'history', title: 'History', icon: 'time-outline' },
  { name: 'family', title: 'Family & Settings', icon: 'people-outline' },
] as const;

export type TabsNavigation = { navigate: (name: string) => void };

/** The current screen's navigation. popToTop exists only inside a stack. */
export type ScreenNavigation = { getState: () => { index: number }; popToTop?: () => void };

/**
 * Another tab: switch to it (its stack stays as it was left). The active tab: go back to the
 * first screen of its stack, if there is anything above it.
 */
export function selectTab(name: string, activeName: string, tabs: TabsNavigation, screen: ScreenNavigation): void {
  if (name !== activeName) {
    tabs.navigate(name);
    return;
  }
  if (screen.getState().index > 0) screen.popToTop?.();
}
