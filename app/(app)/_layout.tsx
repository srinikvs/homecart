import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { colors, TOUCH_TARGET, typography } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: unknown; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

export default function AppLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontSize: typography.title.fontSize, fontWeight: typography.title.fontWeight, color: colors.text },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: typography.tabLabel.fontSize, fontWeight: typography.tabLabel.fontWeight },
        tabBarStyle: { minHeight: TOUCH_TARGET + 16, backgroundColor: colors.background },
      }}
    >
      {/* Exactly five visible tabs, in this order (AC26). */}
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="lists" options={{ title: 'Shopping', headerShown: false, tabBarIcon: icon('cart-outline') }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', headerShown: false, tabBarIcon: icon('alarm-outline') }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon('time-outline') }} />
      <Tabs.Screen name="family" options={{ title: 'Family & Settings', tabBarIcon: icon('people-outline') }} />
      {/* Old URLs redirect to the merged tab and stay out of the tab bar. */}
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="household" options={{ href: null }} />
    </Tabs>
  );
}
