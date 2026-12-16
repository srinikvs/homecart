import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type IconButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
};

export function IconButton({ icon, label, onPress, disabled, color = colors.primary }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.icon, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}

type StepperProps = { value: string; label: string; onStep: (delta: 1 | -1) => void; disabled?: boolean };

/** - / + quantity control with 48 dp targets. */
export function Stepper({ value, label, onStep, disabled }: StepperProps) {
  return (
    <View style={styles.row}>
      <IconButton icon="remove" label={`Decrease ${label}`} disabled={disabled} onPress={() => onStep(-1)} />
      <Text style={styles.value}>{value}</Text>
      <IconButton icon="add" label={`Increase ${label}`} disabled={disabled} onPress={() => onStep(1)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  icon: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
  value: { ...typography.body, color: colors.text, minWidth: spacing.xl, textAlign: 'center' },
});
