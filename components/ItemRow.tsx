import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton, Stepper } from '@/components/ui/Stepper';
import { isoToUsDate } from '@/lib/dates';
import { formatQuantity } from '@/lib/itemMerge';
import { canStepDown } from '@/lib/shopping';
import { colors, radius, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

type Props = {
  item: ListItem;
  category: string;
  addedBy: string;
  purchasedBy: string;
  purchasedWhen: string;
  canEdit: boolean;
  /** Writes are blocked while offline or while this row is saving. */
  disabled: boolean;
  onToggle: () => void;
  onStep: (delta: 1 | -1) => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** One list item. Purchased rows are visually distinct: green tint, muted and struck through. */
export function ItemRow(props: Props) {
  const { item, category, canEdit, disabled } = props;
  const purchased = item.checked;
  return (
    <View style={[styles.row, purchased && styles.rowPurchased]} testID={`item-${item.id}`}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: purchased, disabled }}
        accessibilityLabel={purchased ? `Restore ${item.name}` : `Mark ${item.name} purchased`}
        disabled={disabled}
        style={styles.checkbox}
        onPress={props.onToggle}
      >
        <Ionicons name={purchased ? 'checkbox' : 'square-outline'} size={28} color={colors.primary} />
      </Pressable>
      <View style={styles.body}>
        {canEdit ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Edit ${item.name}`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={props.onEdit}
            style={[styles.nameTarget, disabled && styles.nameDisabled]}
          >
            <Text style={[styles.name, styles.nameLink, purchased && styles.nameLinkPurchased]}>{item.name}</Text>
          </Pressable>
        ) : (
          <Text style={[styles.name, purchased && styles.namePurchased]}>{item.name}</Text>
        )}
        <Text style={styles.meta}>
          {category} · {formatQuantity(item.quantity, item.unit)}
        </Text>
        <Text style={styles.meta}>Added by {props.addedBy}</Text>
        {purchased && item.expires_on ? <Text style={styles.meta}>Expires {isoToUsDate(item.expires_on)}</Text> : null}
        {purchased ? (
          <Text style={styles.meta}>
            Purchased by {props.purchasedBy}
            {props.purchasedWhen ? ` · ${props.purchasedWhen}` : ''}
          </Text>
        ) : null}
        {canEdit ? (
          <View style={styles.actions}>
            {purchased ? null : (
              <Stepper
                value={String(item.quantity)}
                label={`${item.name} quantity`}
                disabled={disabled}
                canDecrease={canStepDown(Number(item.quantity))}
                onStep={props.onStep}
              />
            )}
            <IconButton
              icon="trash-outline"
              label={`Delete ${item.name}`}
              color={colors.danger}
              disabled={disabled}
              onPress={props.onDelete}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.card,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowPurchased: { backgroundColor: colors.purchasedBg },
  checkbox: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  name: { ...typography.body, color: colors.text },
  namePurchased: { textDecorationLine: 'line-through', color: colors.purchasedText },
  nameTarget: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' },
  nameLink: { color: colors.primary, textDecorationLine: 'underline' },
  nameLinkPurchased: { textDecorationLine: 'underline line-through', color: colors.purchasedText },
  nameDisabled: { opacity: 0.4 },
  meta: { ...typography.caption, color: colors.textMuted },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.xs },
});
