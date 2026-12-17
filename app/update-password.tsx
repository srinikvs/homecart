import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { HOME_ROUTE } from '@/lib/authGuard';
import { userMessage } from '@/lib/errorText';
import { validateNewPassword, type NewPasswordErrors } from '@/lib/newPassword';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';

/** Shown after a password reset link. The guard keeps a recovery session here. */
export default function UpdatePasswordScreen() {
  const router = useRouter();
  const { updatePassword, signOut } = useAuth();
  const { offline, reportError } = useNetwork();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<NewPasswordErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    const errors = validateNewPassword(password, confirm);
    setFieldErrors(errors);
    if (errors.password || errors.confirm) return;
    setSubmitting(true);
    try {
      await updatePassword(password);
      router.replace(HOME_ROUTE);
    } catch (e) {
      reportError(e);
      setError(userMessage(e, 'Could not set the new password'));
      setSubmitting(false);
    }
  }

  async function cancel() {
    setError(null);
    try {
      await signOut();
    } catch (e) {
      reportError(e);
      setError(userMessage(e, 'Could not sign out'));
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <OfflineBanner onRetry={() => setError(null)} />
      <View style={styles.content}>
        <Text style={styles.title}>Set a new password</Text>
        <TextField
          label="New password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
        />
        <TextField
          label="Confirm new password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={confirm}
          onChangeText={setConfirm}
          error={fieldErrors.confirm}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label="Save password" busy={submitting} disabled={offline} onPress={() => void handleSubmit()} />
        <Button label="Cancel and sign out" variant="secondary" onPress={() => void cancel()} />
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
});
