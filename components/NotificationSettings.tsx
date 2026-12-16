import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useNetwork } from '@/contexts/NetworkContext';
import { messageOf } from '@/lib/items';
import { DEFAULT_PREFS, type NotificationPrefs } from '@/lib/notifications';
import { loadPrefs, savePrefs } from '@/lib/prefs';
import { registerForPush } from '@/lib/pushNotifications';
import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

const ROWS: readonly { key: keyof NotificationPrefs; label: string }[] = [
  { key: 'enabled', label: 'All notifications' },
  { key: 'item_added', label: 'Item added' },
  { key: 'item_purchased', label: 'Item purchased' },
  { key: 'reminder_run', label: 'Reminder run' },
];

/** Per-user notification preferences and device registration (AC22). */
export function NotificationSettings() {
  const { offline, reportError } = useNetwork();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    loadPrefs()
      .then(setPrefs)
      .catch((e) => {
        reportError(e);
        setError(messageOf(e, 'Could not load notification settings'));
      });
  }, [reportError]);

  async function change(key: keyof NotificationPrefs, value: boolean) {
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setError(null);
    try {
      await savePrefs(next);
    } catch (e) {
      setPrefs(previous);
      reportError(e);
      setError(messageOf(e, 'Could not save notification settings'));
    }
  }

  async function enableOnThisDevice() {
    setRegistering(true);
    const result = await registerForPush();
    setStatus(result.status === 'registered' ? 'This device will receive notifications.' : result.reason);
    setRegistering(false);
  }

  return (
    <Card title="Notifications">
      {ROWS.map((row) => (
        <View key={row.key} style={styles.row}>
          <Text style={styles.label}>{row.label}</Text>
          <Switch
            accessibilityLabel={row.label}
            value={prefs[row.key]}
            disabled={offline || (row.key !== 'enabled' && !prefs.enabled)}
            onValueChange={(v) => void change(row.key, v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      ))}
      <Button label="Enable on this device" variant="secondary" busy={registering} disabled={offline} onPress={() => void enableOnThisDevice()} />
      {status ? <Text style={styles.hint}>{status}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET, gap: spacing.sm },
  label: { ...typography.body, color: colors.text, flex: 1 },
  hint: { ...typography.caption, color: colors.textMuted },
});
