import { Link, Redirect, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { SIGN_IN_ROUTE } from '@/lib/authGuard';
import { useAuth } from '@/contexts/AuthContext';

export default function NotFoundScreen() {
  const { session, loading } = useAuth();

  // Signed-out deep links (e.g. /home, /settings) land here when no such route
  // exists; send them to sign-in instead of showing a dead end.
  if (!loading && !session) {
    return <Redirect href={SIGN_IN_ROUTE} />;
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Page not found', headerShown: true }} />
      <View style={styles.container}>
        <Text style={styles.title}>Page not found</Text>
        <Text style={styles.body}>The page you are looking for does not exist.</Text>
        <Link href="/" style={styles.link}>
          Go to home
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: '#f4f6f8',
  },
  title: { fontSize: 24, fontWeight: '700', color: '#111' },
  body: { fontSize: 16, color: '#555', textAlign: 'center' },
  link: { fontSize: 16, color: '#0b6e4f', fontWeight: '600', marginTop: 8 },
});
