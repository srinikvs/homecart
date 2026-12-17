import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ScreenNavigation, selectTab, TABS, type TabsNavigation } from '@/lib/tabs';
import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type BarProps = { activeTab: string; headerShown: boolean; onSelect: (name: string) => void };

/** The main navigation. Scrolls sideways when the five labels do not fit. */
function TopNav({ activeTab, headerShown, onSelect }: BarProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);

  return (
    // A header already clears the status bar and notch; without one the bar has to.
    <View style={[styles.bar, { paddingTop: headerShown ? 0 : insets.top }, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView horizontal ref={scroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist">
        {TABS.map(({ name, title, icon }) => {
          const selected = name === activeTab;
          const color = selected ? colors.primary : colors.textMuted;
          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              aria-selected={selected}
              onPress={() => onSelect(name)}
              // Keeps the active tab in view on narrow screens.
              onLayout={selected ? (e) => scroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - spacing.xl), animated: false }) : undefined}
              style={styles.tab}
            >
              <Ionicons name={icon} color={color} size={24} />
              <Text numberOfLines={1} style={[styles.label, { color }]}>
                {title}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

type ScreenLayoutProps = { options: { headerShown?: boolean }; navigation: unknown; children: ReactNode };

/**
 * Puts the top navigation between a screen's header and its content. `tab` is the tab the screen
 * belongs to. Screens inside a tab's stack switch tabs through the parent navigator.
 */
export function TopNavLayout({ tab, options, navigation, children }: ScreenLayoutProps & { tab: string }) {
  const insets = useSafeAreaInsets();
  const screen = navigation as ScreenNavigation & TabsNavigation & { getParent: () => TabsNavigation | undefined };
  // Only stack screens have popToTop; a tab screen's own navigation already switches tabs.
  const tabs = screen.popToTop ? (screen.getParent() ?? screen) : screen;

  return (
    // No bottom bar any more, so the screen itself clears the home indicator.
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <TopNav activeTab={tab} headerShown={options.headerShown !== false} onSelect={(name) => selectTab(name, tab, tabs, screen)} />
      <View style={styles.screen}>{children}</View>
    </View>
  );
}

/** `screenLayout` for the stack inside a tab. */
export const topNavLayout = (tab: string) =>
  function StackScreenLayout(props: ScreenLayoutProps) {
    return <TopNavLayout tab={tab} {...props} />;
  };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { backgroundColor: colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  row: { flexGrow: 1 },
  tab: {
    flexGrow: 1,
    minWidth: TOUCH_TARGET,
    minHeight: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
  },
  label: { fontSize: typography.tabLabel.fontSize, fontWeight: typography.tabLabel.fontWeight },
});
