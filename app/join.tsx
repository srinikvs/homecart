import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { parseInviteCode } from '@/lib/invite';
import { savePendingInvite } from '@/lib/pendingInvite';
import { colors } from '@/lib/theme';

/**
 * Invite link target (homecart://join?code=...). Remembers the code, then lets the root
 * route through sign-in and onboarding. Redirecting also drops the code from the URL.
 */
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const parsed = parseInviteCode(code);
    void (async () => {
      // A storage failure only loses the prefill; the person can type the code.
      if (parsed) await savePendingInvite(parsed).catch(() => undefined);
      setSaved(true);
    })();
  }, [code]);

  if (saved) return <Redirect href="/" />;
  return (
    <View style={styles.splash}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
});
