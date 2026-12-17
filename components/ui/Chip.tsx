import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type Props = { label: string; selected: boolean; onPress: () => void };

/** Selectable chip for categories, filters, units and frequency pickers. */
export function Chip({ label, selected, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: TOUCH_TARGET,
    minWidth: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  selected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  label: { ...typography.caption, color: colors.text },
  selectedLabel: { color: colors.primary, fontWeight: '600' },
});
