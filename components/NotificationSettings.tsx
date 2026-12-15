import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { DEFAULT_PREFS, type NotificationPrefs } from '@/lib/notifications';
import { messageOf } from '@/lib/items';
import { loadPrefs, savePrefs } from '@/lib/prefs';
import { registerForPush } from '@/lib/pushNotifications';
import { colors, TOUCH_TARGET } from '@/lib/theme';

const ROWS: readonly { key: keyof NotificationPrefs; label: string; hint?: string }[] = [
  { key: 'enabled', label: 'Push notifications', hint: 'Master switch for this account' },
  { key: 'item_added', label: 'Item added' },
  { key: 'item_purchased', label: 'Item purchased' },
  { key: 'reminder_run', label: 'Reminder added an item' },
];

/** AC16: per-user notification preferences and device registration. */
export function NotificationSettings() {
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrefs()
      .then(setPrefs)
      .catch((e) => setError(messageOf(e, 'Could not load notification settings')));
  }, []);

  async function change(key: keyof NotificationPrefs, value: boolean) {
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setError(null);
    try {
      await savePrefs(next);
    } catch (e) {
      setPrefs(previous);
      setError(messageOf(e, 'Could not save notification settings'));
    }
  }

  async function enableOnThisDevice() {
    setStatus('Registering…');
    const result = await registerForPush();
    setStatus(result.status === 'registered' ? 'This device will receive notifications.' : result.reason);
  }

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Notifications</Text>
      {ROWS.map((row) => (
        <View key={row.key} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{row.label}</Text>
            {row.hint ? <Text style={styles.hint}>{row.hint}</Text> : null}
          </View>
          <Switch
            accessibilityLabel={row.label}
            value={prefs[row.key]}
            disabled={row.key !== 'enabled' && !prefs.enabled}
            onValueChange={(v) => void change(row.key, v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      ))}
      <Pressable accessibilityRole="button" style={styles.button} onPress={() => void enableOnThisDevice()}>
        <Text style={styles.buttonText}>Enable on this device</Text>
      </Pressable>
      {status ? <Text style={styles.hint}>{status}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.white, borderRadius: 12, padding: 14, gap: 8 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_TARGET, gap: 8 },
  label: { fontSize: 16, color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  button: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, borderRadius: 10 },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
