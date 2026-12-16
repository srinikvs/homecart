import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { HouseholdProvider, useHousehold } from '@/contexts/HouseholdContext';
import { NetworkProvider } from '@/contexts/NetworkContext';
import { getAuthRedirect } from '@/lib/authGuard';
import { getDocumentTitle } from '@/lib/documentTitle';
import { colors } from '@/lib/theme';
import { getDynamicTitle, subscribeDynamicTitle } from '@/lib/titleStore';

function RootNavigator() {
  const { session, loading, recovery } = useAuth();
  const { status } = useHousehold();
  const segments = useSegments();
  const router = useRouter();
  const dynamicTitle = useSyncExternalStore(subscribeDynamicTitle, getDynamicTitle, () => null);
  const title = getDocumentTitle(segments, dynamicTitle);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = title;
  }, [title]);

  useEffect(() => {
    if (loading) return;

    const target = getAuthRedirect({ hasSession: Boolean(session), loading, segments, membership: status, recovery });
    if (target) router.replace(target);
  }, [session, loading, status, segments, router, recovery]);

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="join" />
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="update-password" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <NetworkProvider>
        <HouseholdProvider>
          <RootNavigator />
        </HouseholdProvider>
      </NetworkProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
});
