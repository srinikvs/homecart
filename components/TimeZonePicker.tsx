import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/ui/Sheet';
import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import { canonicalHouseholdZone, HOUSEHOLD_ZONES, householdZoneLabel } from '@/lib/timeZone';

type Props = { label: string; value: string; onChange: (zone: string) => void };

/** Dropdown of the US and India zones. */
export function TimeZonePicker({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const selected = canonicalHouseholdZone(value);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${householdZoneLabel(value)}`}
        style={styles.input}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.value}>{householdZoneLabel(value)}</Text>
        <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {HOUSEHOLD_ZONES.map((zone) => (
          <Pressable
            key={zone.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: zone.value === selected }}
            style={styles.option}
            onPress={() => {
              onChange(zone.value);
              setOpen(false);
            }}
          >
            <Text style={styles.value}>{zone.label}</Text>
            {zone.value === selected ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.textMuted },
  input: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
  },
  option: { minHeight: TOUCH_TARGET, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  value: { ...typography.body, color: colors.text },
});
