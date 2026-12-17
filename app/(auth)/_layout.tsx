import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/contexts/AuthContext';
import { HOME_ROUTE, UPDATE_PASSWORD_ROUTE } from '@/lib/authGuard';

export default function AuthLayout() {
  const { session, loading, recovery } = useAuth();

  // Signed-in users opening /sign-in directly go home, without waiting on the root guard effect.
  if (!loading && session) return <Redirect href={recovery ? UPDATE_PASSWORD_ROUTE : HOME_ROUTE} />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="sign-up" options={{ title: 'Create account' }} />
      <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
    </Stack>
  );
}
