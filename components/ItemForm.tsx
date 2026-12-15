import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CategoryChips } from '@/components/CategoryChips';
import type { Category } from '@/lib/categories';
import { colors, TOUCH_TARGET } from '@/lib/theme';

export type ItemFormValues = { name: string; qty: string; unit: string; categoryId: string | null };

type Props = {
  categories: readonly Category[];
  initial?: ItemFormValues;
  submitLabel: string;
  /** Resolves true when saved (the add form then clears itself). */
  onSubmit: (values: ItemFormValues) => Promise<boolean>;
  onCancel?: () => void;
};

const EMPTY: ItemFormValues = { name: '', qty: '1', unit: '', categoryId: null };

/** Add / edit form: name, quantity, unit and a category picked from the preloaded defaults (AC7). */
export function ItemForm({ categories, initial, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<ItemFormValues>(initial ?? EMPTY);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const saved = await onSubmit(values);
      if (saved && !initial) setValues(EMPTY);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Item name"
          placeholder="Item name"
          style={[styles.input, { flex: 3 }]}
          value={values.name}
          onChangeText={(name) => setValues({ ...values, name })}
          onSubmitEditing={submit}
        />
        <TextInput
          accessibilityLabel="Quantity"
          placeholder="Qty"
          keyboardType="decimal-pad"
          style={[styles.input, { flex: 1 }]}
          value={values.qty}
          onChangeText={(qty) => setValues({ ...values, qty })}
        />
        <TextInput
          accessibilityLabel="Unit"
          placeholder="Unit"
          autoCapitalize="none"
          style={[styles.input, { flex: 1.2 }]}
          value={values.unit}
          onChangeText={(unit) => setValues({ ...values, unit })}
        />
      </View>
      <Text style={styles.label}>Category</Text>
      <CategoryChips
        categories={categories}
        selectedId={values.categoryId}
        onSelect={(categoryId) => setValues({ ...values, categoryId: values.categoryId === categoryId ? null : categoryId })}
      />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[styles.button, busy && { opacity: 0.7 }]}
          onPress={submit}
        >
          <Text style={styles.buttonText}>{submitLabel}</Text>
        </Pressable>
        {onCancel ? (
          <Pressable accessibilityRole="button" style={styles.cancel} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  label: { fontSize: 13, color: colors.textMuted },
  input: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: colors.white,
    fontSize: 16,
    color: colors.text,
  },
  button: {
    minHeight: TOUCH_TARGET,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
  },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  cancel: { minHeight: TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: 16 },
  cancelText: { color: colors.textMuted, fontSize: 16 },
});
