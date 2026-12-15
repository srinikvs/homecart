import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

// Unknown URLs show this screen for everyone, signed in or not (KAN-48).
export default function NotFoundScreen() {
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
