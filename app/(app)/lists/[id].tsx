import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import { CategoryChips } from '@/components/CategoryChips';
import { Chip } from '@/components/Chip';
import { ErrorText } from '@/components/ErrorText';
import { ItemForm, type ItemFormValues } from '@/components/ItemForm';
import { ItemRow } from '@/components/ItemRow';
import { useHousehold } from '@/contexts/HouseholdContext';
import { EMPTY_FILTER, filterItems, groupByCategory, type ItemFilter, type StatusFilter } from '@/lib/categories';
import { formatWhen } from '@/lib/format';
import { findPendingMatch, formatQuantity, parseQuantity } from '@/lib/itemMerge';
import { applyRealtimeChange, deleteOptimistic, removeById, upsertById, type RealtimeChange } from '@/lib/itemStore';
import {
  addItem,
  deleteItemRemote,
  fetchProfileNames,
  messageOf,
  notifyItemEvent,
  personLabel,
  setPurchased,
  updateItem,
} from '@/lib/items';
import { can } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import { setDynamicTitle } from '@/lib/titleStore';
import type { ListItem } from '@/lib/types';

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'purchased', label: 'Purchased' },
];

/** Neutral gray bar shown instead of any generic label until the list name loads (KAN-47). */
function TitleSkeleton({ wide = false }: { wide?: boolean }) {
  return <View accessibilityLabel="Loading list name" style={[styles.skeleton, wide && styles.skeletonWide]} />;
}

export default function ListDetailScreen() {
  const { id, name: nameParam } = useLocalSearchParams<{ id: string; name?: string }>();
  const listId = typeof id === 'string' ? id : '';
  const { household, role, categories } = useHousehold();
  const timeZone = household?.timezone ?? 'UTC';
  const canEdit = can(role, 'editItems');

  const [listName, setListName] = useState<string | null>(
    typeof nameParam === 'string' && nameParam.trim() ? nameParam.trim() : null,
  );
  const [items, setItemsState] = useState<ListItem[]>([]);
  const itemsRef = useRef<ListItem[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<ItemFilter>(EMPTY_FILTER);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const setItems = useCallback((next: ListItem[]) => {
    itemsRef.current = next;
    setItemsState(next);
  }, []);

  const loadNames = useCallback(async (rows: readonly ListItem[]) => {
    const ids = rows.flatMap((r) => [r.added_by, r.purchased_by]).filter((v): v is string => Boolean(v));
    try {
      const fetched = await fetchProfileNames(ids);
      setNames((prev) => ({ ...prev, ...fetched }));
    } catch {
      // Names are decoration; the row falls back to "A member".
    }
  }, []);

  // The tab/header title follows the list name; cleared on leave so the next list never
  // flashes the previous (or a generic) title.
  useEffect(() => {
    setDynamicTitle(listName);
  }, [listName]);
  useEffect(() => () => setDynamicTitle(null), []);

  useEffect(() => {
    if (!listId) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const [listRes, itemsRes] = await Promise.all([
          supabase.from('lists').select('name').eq('id', listId).maybeSingle(),
          supabase.from('list_items').select('*').eq('list_id', listId).order('created_at', { ascending: true }),
        ]);
        if (cancelled) return;
        if (listRes.error) throw listRes.error;
        if (itemsRes.error) throw itemsRes.error;
        if (listRes.data?.name) setListName(listRes.data.name);
        setItems(itemsRes.data ?? []);
        void loadNames(itemsRes.data ?? []);
      } catch (e) {
        if (!cancelled) setError(messageOf(e, 'Failed to load items'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [listId, loadNames, setItems]);

  // Realtime. INSERT/UPDATE are filtered to this list. DELETE events cannot be filtered
  // (Postgres only sends the primary key), so DELETE is unfiltered and applied by id (KAN-54).
  useEffect(() => {
    if (!listId) return;
    const apply = (payload: unknown) => {
      const next = applyRealtimeChange(itemsRef.current, payload as RealtimeChange<ListItem>);
      setItems(next);
      void loadNames(next);
    };
    const filterForList = `list_id=eq.${listId}`;
    const channel = supabase
      .channel(`list_items:${listId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'list_items', filter: filterForList }, apply)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'list_items', filter: filterForList }, apply)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'list_items' }, apply)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [listId, loadNames, setItems]);

  const handleAdd = useCallback(
    async (values: ItemFormValues): Promise<boolean> => {
      setError(null);
      setNotice(null);
      const name = values.name.trim();
      const quantity = parseQuantity(values.qty);
      if (!name) {
        setError('Item name is required');
        return false;
      }
      if (quantity === null) {
        setError('Enter a quantity greater than 0');
        return false;
      }
      try {
        // KAN-51: the RPC merges into the pending twin server-side; the local match is
        // only used to tell the user what happened.
        const twin = findPendingMatch(itemsRef.current, name, values.unit);
        const row = await addItem({ listId, name, quantity, unit: values.unit.trim(), categoryId: values.categoryId });
        setItems(upsertById(itemsRef.current, row));
        void loadNames([row]);
        if (twin) setNotice(`Added to existing "${twin.name}" - now ${formatQuantity(row.quantity, row.unit)}`);
        notifyItemEvent('item_added', row.id);
        return true;
      } catch (e) {
        setError(messageOf(e, 'Could not add item'));
        return false;
      }
    },
    [listId, loadNames, setItems],
  );

  async function togglePurchased(item: ListItem) {
    setError(null);
    try {
      const row = await setPurchased(item.id, !item.checked);
      // Restoring into an identical pending item folds this row away server-side.
      const base = row.id === item.id ? itemsRef.current : removeById(itemsRef.current, item.id);
      setItems(upsertById(base, row));
      void loadNames([row]);
      if (row.checked) notifyItemEvent('item_purchased', row.id);
    } catch (e) {
      setError(messageOf(e, 'Could not update item'));
    }
  }

  async function handleEdit(item: ListItem, values: ItemFormValues): Promise<boolean> {
    const name = values.name.trim();
    const quantity = parseQuantity(values.qty);
    if (!name || quantity === null) {
      setError(!name ? 'Item name is required' : 'Enter a quantity greater than 0');
      return false;
    }
    try {
      const unit = values.unit.trim();
      await updateItem(item.id, { name, quantity, unit, categoryId: values.categoryId });
      setItems(
        itemsRef.current.map((i) =>
          i.id === item.id ? { ...i, name, quantity, qty: String(quantity), unit, category_id: values.categoryId } : i,
        ),
      );
      setEditingId(null);
      setError(null);
      return true;
    } catch (e) {
      setError(messageOf(e, 'Could not save item'));
      return false;
    }
  }

  function handleDelete(itemId: string) {
    setError(null);
    // KAN-54: the row leaves the screen immediately and returns only if the server refuses.
    void deleteOptimistic({
      getItems: () => itemsRef.current,
      setItems,
      id: itemId,
      remoteDelete: deleteItemRemote,
      onError: setError,
    });
  }

  const sections = useMemo(
    () => groupByCategory(filterItems(items, filter), categories),
    [items, filter, categories],
  );

  const header = (
    <View style={styles.header}>
      {listName ? (
        <Text accessibilityRole="header" style={styles.heading}>
          {listName}
        </Text>
      ) : (
        <TitleSkeleton wide />
      )}

      {canEdit ? <ItemForm categories={categories} submitLabel="Add item" onSubmit={handleAdd} /> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}

      <TextInput
        accessibilityLabel="Search items"
        placeholder="Search items"
        style={styles.search}
        value={filter.text}
        onChangeText={(text) => setFilter({ ...filter, text })}
      />
      <View style={styles.chipRow}>
        {STATUS_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={filter.status === o.value}
            onPress={() => setFilter({ ...filter, status: o.value })}
          />
        ))}
      </View>
      <CategoryChips
        allowAll
        categories={categories}
        selectedId={filter.categoryId}
        onSelect={(categoryId) => setFilter({ ...filter, categoryId })}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: listName ?? '',
          headerTitle: listName ? undefined : () => <TitleSkeleton />,
        }}
      />
      {loading ? <ActivityIndicator style={styles.spinner} size="small" color={colors.primary} /> : null}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={styles.empty}>
              {items.length === 0 ? 'No items yet.' : 'No items match your search or filters.'}
            </Text>
          )
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) =>
          editingId === item.id ? (
            <View style={styles.editor}>
              <ItemForm
                categories={categories}
                submitLabel="Save"
                initial={{ name: item.name, qty: String(item.quantity), unit: item.unit, categoryId: item.category_id }}
                onSubmit={(values) => handleEdit(item, values)}
                onCancel={() => setEditingId(null)}
              />
            </View>
          ) : (
            <ItemRow
              item={item}
              canEdit={canEdit}
              addedBy={personLabel(item.added_by, names)}
              purchasedBy={personLabel(item.purchased_by, names, 'A member')}
              purchasedWhen={formatWhen(item.purchased_at, timeZone)}
              onToggle={() => void togglePurchased(item)}
              onEdit={() => setEditingId(item.id)}
              onDelete={() => handleDelete(item.id)}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primaryLight },
  content: { padding: 16, paddingBottom: 48 },
  header: { gap: 10, marginBottom: 8 },
  heading: { fontSize: 26, fontWeight: '700', color: colors.text },
  skeleton: { height: 20, width: 120, borderRadius: 6, backgroundColor: colors.border },
  skeletonWide: { height: 30, width: 220 },
  spinner: { position: 'absolute', top: 8, right: 16, zIndex: 1 },
  search: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    fontSize: 16,
    color: colors.text,
  },
  chipRow: { flexDirection: 'row', gap: 8 },
  notice: { color: colors.primary, fontWeight: '600' },
  error: { marginVertical: 4 },
  sectionHeader: { fontSize: 15, fontWeight: '700', color: colors.primary, marginTop: 16, marginBottom: 6 },
  editor: { backgroundColor: colors.white, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.primary },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24 },
});
