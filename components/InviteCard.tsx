import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, Text } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { useNetwork } from '@/contexts/NetworkContext';
import { getInviteCode, regenerateInviteCode } from '@/lib/household';
import { buildInviteLink, inviteMessage } from '@/lib/invite';
import { messageOf } from '@/lib/items';
import { OWNER_ONLY_MESSAGE } from '@/lib/messages';
import { colors, typography } from '@/lib/theme';

type Props = { householdId: string; householdName: string; canGenerate: boolean };

/** Owner-only invite code. The parent renders it only when the role may view the code. */
export function InviteCard({ householdId, householdName, canGenerate }: Props) {
  const { offline, reportError } = useNetwork();
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getInviteCode(householdId)
      .then((value) => {
        setCode(value);
        setError(null);
      })
      .catch((e) => {
        reportError(e);
        setError(messageOf(e, 'Could not load the invite code'));
      });
  }, [householdId, attempt, reportError]);

  async function run(action: () => Promise<void>) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      reportError(e);
      setError(messageOf(e, 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  }

  const copy = (value: string) =>
    run(async () => {
      await Clipboard.setStringAsync(value);
      setMessage('Invite code copied');
    });

  const share = (value: string) =>
    run(async () => {
      const origin = Platform.OS === 'web' ? window.location.origin : null;
      const text = inviteMessage(householdName, value, buildInviteLink(value, origin));
      // Browsers without a share sheet get the invitation on the clipboard instead.
      if (Platform.OS === 'web' && !navigator.share) {
        await Clipboard.setStringAsync(text);
        setMessage('Invitation copied');
        return;
      }
      try {
        await Share.share({ message: text });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') throw e;
      }
    });

  const regenerate = () =>
    run(async () => {
      if (!canGenerate) return setError(OWNER_ONLY_MESSAGE);
      setCode(await regenerateInviteCode(householdId));
      setMessage('New invite code generated. Old invites no longer work.');
    });

  return (
    <Card title="Invite family">
      {code ? (
        <>
          <Text selectable style={styles.code}>
            {code}
          </Text>
          <Button label="Copy" variant="secondary" icon="copy-outline" disabled={busy} onPress={() => void copy(code)} />
          <Button label="Share" icon="share-outline" disabled={busy} onPress={() => void share(code)} />
        </>
      ) : error ? (
        <Button label="Retry" variant="text" onPress={() => setAttempt((a) => a + 1)} />
      ) : (
        <Skeleton rows={1} />
      )}
      {canGenerate ? (
        <Button label="Regenerate code" variant="text" busy={busy} disabled={offline} onPress={() => void regenerate()} />
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  code: { ...typography.display, color: colors.text, letterSpacing: 1 },
  message: { ...typography.caption, color: colors.primary },
});
