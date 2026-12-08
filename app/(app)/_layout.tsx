import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#fff' },
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen name="household" options={{ title: 'Household' }} />
      <Stack.Screen name="lists/index" options={{ title: 'Shopping lists' }} />
      <Stack.Screen name="lists/[id]" options={{ title: 'List' }} />
    </Stack>
  );
}