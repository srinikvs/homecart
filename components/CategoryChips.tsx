import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import type { Category } from '@/lib/categories';
import { spacing } from '@/lib/theme';

type Props = {
  categories: readonly Category[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Adds a leading "All" chip (filtering) instead of requiring a category (picking). */
  allowAll?: boolean;
};

export function CategoryChips({ categories, selectedId, onSelect, allowAll = false }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {allowAll ? <Chip label="All" selected={selectedId === null} onPress={() => onSelect(null)} /> : null}
      {categories.map((c) => (
        <Chip key={c.id} label={c.name} selected={selectedId === c.id} onPress={() => onSelect(c.id)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: spacing.sm, paddingVertical: spacing.xs } });
