import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatQuantity } from '@/lib/itemMerge';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

type Props = {
  item: ListItem;
  addedBy: string;
  purchasedBy: string;
  purchasedWhen: string;
  canEdit: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** One list item. Purchased rows are visually distinct: green tint, check mark, struck through. */
export function ItemRow({ item, addedBy, purchasedBy, purchasedWhen, canEdit, onToggle, onEdit, onDelete }: Props) {
  const purchased = item.checked;
  return (
    <View style={[styles.row, purchased && styles.rowPurchased]} testID={`item-${item.id}`}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: purchased }}
        accessibilityLabel={purchased ? `Restore ${item.name}` : `Mark ${item.name} purchased`}
        style={[styles.checkbox, purchased && styles.checkboxOn]}
        onPress={onToggle}
      >
        <Text style={[styles.checkMark, purchased && { color: colors.white }]}>{purchased ? '✓' : ''}</Text>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, purchased && styles.namePurchased]}>{item.name}</Text>
        <Text style={styles.qty}>{formatQuantity(item.quantity, item.unit)}</Text>
        <Text style={styles.meta}>Added by {addedBy}</Text>
        {purchased ? (
          <Text style={[styles.meta, styles.metaPurchased]}>
            Purchased by {purchasedBy}
            {purchasedWhen ? ` · ${purchasedWhen}` : ''}
          </Text>
        ) : null}
      </View>
      {canEdit ? (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" style={styles.action} onPress={onEdit}>
            <Text style={styles.actionText}>Edit</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.action} onPress={onDelete}>
            <Text style={[styles.actionText, { color: colors.danger }]}>Delete</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowPurchased: { backgroundColor: colors.purchasedBg, borderColor: colors.primary, opacity: 0.92 },
  checkbox: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxOn: { backgroundColor: colors.primary },
  checkMark: { fontSize: 22, fontWeight: '700', color: colors.primary },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  namePurchased: { textDecorationLine: 'line-through', color: colors.purchasedText },
  qty: { fontSize: 15, color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  metaPurchased: { color: colors.primary, fontWeight: '600' },
  actions: { alignItems: 'flex-end' },
  action: { minHeight: 40, minWidth: TOUCH_TARGET, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 4 },
  actionText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
