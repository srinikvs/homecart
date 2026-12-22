import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { QuantityFields } from '@/components/QuantityFields';
import { ScheduleFields } from '@/components/ScheduleFields';
import { ErrorBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { isoToUsDate, maskDateInput, usDateError, usToIsoDate } from '@/lib/dates';
import { supportsExpiry } from '@/lib/shelf';
import { setExpiry } from '@/lib/shelfData';
import { parseQuantity } from '@/lib/itemMerge';
import { applyItemReminderPlan, itemReminderForm, planItemReminder, type ItemReminderForm } from '@/lib/itemReminder';
import { addItem, messageOf, notifyItemEvent, updateItem } from '@/lib/items';
import { OFFLINE_MESSAGE } from '@/lib/messages';
import { fetchReminders, patchReminder, saveReminder } from '@/lib/reminderStore';
import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import type { ListItem, ReminderRow } from '@/lib/types';

type Props = {
  item: ListItem;
  onClose: () => void;
  onSaved: (item: ListItem) => void;
  /** Refreshes the list, which may have moved on since the sheet opened. */
  onFailed: () => void;
};

/** The reminder part of the sheet, filled once the household's reminders are read. */
type ReminderState = ItemReminderForm & {
  rows: ReminderRow[];
  /** The fields as loaded, to tell whether the schedule was edited. */
  loaded: ItemReminderForm['draft'];
  /** The zone the fields were filled in. */
  timeZone: string;
};

/**
 * Edit name, quantity, unit, category and the item's reminder. The row changes only after
 * the server accepts.
 */
export function EditItemSheet({ item, onClose, onSaved, onFailed }: Props) {
  const { household, categories } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const householdZone = household?.timezone ?? 'UTC';
  const { timeZone, ready: zoneReady } = useUserTimeZone();
  const [name, setName] = useState(item.name);
  const [values, setValues] = useState({ quantity: String(item.quantity), unit: item.unit, categoryId: item.category_id });
  // Only a bought item has an expiry date.
  const hasExpiry = item.checked && supportsExpiry(item);
  const [expiry, setExpiryText] = useState(item.expires_on ? isoToUsDate(item.expires_on) : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The item as last stored, so a retry after a reminder failure passes the quantity check. */
  const [saved, setSaved] = useState(item);
  /** Set once a bought item is back in the cart, so a retry cannot add it twice. */
  const [readded, setReadded] = useState<ListItem | null>(null);
  const [reminder, setReminder] = useState<ReminderState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Loaded once: a later reload would overwrite what the person has typed.
  const needsReminder = reminder === null;
  const load = useCallback(async () => {
    if (!householdId || !zoneReady || !needsReminder) return;
    setLoadError(null);
    try {
      const rows = await fetchReminders(householdId);
      const form = itemReminderForm(rows, item, householdZone, timeZone, new Date());
      setReminder({ ...form, rows, loaded: form.draft, timeZone });
    } catch (e) {
      reportError(e);
      setLoadError(messageOf(e, 'Could not load the reminder'));
    }
  }, [householdId, householdZone, timeZone, zoneReady, needsReminder, item, reportError]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // Saving waits for the reminder, so a rename cannot leave it behind. If it cannot be
  // read, the item can still be saved and the reminder is not touched.
  const loading = reminder === null && loadError === null;

  const detailsChanged =
    name.trim() !== item.name ||
    parseQuantity(values.quantity) !== Number(item.quantity) ||
    values.unit.trim() !== item.unit ||
    values.categoryId !== item.category_id;
  const expiryChanged = hasExpiry && (expiry ? usToIsoDate(expiry) : null) !== (item.expires_on ?? null);
  // Changing only the expiry date of something at home is not a wish to buy it again.
  const addsBack = item.checked && (detailsChanged || !expiryChanged);

  async function save() {
    const trimmed = name.trim();
    const quantity = parseQuantity(values.quantity);
    if (!trimmed || quantity === null) return setError(trimmed ? 'Enter a quantity greater than 0' : 'Enter a product name');
    const expiryError = hasExpiry && expiry ? usDateError(expiry) : null;
    if (expiryError) return setError(expiryError);
    const expiresOn = expiry ? usToIsoDate(expiry) : null;
    if (offline) return setError(OFFLINE_MESSAGE);
    const unit = values.unit.trim();
    const details = { name: trimmed, quantity, unit, categoryId: values.categoryId };

    // Validate the reminder before anything is sent.
    const plan =
      reminder && householdId
        ? planItemReminder({ ...reminder, item, details, householdId, householdZone, now: new Date() })
        : null;
    if (plan && plan.error !== null) return setError(plan.error);

    setBusy(true);
    setError(null);
    let itemSaved = false;
    try {
      if (item.checked) {
        // The bought record stays as it is for History; only its expiry date can change.
        if (expiryChanged) {
          await setExpiry(item.id, expiresOn);
          onSaved({ ...item, expires_on: expiresOn });
          itemSaved = true;
        }
        if (addsBack && !readded) {
          const row = await addItem({ listId: item.list_id, ...details });
          setReadded(row);
          itemSaved = true;
          notifyItemEvent('item_added', row.id);
          onSaved(row);
        }
      } else {
        await updateItem(item.id, details, Number(saved.quantity));
        itemSaved = true;
        const next = { ...item, name: trimmed, quantity, qty: String(quantity), unit, category_id: values.categoryId };
        setSaved(next);
        onSaved(next);
      }
      if (plan) await applyItemReminderPlan(plan.action, { saveReminder, patchReminder });
      onClose();
    } catch (e) {
      if (!itemSaved) onFailed();
      reportError(e);
      const message = messageOf(e, itemSaved ? 'Could not save the date or reminder' : 'Could not save the item');
      setError(itemSaved ? `The item was saved. ${message}` : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title="Edit item" onClose={onClose}>
      <TextField label="Product name" value={name} onChangeText={setName} />
      <QuantityFields categories={categories} values={values} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      {hasExpiry ? (
        <TextField
          label="Expires on (MM/DD/YYYY, optional)"
          keyboardType="number-pad"
          value={expiry}
          onChangeText={(next) => setExpiryText((previous) => maskDateInput(next, previous))}
        />
      ) : null}

      {reminder ? (
        <>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Set a reminder</Text>
            <Switch
              accessibilityLabel="Set a reminder"
              value={reminder.remind}
              onValueChange={(remind) => setReminder({ ...reminder, remind })}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
          {reminder.link ? (
            <Text style={styles.hint}>
              {reminder.link.enabled
                ? 'This item has a reminder. Change it below, or switch it off.'
                : 'This item has a reminder that is switched off.'}
            </Text>
          ) : null}
          {reminder.remind ? (
            <ScheduleFields draft={reminder.draft} timeZone={reminder.timeZone} onChange={(draft) => setReminder({ ...reminder, draft })} />
          ) : null}
        </>
      ) : loadError ? (
        <ErrorBanner error={loadError} onRetry={() => void load()} />
      ) : (
        <Skeleton rows={1} />
      )}

      {error ? <ErrorText>{error}</ErrorText> : null}
      {addsBack ? <Text style={styles.hint}>Saving puts this item back in the cart as a new one.</Text> : null}
      <Button label={addsBack ? 'Save and add to cart' : 'Save'} busy={busy} disabled={offline || loading} onPress={() => void save()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { ...typography.caption, color: colors.textMuted, marginTop: -spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET },
  switchLabel: { ...typography.body, color: colors.text },
});
