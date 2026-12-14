import { Stack } from 'expo-router';

import { colors } from '@/lib/theme';

export default function RemindersLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.white },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontWeight: '600', color: colors.text },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Reminders' }} />
      <Stack.Screen name="edit" options={{ title: 'Reminder' }} />
    </Stack>
  );
}
