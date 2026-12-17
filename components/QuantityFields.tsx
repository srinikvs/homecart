import { StyleSheet, Text, View } from 'react-native';

import { CategoryChips } from '@/components/CategoryChips';
import { Chip } from '@/components/ui/Chip';
import { Stepper } from '@/components/ui/Stepper';
import { TextField } from '@/components/ui/TextField';
import type { Category } from '@/lib/categories';
import { parseQuantity } from '@/lib/itemMerge';
import { canStepDown, stepQuantity } from '@/lib/shopping';
import { UNIT_OPTIONS } from '@/lib/suggestions';
import { colors, spacing, typography } from '@/lib/theme';

export type QuantityValues = { quantity: string; unit: string; categoryId: string | null };

type Props = {
  categories: readonly Category[];
  values: QuantityValues;
  onChange: (patch: Partial<QuantityValues>) => void;
  quantityError?: string | null;
};

/** Category chips, quantity stepper and unit picker shared by the item and reminder forms. */
export function QuantityFields({ categories, values, onChange, quantityError }: Props) {
  function step(delta: 1 | -1) {
    const result = stepQuantity(parseQuantity(values.quantity) ?? 0, delta);
    // A form keeps its current value at the minimum.
    if (result.kind === 'set') onChange({ quantity: String(result.quantity) });
  }

  return (
    <>
      <Text style={styles.label}>Category</Text>
      <CategoryChips
        categories={categories}
        selectedId={values.categoryId}
        onSelect={(categoryId) => onChange({ categoryId: values.categoryId === categoryId ? null : categoryId })}
      />
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField
            label="Quantity"
            keyboardType="decimal-pad"
            value={values.quantity}
            onChangeText={(quantity) => onChange({ quantity })}
            error={quantityError}
          />
        </View>
        <Stepper value="" label="quantity" canDecrease={canStepDown(parseQuantity(values.quantity) ?? 0)} onStep={step} />
      </View>
      <Text style={styles.label}>Unit</Text>
      <View style={styles.wrap}>
        {UNIT_OPTIONS.map((unit) => (
          <Chip key={unit} label={unit} selected={values.unit === unit} onPress={() => onChange({ unit: values.unit === unit ? '' : unit })} />
        ))}
      </View>
      <TextField label="Unit (or type your own)" autoCapitalize="none" value={values.unit} onChangeText={(unit) => onChange({ unit })} />
    </>
  );
}

const styles = StyleSheet.create({
  label: { ...typography.caption, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  grow: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
