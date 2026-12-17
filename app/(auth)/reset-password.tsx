import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { AuthLink } from '@/components/AuthScreen';
import { ErrorText } from '@/components/ErrorText';
import { OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { userMessage } from '@/lib/errorText';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';

export default function ResetPasswordScreen() {
  const { resetPassword } = useAuth();
  const { offline, reportError } = useNetwork();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setMessage(null);
    if (!email.trim()) return setError('Enter your email address.');
    setSubmitting(true);
    try {
      await resetPassword(email);
      const where = Platform.OS === 'web' ? 'browser' : 'app, on this phone';
      setMessage(`Check your email for a reset link. Open it in this ${where}.`);
    } catch (e) {
      reportError(e);
      setError(userMessage(e, 'Failed to send reset email'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <OfflineBanner onRetry={() => setError(null)} />
      <View style={styles.content}>
        <Text style={styles.title}>Reset password</Text>
        <Text style={styles.subtitle}>We will email you a link to choose a new password.</Text>
        <TextField
          label="Email"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
        <Button label="Send reset link" busy={submitting} disabled={offline} onPress={() => void handleSubmit()} />
        <AuthLink href="/(auth)/sign-in">Back to sign in</AuthLink>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flex: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    padding: SCREEN_PADDING,
    gap: spacing.md,
  },
  title: { ...typography.display, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted },
  success: { ...typography.caption, color: colors.primary },
});
