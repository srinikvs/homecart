import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/lib/theme';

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
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  link: { ...typography.body, color: colors.primary, fontWeight: '600', marginTop: spacing.sm },
});
