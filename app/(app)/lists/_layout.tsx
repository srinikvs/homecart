import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export default function ListsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.white },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontWeight: '600', color: colors.text },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Shopping lists' }} />
      {/* Title comes from the list itself (see [id].tsx); never a generic label. */}
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </Stack>
  );
}
