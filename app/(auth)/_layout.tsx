import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#f4f6f8' },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '600' },
      }}
    />
  );
}