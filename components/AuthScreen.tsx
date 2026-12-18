import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { SocialButtons } from '@/components/SocialButtons';
import { OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { userMessage } from '@/lib/errorText';
import { SOCIAL_SIGN_IN_ENABLED } from '@/lib/features';
import { OFFLINE_MESSAGE } from '@/lib/messages';
import { colors, SCREEN_PADDING, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import { validateCredentials, type CredentialErrors } from '@/lib/validation';

type Props = {
  title: string;
  submitLabel: string;
  /** Resolves with a message to show (e.g. "check your email"), or nothing. */
  onSubmit: (email: string, password: string) => Promise<string | void>;
  footer?: ReactNode;
};

type Busy = 'email' | 'google' | 'apple' | null;

/** Logo, email and password form, and the Google / Apple buttons when they are enabled. */
export function AuthScreen({ title, submitLabel, onSubmit, footer }: Props) {
  const { notice, signInWithGoogle, signInWithApple } = useAuth();
  const { offline, reportError, reportSuccess } = useNetwork();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const [busy, setBusy] = useState<Busy>(null);

  async function run(kind: Exclude<Busy, null>, action: () => Promise<string | void>) {
    setError(null);
    setInfo(null);
    setBusy(kind);
    try {
      const message = await action();
      reportSuccess();
      if (message) setInfo(message);
    } catch (e) {
      reportError(e);
      setError(userMessage(e, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  function submit() {
    // Empty or malformed input shows a message and sends no request.
    const validation = validateCredentials(email, password);
    setFieldErrors(validation.errors);
    if (!validation.valid || busy !== null) return;
    if (offline) return setError(OFFLINE_MESSAGE);
    void run('email', () => onSubmit(email.trim(), password));
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <OfflineBanner onRetry={() => setError(null)} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Image accessibilityLabel="RestockBuddy logo" source={require('@/assets/icon.png')} style={styles.logo} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.tagline}>Shared lists for your household</Text>
        </View>
        {notice ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            {notice}
          </Text>
        ) : null}

        <TextField
          label="Email"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          autoCapitalize="none"
          autoComplete="password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          onSubmitEditing={submit}
        />
        {error ? <ErrorText>{error}</ErrorText> : null}
        {info ? <Text style={styles.info}>{info}</Text> : null}
        <Button label={submitLabel} busy={busy === 'email'} disabled={busy !== null} onPress={submit} />
        {footer}

        {SOCIAL_SIGN_IN_ENABLED ? (
          <>
            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={styles.tagline}>or</Text>
              <View style={styles.line} />
            </View>
            <SocialButtons
              busy={busy === 'google'}
              disabled={busy !== null || offline}
              onGoogle={() => void run('google', signInWithGoogle)}
              onApple={() => void run('apple', signInWithApple)}
            />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function AuthLink({ href, children }: { href: Href; children: string }) {
  return (
    <Link href={href} style={styles.link}>
      {children}
    </Link>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    padding: SCREEN_PADDING,
    gap: spacing.md,
  },
  brand: { alignItems: 'center', gap: spacing.sm },
  logo: { width: 72, height: 72, borderRadius: spacing.lg },
  title: { ...typography.display, color: colors.text, textAlign: 'center' },
  tagline: { ...typography.caption, color: colors.textMuted },
  notice: { ...typography.body, color: colors.warning, textAlign: 'center' },
  info: { ...typography.caption, color: colors.primary },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  link: { ...typography.body, color: colors.primary, textAlign: 'center', minHeight: TOUCH_TARGET, paddingVertical: spacing.md },
});
