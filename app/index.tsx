import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { colors } from '@/lib/theme';

export default function Index() {
  const { session, loading, recovery } = useAuth();
  const { status } = useHousehold();

  if (!loading && !session) return <Redirect href="/(auth)/sign-in" />;
  if (!loading && recovery) return <Redirect href="/update-password" />;

  if (loading || status === 'loading') {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // A failed lookup still opens the tabs, where the error and Retry are shown.
  return <Redirect href={status === 'none' ? '/onboarding' : '/(app)/home'} />;
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
});
