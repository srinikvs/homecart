import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { Banner, ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { userMessage } from '@/lib/errorText';
import { createHousehold, joinHouseholdByInvite } from '@/lib/household';
import { INVITE_NOT_FOUND_MESSAGE, REMOVED_MESSAGE } from '@/lib/messages';
import { clearPendingInvite, readPendingInvite } from '@/lib/pendingInvite';
import { registerForPush } from '@/lib/pushNotifications';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';

type Busy = 'create' | 'join' | 'notify' | null;

/** Create or join a household before reaching the tabs (spec 5.1). */
export default function OnboardingScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { status, error: householdError, notice, refresh } = useHousehold();
  const { offline, reportError } = useNetwork();
  const [step, setStep] = useState<'form' | 'notify'>('form');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  /** The create or join succeeded; only loading it is left, so never submit again. */
  const [done, setDone] = useState(false);

  useEffect(() => {
    void readPendingInvite().then((pending) => {
      if (pending) setCode(pending);
    });
  }, []);

  async function submit(kind: 'create' | 'join') {
    const value = (kind === 'create' ? name : code).trim();
    setError(null);
    setNameError(kind === 'create' && !value ? 'Enter a household name' : null);
    setCodeError(kind === 'join' && !value ? 'Enter an invite code' : null);
    if (!value || offline) return;
    setBusy(kind);
    try {
      if (kind === 'create') await createHousehold(value);
      else await joinHouseholdByInvite(value);
      setDone(true);
      await clearPendingInvite();
      if (Platform.OS !== 'web') setStep('notify');
      await refresh();
    } catch (e) {
      reportError(e);
      const message = userMessage(e, kind === 'create' ? 'Could not create the household' : 'Could not join the household');
      if (message === INVITE_NOT_FOUND_MESSAGE) setCodeError(message);
      else setError(message);
    } finally {
      setBusy(null);
    }
  }

  async function allowNotifications() {
    setBusy('notify');
    await registerForPush();
    router.replace('/');
  }

  if (status === 'member' && step === 'form' && busy === null) return <Redirect href="/" />;

  if (status === 'loading') {
    return (
      <View style={styles.screen}>
        <Skeleton rows={2} />
      </View>
    );
  }

  if (step === 'notify') {
    return (
      <View style={[styles.screen, styles.content]}>
        <EmptyState
          icon="notifications-outline"
          title="Allow notifications"
          help="Hear about new items and reminders. You can change this later in Family & Settings."
          actionLabel={busy === 'notify' ? 'Allowing...' : 'Allow notifications'}
          onAction={() => busy === null && void allowNotifications()}
        />
        <Button label="Not now" variant="text" onPress={() => router.replace('/')} />
      </View>
    );
  }

  if (done && busy === null) {
    return (
      <View style={[styles.screen, styles.content]}>
        <OfflineBanner onRetry={() => void refresh()} />
        <EmptyState
          icon="home-outline"
          title="Your household is ready"
          help={householdError ?? 'It could not be loaded yet.'}
          actionLabel="Retry loading"
          onAction={() => void refresh()}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={() => void refresh()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Set up your household</Text>
        <Text style={styles.lead}>Create a new household, or join your family with an invite code.</Text>
        {notice ? <Banner message={REMOVED_MESSAGE} actionLabel="Check again" onAction={() => void refresh()} /> : null}
        <ErrorBanner error={householdError} onRetry={() => void refresh()} />

        <Card title="Create a household">
          <TextField label="Household name" value={name} onChangeText={setName} error={nameError} />
          <Button label="Create" busy={busy === 'create'} disabled={offline || busy !== null} onPress={() => void submit('create')} />
        </Card>

        <Card title="Join a household">
          <TextField
            label="Invite code"
            autoCapitalize="none"
            autoCorrect={false}
            value={code}
            onChangeText={setCode}
            error={codeError}
          />
          <Button label="Join" busy={busy === 'join'} disabled={offline || busy !== null} onPress={() => void submit('join')} />
        </Card>

        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label="Sign out" variant="text" onPress={() => void signOut()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, gap: spacing.md, paddingTop: spacing.xxl, justifyContent: 'center' },
  title: { ...typography.display, color: colors.text },
  lead: { ...typography.body, color: colors.textMuted },
});
