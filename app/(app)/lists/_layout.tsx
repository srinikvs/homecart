import { Stack } from 'expo-router';

import { topNavLayout } from '@/components/TopNav';
import { colors, typography } from '@/lib/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function ListsLayout() {
  return (
    <Stack
      screenLayout={topNavLayout('lists')}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontSize: typography.title.fontSize, fontWeight: typography.title.fontWeight, color: colors.text },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Shopping' }} />
      {/* Title comes from the list itself (see [id].tsx); never a generic label. */}
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </Stack>
  );
}
