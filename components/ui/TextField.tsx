import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type Props = TextInputProps & { label: string; error?: string | null };

export function TextField({ label, error, style, ...input }: Props) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, error ? styles.invalid : null, style]}
        {...input}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.textMuted },
  input: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: typography.body.fontSize,
  },
  invalid: { borderColor: colors.danger },
});
