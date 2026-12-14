import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, TOUCH_TARGET } from '@/lib/theme';

type Props = { label: string; selected: boolean; onPress: () => void };

/** Selectable pill used for categories, status filters and frequency pickers. */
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
    minHeight: TOUCH_TARGET - 8,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { color: colors.text, fontSize: 15 },
  selectedLabel: { color: colors.white, fontWeight: '600' },
});
