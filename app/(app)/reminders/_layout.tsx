import { Stack } from 'expo-router';

import { topNavLayout } from '@/components/TopNav';
import { colors, typography } from '@/lib/theme';

// Opening a reminder from Home keeps the reminder list underneath.
export const unstable_settings = { initialRouteName: 'index' };

export default function RemindersLayout() {
  return (
    <Stack
      screenLayout={topNavLayout('reminders')}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontSize: typography.title.fontSize, fontWeight: typography.title.fontWeight, color: colors.text },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Reminders' }} />
      <Stack.Screen name="edit" options={{ title: 'Reminder' }} />
    </Stack>
  );
}
