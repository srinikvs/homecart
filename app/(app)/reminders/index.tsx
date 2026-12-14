import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useHousehold } from '@/contexts/HouseholdContext';
import { formatWhen } from '@/lib/format';
import { messageOf } from '@/lib/items';
import {
  describeSchedule,
  nextRunOnEnable,
  nextRunOnSkip,
  nextRunOnSnooze,
  scheduleFromRow,
} from '@/lib/reminderRows';
import { SNOOZE_OPTIONS_MINUTES } from '@/lib/reminders';
import { deleteReminder, fetchReminders, patchReminder } from '@/lib/reminderStore';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import type { ReminderRow } from '@/lib/types';

const SNOOZE_LABELS: Readonly<Record<number, string>> = { 60: '1 hour', 180: '3 hours', 1440: 'Tomorrow' };

export default function RemindersScreen() {
  const router = useRouter();
  const { household, loading: householdLoading } = useHousehold();
  const timeZone = household?.timezone ?? 'UTC';
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const householdId = household?.id ?? null;

  const load = useCallback(async () => {
    if (!householdId) return;
    try {
      setReminders(await fetchReminders(householdId));
      setError(null);
    } catch (e) {
      setError(messageOf(e, 'Failed to load reminders'));
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await load();
    } catch (e) {
      setError(messageOf(e, 'Could not update reminder'));
    }
  }

  const toggle = (r: ReminderRow, enabled: boolean) =>
    run(() =>
      patchReminder(r.id, {
        enabled,
        // Re-enabling recomputes the next run so it never fires for a stale past occurrence.
        ...(enabled ? { next_run: nextRunOnEnable(scheduleFromRow(r, timeZone), new Date()) } : {}),
      }),
    );
  const snooze = (r: ReminderRow, minutes: number) =>
    run(() => patchReminder(r.id, { next_run: nextRunOnSnooze(new Date(), minutes) }));
  const skip = (r: ReminderRow) =>
    run(() => patchReminder(r.id, { next_run: nextRunOnSkip(scheduleFromRow(r, timeZone), r.next_run, new Date()) }));

  if (householdLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable accessibilityRole="button" style={styles.addButton} onPress={() => router.push('/(app)/reminders/edit')}>
        <Text style={styles.addButtonText}>New reminder</Text>
      </Pressable>
      <Text style={styles.zone}>Times shown in {timeZone}</Text>
      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}

      <FlatList
        data={reminders}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ gap: 10, paddingBottom: 32 }}
        ListEmptyComponent={<Text style={styles.empty}>No reminders yet. Add one to restock items automatically.</Text>}
        renderItem={({ item: r }) => (
          <View style={[styles.card, !r.enabled && styles.cardOff]}>
            <View style={styles.cardTop}>
              <Pressable style={{ flex: 1 }} accessibilityRole="button" onPress={() => router.push({ pathname: '/(app)/reminders/edit', params: { id: r.id } })}>
                <Text style={styles.name}>{r.product_name}</Text>
                <Text style={styles.detail}>{describeSchedule(r)}</Text>
                <Text style={styles.detail}>
                  {r.enabled && r.next_run ? `Next: ${formatWhen(r.next_run, timeZone)}` : 'Off'}
                </Text>
              </Pressable>
              <Switch
                accessibilityLabel={`${r.product_name} reminder enabled`}
                value={r.enabled}
                onValueChange={(v) => void toggle(r, v)}
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>
            {r.enabled ? (
              <View style={styles.actions}>
                {SNOOZE_OPTIONS_MINUTES.map((m) => (
                  <Pressable key={m} accessibilityRole="button" style={styles.action} onPress={() => void snooze(r, m)}>
                    <Text style={styles.actionText}>Snooze {SNOOZE_LABELS[m] ?? `${m} min`}</Text>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" style={styles.action} onPress={() => void skip(r)}>
                  <Text style={styles.actionText}>Skip once</Text>
                </Pressable>
              </View>
            ) : null}
            <Pressable accessibilityRole="button" style={styles.delete} onPress={() => void run(() => deleteReminder(r.id))}>
              <Text style={styles.deleteText}>Delete reminder</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.primaryLight },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  addButton: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, borderRadius: 10 },
  addButtonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  zone: { color: colors.textMuted, fontSize: 13, marginVertical: 8 },
  error: { marginBottom: 8 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24 },
  card: { backgroundColor: colors.white, borderRadius: 12, padding: 12, gap: 8, borderWidth: 1, borderColor: colors.border },
  cardOff: { opacity: 0.7 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 18, fontWeight: '600', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: TOUCH_TARGET - 8, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.primaryLight },
  actionText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
  delete: { minHeight: 40, justifyContent: 'center' },
  deleteText: { color: colors.danger, fontSize: 14 },
});
