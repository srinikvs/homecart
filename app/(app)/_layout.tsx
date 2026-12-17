import { Tabs } from 'expo-router';

import { TopNavLayout } from '@/components/TopNav';
import { colors, typography } from '@/lib/theme';

// The navigation is the top bar each screen renders under its header, so there is no tab bar here.
const noTabBar = () => null;

export default function AppLayout() {
  return (
    <Tabs
      tabBar={noTabBar}
      // Shopping and Reminders have their own stack headers, so their stacks add the bar.
      screenLayout={({ route, options, navigation, children }) =>
        options.headerShown === false ? (
          children
        ) : (
          <TopNavLayout tab={route.name} options={options} navigation={navigation}>
            {children}
          </TopNavLayout>
        )
      }
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontSize: typography.title.fontSize, fontWeight: typography.title.fontWeight, color: colors.text },
        tabBarPosition: 'top',
      }}
    >
      {/* Exactly five visible tabs, in this order (AC26). */}
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="lists" options={{ title: 'Shopping', headerShown: false }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', headerShown: false }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="family" options={{ title: 'Family & Settings' }} />
      {/* Old URLs redirect to the merged tab and stay out of the navigation. */}
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="household" options={{ href: null }} />
    </Tabs>
  );
}
