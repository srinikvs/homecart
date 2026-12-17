import { useLinkingURL } from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthLink } from '@/components/AuthScreen';
import { ErrorText } from '@/components/ErrorText';
import { completeAuthCallback, readAuthCallback } from '@/lib/authCallback';
import { HOME_ROUTE, UPDATE_PASSWORD_ROUTE } from '@/lib/authGuard';
import { exchangeCodeOnce, isAuthPopup } from '@/lib/socialAuth';
import { supabase } from '@/lib/supabase';
import { colors, SCREEN_PADDING, spacing } from '@/lib/theme';

const hasSession = async () => Boolean((await supabase.auth.getSession()).data.session);

/**
 * Target of confirmation emails, password reset emails and OAuth redirects. Exchanges the
 * PKCE code, then routes on (the root guard picks Home or onboarding).
 */
export default function AuthCallback() {
  const router = useRouter();
  const url = useLinkingURL();
  const { code, error, error_code, error_description } = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_code?: string;
    error_description?: string;
  }>();
  const [failure, setFailure] = useState<string | null>(null);
  const request = useMemo(
    () => readAuthCallback(url, { code, error, error_code, error_description }),
    [url, code, error, error_code, error_description],
  );

  useEffect(() => {
    if (isAuthPopup) return;
    let current = true;
    void completeAuthCallback(request, { exchange: exchangeCodeOnce, hasSession }).then((outcome) => {
      if (!current) return;
      if (outcome.kind === 'error') return setFailure(outcome.message);
      router.replace(outcome.kind === 'recovery' ? UPDATE_PASSWORD_ROUTE : HOME_ROUTE);
    });
    return () => {
      current = false;
    };
  }, [request, router]);

  return (
    <View style={styles.screen}>
      {failure ? (
        <>
          <ErrorText>{failure}</ErrorText>
          <AuthLink href="/(auth)/sign-in">Back to sign in</AuthLink>
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Signing in" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    padding: SCREEN_PADDING,
    backgroundColor: colors.background,
  },
});
