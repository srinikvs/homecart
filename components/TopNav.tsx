import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { highlightedTab, type ScreenNavigationWithParent, selectTab, tabNavigators, TABS } from '@/lib/tabs';
import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type BarProps = { position: 'top' | 'bottom'; activeTab: string; headerShown: boolean; onSelect: (name: string) => void };

/** The main navigation. Scrolls sideways when the labels do not fit. */
function TabBar({ position, activeTab, headerShown, onSelect }: BarProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);

  return (
    // A header already clears the status bar and notch; without one the top bar has to. The
    // bottom bar clears the home indicator.
    <View
      style={[
        styles.bar,
        position === 'top' ? [styles.topBar, { paddingTop: headerShown ? 0 : insets.top }] : [styles.bottomBar, { paddingBottom: insets.bottom }],
        { paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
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
 * Puts the navigation above and below a screen's content, under its header. `tab` is the route
 * the screen belongs to. `inStack` is true for screens inside a tab's stack, which switch tabs
 * through the parent navigator; tab screens switch with their own navigation.
 */
export function TopNavLayout({ tab, inStack = false, options, navigation, children }: ScreenLayoutProps & { tab: string; inStack?: boolean }) {
  const { tabs, screen } = tabNavigators(navigation as ScreenNavigationWithParent, inStack);
  const bar = (position: 'top' | 'bottom') => (
    <TabBar
      position={position}
      activeTab={highlightedTab(tab)}
      headerShown={options.headerShown !== false}
      onSelect={(name) => selectTab(name, tab, tabs, screen)}
    />
  );

  return (
    <View style={styles.screen}>
      {bar('top')}
      <View style={styles.screen}>{children}</View>
      {bar('bottom')}
    </View>
  );
}

/** `screenLayout` for the stack inside a tab. */
export const topNavLayout = (tab: string) =>
  function StackScreenLayout(props: ScreenLayoutProps) {
    return <TopNavLayout tab={tab} inStack {...props} />;
  };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { backgroundColor: colors.background },
  topBar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  bottomBar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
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
