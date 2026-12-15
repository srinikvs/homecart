import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { HOME_ROUTE, SIGN_IN_ROUTE } from '@/lib/authGuard';

/**
 * Alias for /login: signed-in users go home, signed-out users go to sign-in.
 * Waits for the session to be restored so a reload never flashes the wrong target.
 */
export default function LoginAlias() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Redirect href={session ? HOME_ROUTE : SIGN_IN_ROUTE} />;
}
