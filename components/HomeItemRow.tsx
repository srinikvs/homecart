import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, TOUCH_TARGET, typography } from '@/lib/theme';

type Props = {
  name: string;
  detail: string;
  purchased: boolean;
  canEdit: boolean;
  disabled: boolean;
  onToggle: () => void;
  onEdit: () => void;
};

/** A compact Home row: tick to strike off, tap the text to edit. */
export function HomeItemRow({ name, detail, purchased, canEdit, disabled, onToggle, onEdit }: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: purchased, disabled }}
        accessibilityLabel={purchased ? `Restore ${name}` : `Mark ${name} purchased`}
        disabled={disabled}
        style={styles.checkbox}
        onPress={onToggle}
      >
        <Ionicons name={purchased ? 'checkbox' : 'square-outline'} size={28} color={colors.primary} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${name}`}
        disabled={!canEdit || disabled}
        style={styles.body}
        onPress={onEdit}
      >
        <Text style={[styles.name, purchased && styles.struck]}>{name}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkbox: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minHeight: TOUCH_TARGET, justifyContent: 'center' },
  name: { ...typography.body, color: colors.text },
  struck: { textDecorationLine: 'line-through', color: colors.purchasedText },
  meta: { ...typography.caption, color: colors.textMuted },
});
