import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { QuantityFields } from '@/components/QuantityFields';
import { ScheduleFields } from '@/components/ScheduleFields';
import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { ensureDefaultList, fetchLists } from '@/lib/data';
import { isoToUsDate } from '@/lib/dates';
import { messageOf } from '@/lib/items';
import { buildReminderPayload, emptyReminderDraft, keepStoredSchedule, type ReminderDraft } from '@/lib/reminderForm';
import { todayInZone } from '@/lib/reminderRows';
import { fetchReminder, saveReminder } from '@/lib/reminderStore';
import { rowInZone } from '@/lib/scheduleZone';
import { colors, SCREEN_PADDING, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import type { ReminderRow, ShoppingList } from '@/lib/types';

export default function ReminderEditScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const reminderId = typeof id === 'string' ? id : null;
  const { household, categories } = useHousehold();
  const { offline, reportError, reportSuccess } = useNetwork();
  const householdId = household?.id ?? null;
  const { timeZone, ready: zoneReady } = useUserTimeZone();
  const householdZone = household?.timezone ?? 'UTC';

  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [draft, setDraft] = useState<ReminderDraft>(() => emptyReminderDraft(todayInZone(new Date(), timeZone)));
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useState<ReminderRow | null>(null);
  /** The form as filled from the stored reminder, to tell whether the schedule was edited. */
  const [loadedDraft, setLoadedDraft] = useState<ReminderDraft | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!householdId || !zoneReady) return;
    try {
      const [rows, existing] = await Promise.all([fetchLists(householdId), reminderId ? fetchReminder(reminderId) : null]);
      setLists(rows);
      setStored(existing);
      setMissing(Boolean(reminderId) && !existing);
      const shown = existing ? rowInZone(existing, householdZone, timeZone, new Date()) : null;
      const filled: ReminderDraft | null = shown
        ? {
            productName: shown.product_name,
            quantity: String(shown.quantity),
            unit: shown.unit,
            listId: shown.list_id,
            categoryId: shown.category_id,
            frequency: shown.frequency,
            intervalDays: String(shown.interval_days ?? 14),
            startDate: isoToUsDate(shown.start_date),
            dayOfWeek: shown.day_of_week,
            dayOfMonth: String(shown.day_of_month ?? 1),
            timeOfDay: shown.time_of_day.slice(0, 5),
            enabled: shown.enabled,
          }
        : null;
      setLoadedDraft(filled);
      setDraft((d) => filled ?? { ...d, listId: d.listId ?? rows[0]?.id ?? null });
      setReady(true);
      setLoadError(null);
      reportSuccess();
    } catch (e) {
      reportError(e);
      setLoadError(messageOf(e, 'Could not load the reminder'));
    }
  }, [householdId, reminderId, householdZone, timeZone, zoneReady, reportError, reportSuccess]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(app)/reminders'));

  async function save() {
    if (!householdId) return;
    setError(null);
    // Validate before creating the shared list, so a bad form writes nothing.
    const check = buildReminderPayload({ ...draft, listId: draft.listId ?? 'pending' }, householdId, householdZone, new Date(), timeZone);
    if (check.error !== null) return setError(check.error);
    setBusy(true);
    try {
      const listId = draft.listId ?? (await ensureDefaultList(householdId)).id;
      const payload = { ...check.payload, list_id: listId };
      await saveReminder(reminderId, stored && loadedDraft ? keepStoredSchedule(stored, loadedDraft, draft, payload) : payload);
      leave();
    } catch (e) {
      reportError(e);
      setError(messageOf(e, 'Could not save the reminder'));
    } finally {
      setBusy(false);
    }
  }

  if (!ready || missing) {
    return (
      <View style={styles.screen}>
        <OfflineBanner onRetry={() => void load()} />
        {missing ? (
          <EmptyState
            icon="alarm-outline"
            title="Reminder not found"
            help="It may have been deleted."
            actionLabel="Back to reminders"
            onAction={leave}
          />
        ) : loadError ? (
          <ErrorBanner error={loadError} onRetry={() => void load()} />
        ) : (
          <Skeleton />
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={() => void load()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField label="Product name" value={draft.productName} onChangeText={(productName) => setDraft({ ...draft, productName })} />
        <QuantityFields categories={categories} values={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />

        {lists.length > 1 ? (
          <>
            <Text style={styles.label}>Add to list</Text>
            <View style={styles.wrap}>
              {lists.map((l) => (
                <Chip key={l.id} label={l.name} selected={draft.listId === l.id} onPress={() => setDraft({ ...draft, listId: l.id })} />
              ))}
            </View>
          </>
        ) : null}

        <ScheduleFields draft={draft} timeZone={timeZone} onChange={setDraft} />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Enabled</Text>
          <Switch
            accessibilityLabel="Enabled"
            value={draft.enabled}
            onValueChange={(enabled) => setDraft({ ...draft, enabled })}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>

        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label={reminderId ? 'Save changes' : 'Create reminder'} busy={busy} disabled={offline} onPress={() => void save()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, gap: spacing.md, paddingBottom: spacing.xxl },
  label: { ...typography.caption, color: colors.textMuted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET },
  switchLabel: { ...typography.body, color: colors.text },
});
