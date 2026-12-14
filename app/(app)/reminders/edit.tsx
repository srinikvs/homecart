import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { CategoryChips } from '@/components/CategoryChips';
import { Chip } from '@/components/Chip';
import { ErrorText } from '@/components/ErrorText';
import { useHousehold } from '@/contexts/HouseholdContext';
import { WEEKDAYS } from '@/lib/format';
import { messageOf } from '@/lib/items';
import { parseQuantity } from '@/lib/itemMerge';
import { nextRunOnEnable, todayInZone } from '@/lib/reminderRows';
import {
  defaultScheduleFor,
  FREQUENCIES,
  FREQUENCY_LABELS,
  validateSchedule,
  type Frequency,
  type Schedule,
} from '@/lib/reminders';
import { fetchReminder, saveReminder } from '@/lib/reminderStore';
import { supabase } from '@/lib/supabase';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import type { ShoppingList } from '@/lib/types';

type Draft = {
  productName: string;
  quantity: string;
  unit: string;
  listId: string | null;
  categoryId: string | null;
  frequency: Frequency;
  intervalDays: string;
  startDate: string;
  dayOfWeek: number | null;
  dayOfMonth: string;
  timeOfDay: string;
  enabled: boolean;
};

function initialDraft(startDate: string): Draft {
  const d = defaultScheduleFor('weekly');
  return {
    productName: '',
    quantity: '1',
    unit: '',
    listId: null,
    categoryId: null,
    frequency: 'weekly',
    intervalDays: '14',
    startDate,
    dayOfWeek: d.dayOfWeek ?? 0,
    dayOfMonth: String(d.dayOfMonth ?? 1),
    timeOfDay: d.timeOfDay,
    enabled: true,
  };
}

export default function ReminderEditScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const reminderId = typeof id === 'string' ? id : null;
  const { household, categories } = useHousehold();
  const timeZone = household?.timezone ?? 'UTC';
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [draft, setDraft] = useState<Draft>(() => initialDraft(todayInZone(new Date(), timeZone)));
  const [loading, setLoading] = useState(Boolean(reminderId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const householdId = household?.id ?? null;

  useEffect(() => {
    if (!householdId) return;
    void supabase
      .from('lists')
      .select('*')
      .eq('household_id', householdId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        const rows = data ?? [];
        setLists(rows);
        setDraft((d) => (d.listId || rows.length === 0 ? d : { ...d, listId: rows[0].id }));
      });
  }, [householdId]);

  useEffect(() => {
    if (!reminderId) return;
    fetchReminder(reminderId)
      .then((r) => {
        if (!r) return setError('Reminder not found');
        setDraft({
          productName: r.product_name,
          quantity: String(r.quantity),
          unit: r.unit,
          listId: r.list_id,
          categoryId: r.category_id,
          frequency: r.frequency,
          intervalDays: String(r.interval_days ?? 14),
          startDate: r.start_date,
          dayOfWeek: r.day_of_week,
          dayOfMonth: String(r.day_of_month ?? 1),
          timeOfDay: r.time_of_day.slice(0, 5),
          enabled: r.enabled,
        });
      })
      .catch((e) => setError(messageOf(e, 'Failed to load reminder')))
      .finally(() => setLoading(false));
  }, [reminderId]);

  function pickFrequency(frequency: Frequency) {
    // Applies the spec defaults (weekly Sunday 9:00 AM, monthly the 1st at 9:00 AM).
    const d = defaultScheduleFor(frequency);
    setDraft({
      ...draft,
      frequency,
      dayOfWeek: d.dayOfWeek ?? draft.dayOfWeek,
      dayOfMonth: String(d.dayOfMonth ?? draft.dayOfMonth),
      timeOfDay: draft.timeOfDay || d.timeOfDay,
    });
  }

  async function save() {
    setError(null);
    const quantity = parseQuantity(draft.quantity);
    if (!draft.productName.trim()) return setError('Product name is required');
    if (quantity === null) return setError('Enter a quantity greater than 0');
    if (!householdId || !draft.listId) return setError('Choose a list');

    const usesWeekday = draft.frequency === 'weekly' || draft.frequency === 'biweekly';
    const usesMonthDay = draft.frequency === 'monthly' || draft.frequency === 'quarterly';
    const schedule: Schedule = {
      frequency: draft.frequency,
      intervalDays: draft.frequency === 'custom' ? Number(draft.intervalDays) : null,
      startDate: draft.startDate.trim(),
      dayOfWeek: usesWeekday ? draft.dayOfWeek : null,
      dayOfMonth: usesMonthDay ? Number(draft.dayOfMonth) : null,
      timeOfDay: draft.timeOfDay.trim(),
      timezone: timeZone,
    };
    const problem = validateSchedule(schedule);
    if (problem) return setError(problem);

    setBusy(true);
    try {
      await saveReminder(reminderId, {
        household_id: householdId,
        list_id: draft.listId,
        product_name: draft.productName.trim(),
        quantity,
        unit: draft.unit.trim(),
        category_id: draft.categoryId,
        frequency: schedule.frequency,
        interval_days: schedule.intervalDays ?? null,
        start_date: schedule.startDate,
        day_of_week: schedule.dayOfWeek ?? null,
        day_of_month: schedule.dayOfMonth ?? null,
        time_of_day: schedule.timeOfDay,
        enabled: draft.enabled,
        next_run: draft.enabled ? nextRunOnEnable(schedule, new Date()) : null,
      });
      router.back();
    } catch (e) {
      setError(messageOf(e, 'Could not save reminder'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const showWeekday = draft.frequency === 'weekly' || draft.frequency === 'biweekly';
  const showMonthDay = draft.frequency === 'monthly' || draft.frequency === 'quarterly';

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Product</Text>
      <TextInput accessibilityLabel="Product name" placeholder="e.g. Milk" style={styles.input} value={draft.productName} onChangeText={(productName) => setDraft({ ...draft, productName })} />
      <View style={styles.row}>
        <TextInput accessibilityLabel="Quantity" placeholder="Qty" keyboardType="decimal-pad" style={[styles.input, { flex: 1 }]} value={draft.quantity} onChangeText={(quantity) => setDraft({ ...draft, quantity })} />
        <TextInput accessibilityLabel="Unit" placeholder="Unit" autoCapitalize="none" style={[styles.input, { flex: 1 }]} value={draft.unit} onChangeText={(unit) => setDraft({ ...draft, unit })} />
      </View>

      <Text style={styles.label}>Category</Text>
      <CategoryChips categories={categories} selectedId={draft.categoryId} onSelect={(categoryId) => setDraft({ ...draft, categoryId: draft.categoryId === categoryId ? null : categoryId })} />

      <Text style={styles.label}>Add to list</Text>
      <View style={styles.wrap}>
        {lists.map((l) => (
          <Chip key={l.id} label={l.name} selected={draft.listId === l.id} onPress={() => setDraft({ ...draft, listId: l.id })} />
        ))}
      </View>

      <Text style={styles.label}>Repeat</Text>
      <View style={styles.wrap}>
        {FREQUENCIES.map((f) => (
          <Chip key={f} label={FREQUENCY_LABELS[f]} selected={draft.frequency === f} onPress={() => pickFrequency(f)} />
        ))}
      </View>

      {draft.frequency === 'custom' ? (
        <TextInput accessibilityLabel="Repeat every N days" placeholder="Days between runs" keyboardType="number-pad" style={styles.input} value={draft.intervalDays} onChangeText={(intervalDays) => setDraft({ ...draft, intervalDays })} />
      ) : null}

      {showWeekday ? (
        <>
          <Text style={styles.label}>Day of week</Text>
          <View style={styles.wrap}>
            {WEEKDAYS.map((name, i) => (
              <Chip key={name} label={name.slice(0, 3)} selected={draft.dayOfWeek === i} onPress={() => setDraft({ ...draft, dayOfWeek: i })} />
            ))}
          </View>
        </>
      ) : null}

      {showMonthDay ? (
        <>
          <Text style={styles.label}>Day of month (1-31)</Text>
          <TextInput accessibilityLabel="Day of month" keyboardType="number-pad" style={styles.input} value={draft.dayOfMonth} onChangeText={(dayOfMonth) => setDraft({ ...draft, dayOfMonth })} />
        </>
      ) : null}

      <Text style={styles.label}>Start date (YYYY-MM-DD)</Text>
      <TextInput accessibilityLabel="Start date" autoCapitalize="none" style={styles.input} value={draft.startDate} onChangeText={(startDate) => setDraft({ ...draft, startDate })} />
      <Text style={styles.label}>Preferred time (24h HH:MM, {timeZone})</Text>
      <TextInput accessibilityLabel="Preferred time" autoCapitalize="none" style={styles.input} value={draft.timeOfDay} onChangeText={(timeOfDay) => setDraft({ ...draft, timeOfDay })} />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Enabled</Text>
        <Switch value={draft.enabled} onValueChange={(enabled) => setDraft({ ...draft, enabled })} trackColor={{ true: colors.primary, false: colors.border }} />
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}
      <Pressable accessibilityRole="button" disabled={busy} style={[styles.save, busy && { opacity: 0.7 }]} onPress={save}>
        <Text style={styles.saveText}>{reminderId ? 'Save changes' : 'Create reminder'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, backgroundColor: colors.primaryLight, paddingBottom: 48 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: colors.textMuted, marginTop: 8 },
  input: { minHeight: TOUCH_TARGET, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.white, fontSize: 16, color: colors.text },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET, marginTop: 8 },
  switchLabel: { fontSize: 16, color: colors.text },
  save: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, borderRadius: 10, marginTop: 12 },
  saveText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
