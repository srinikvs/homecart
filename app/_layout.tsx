import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { getAuthRedirect } from '@/lib/authGuard';
import { getDocumentTitle } from '@/lib/documentTitle';
import { getDynamicTitle, subscribeDynamicTitle } from '@/lib/titleStore';

function RootNavigator() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const dynamicTitle = useSyncExternalStore(subscribeDynamicTitle, getDynamicTitle, () => null);
  const title = getDocumentTitle(segments, dynamicTitle);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = title;
  }, [title]);

  useEffect(() => {
    if (loading) return;

    const target = getAuthRedirect({ hasSession: Boolean(session), loading, segments });
    if (target) router.replace(target);
  }, [session, loading, segments, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}