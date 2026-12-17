import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { QuantityFields } from '@/components/QuantityFields';
import { ScheduleFields } from '@/components/ScheduleFields';
import { OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { ensureDefaultList, fetchPastItemNames } from '@/lib/data';
import { parseQuantity } from '@/lib/itemMerge';
import { addItem, messageOf, notifyItemEvent } from '@/lib/items';
import { OFFLINE_MESSAGE } from '@/lib/messages';
import { buildReminderPayload, emptyReminderDraft, type ReminderDraft } from '@/lib/reminderForm';
import { todayInZone } from '@/lib/reminderRows';
import { saveReminder } from '@/lib/reminderStore';
import { applySuggestion, buildSuggestions, type Suggestion } from '@/lib/suggestions';
import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

type Props = {
  visible: boolean;
  /** List to add to; null uses (or creates) the household's shared list. */
  listId: string | null;
  onClose: () => void;
  onAdded: (item: ListItem) => void;
};

/** Add product sheet opened from Home (Quick Add) and Shopping. Mounted only while open. */
export function AddProductSheet(props: Props) {
  return props.visible ? <AddProductForm {...props} /> : null;
}

function AddProductForm({ listId, onClose, onAdded }: Props) {
  const { household, categories } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const { timeZone } = useUserTimeZone();
  const householdZone = household?.timezone ?? 'UTC';

  const [draft, setDraft] = useState<ReminderDraft>(() => emptyReminderDraft(todayInZone(new Date(), timeZone)));
  const [remind, setRemind] = useState(false);
  const [pastNames, setPastNames] = useState<string[] | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Set once the item is stored, so a retry after a reminder failure never adds it twice. */
  const [added, setAdded] = useState<ListItem | null>(null);

  useEffect(() => {
    if (!householdId) return;
    fetchPastItemNames(householdId)
      .then(setPastNames)
      .catch((e) => {
        // Suggestions are a convenience: the common list still shows.
        reportError(e);
        setPastNames([]);
      });
  }, [householdId, reportError]);

  function pick(suggestion: Suggestion) {
    setDraft((d) => applySuggestion(d, suggestion, categories));
    setNameError(null);
  }

  // The parent hears about the item only as the sheet closes: a first item switches the
  // parent to the new list, which would otherwise discard a pending reminder error.
  function finish(item: ListItem | null) {
    if (item) onAdded(item);
    onClose();
  }

  async function submit() {
    const name = draft.productName.trim();
    const quantity = parseQuantity(draft.quantity);
    setNameError(name ? null : 'Enter a product name');
    setQuantityError(quantity === null ? 'Enter a quantity greater than 0' : null);
    setError(null);
    if (!name || quantity === null || !householdId || offline) return;

    // Validate the reminder before anything is sent.
    const now = new Date();
    if (remind) {
      const check = buildReminderPayload({ ...draft, listId: listId ?? 'pending' }, householdId, householdZone, now, timeZone);
      if (check.error !== null) return setError(check.error);
    }

    setBusy(true);
    let item = added;
    try {
      if (!item) {
        const target = listId ?? (await ensureDefaultList(householdId)).id;
        item = await addItem({ listId: target, name, quantity, unit: draft.unit.trim(), categoryId: draft.categoryId });
        setAdded(item);
        notifyItemEvent('item_added', item.id);
      }
      if (remind) {
        const built = buildReminderPayload({ ...draft, listId: item.list_id }, householdId, householdZone, now, timeZone);
        if (built.error !== null) return setError(built.error);
        await saveReminder(null, built.payload);
      }
      finish(item);
    } catch (e) {
      reportError(e);
      const message = messageOf(e, item ? 'Could not save the reminder' : 'Could not add the item');
      setError(item ? `The item was added. ${message}` : message);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = pastNames ? buildSuggestions(pastNames, draft.productName) : [];

  return (
    <Sheet visible title="Add product" onClose={() => finish(added)}>
      <OfflineBanner onRetry={() => void submit()} />
      <TextField
        label="Product name"
        autoFocus
        value={draft.productName}
        onChangeText={(productName) => setDraft({ ...draft, productName })}
        error={nameError}
      />
      {pastNames === null ? <Skeleton rows={1} /> : null}
      {pastNames && suggestions.length === 0 ? <Text style={styles.hint}>No suggestions. Type a new product.</Text> : null}
      <View style={styles.wrap}>
        {suggestions.map((s) => (
          <Chip key={s.name} label={s.name} selected={draft.productName === s.name} onPress={() => pick(s)} />
        ))}
      </View>

      <QuantityFields
        categories={categories}
        values={draft}
        quantityError={quantityError}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
      />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Set a reminder</Text>
        <Switch
          accessibilityLabel="Set a reminder"
          value={remind}
          onValueChange={setRemind}
          trackColor={{ true: colors.primary, false: colors.border }}
        />
      </View>
      {remind ? <ScheduleFields draft={draft} timeZone={timeZone} onChange={setDraft} /> : null}

      {offline ? <Text style={styles.hint}>{OFFLINE_MESSAGE}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label="Add" busy={busy} disabled={offline} onPress={() => void submit()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hint: { ...typography.caption, color: colors.textMuted },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET },
  switchLabel: { ...typography.body, color: colors.text },
});
