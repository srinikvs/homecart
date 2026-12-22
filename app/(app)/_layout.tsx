import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable } from 'react-native';

import { TopNavLayout } from '@/components/TopNav';
import { colors, TOUCH_TARGET, typography } from '@/lib/theme';

// Each screen renders its own bar above and below its content, so the navigator draws none.
const noTabBar = () => null;

function BackToAccount() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back to Account"
      style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' }}
      onPress={() => router.navigate('/(app)/family')}
    >
      <Ionicons name="chevron-back" size={24} color={colors.primary} />
    </Pressable>
  );
}

export default function AppLayout() {
  return (
    <Tabs
      tabBar={noTabBar}
      // Cart and Reminders have their own stack headers, so their stacks add the bar.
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
      {/* The visible tabs, in this order. */}
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="lists" options={{ title: 'Cart', headerShown: false }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', headerShown: false }} />
      <Tabs.Screen name="family" options={{ title: 'Account' }} />
      {/* Opened from Account. It is left out of TABS, so no bar lists it. Not `href: null`:
          Expo Router redirects away from a screen hidden that way. */}
      <Tabs.Screen name="history" options={{ title: 'History', headerLeft: () => <BackToAccount /> }} />
      {/* Old URLs redirect to Account and stay out of the navigation. */}
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="household" options={{ href: null }} />
    </Tabs>
  );
}
