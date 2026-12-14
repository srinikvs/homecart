import { Tabs } from 'expo-router';

import { HouseholdProvider } from '@/contexts/HouseholdContext';
import { colors, TOUCH_TARGET } from '@/lib/theme';

export default function AppLayout() {
  return (
    <HouseholdProvider>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: colors.white },
          headerTitleStyle: { fontWeight: '600', color: colors.text },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
          tabBarStyle: { minHeight: TOUCH_TARGET + 12, backgroundColor: colors.white },
          tabBarIconStyle: { display: 'none' },
        }}
      >
        <Tabs.Screen name="lists" options={{ title: 'Lists', headerShown: false }} />
        <Tabs.Screen name="reminders" options={{ title: 'Reminders', headerShown: false }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
        <Tabs.Screen name="household" options={{ title: 'Household', href: null }} />
      </Tabs>
    </HouseholdProvider>
  );
}
