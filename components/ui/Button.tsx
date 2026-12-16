import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'destructive';

type Props = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  busy?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
};

const FOREGROUND: Record<ButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.primary,
  text: colors.primary,
  destructive: colors.danger,
};

export function Button({ label, onPress, variant = 'primary', busy, disabled, icon, accessibilityLabel }: Props) {
  const blocked = Boolean(busy || disabled);
  const color = FOREGROUND[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy: Boolean(busy) }}
      disabled={blocked}
      onPress={onPress}
      style={[styles.base, styles[variant], blocked && styles.blocked]}
    >
      {busy ? <ActivityIndicator color={color} /> : null}
      {!busy && icon ? <Ionicons name={icon} size={20} color={color} /> : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH_TARGET,
    minWidth: TOUCH_TARGET,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.background },
  text: { paddingHorizontal: spacing.sm },
  destructive: { borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.background },
  blocked: { opacity: 0.6 },
  label: { ...typography.body, fontWeight: '600', textAlign: 'center' },
});
