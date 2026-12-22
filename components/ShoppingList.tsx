import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { AddProductSheet } from '@/components/AddProductSheet';
import { CategoryChips } from '@/components/CategoryChips';
import { EditItemSheet } from '@/components/EditItemSheet';
import { ExpirySheet } from '@/components/ExpirySheet';
import { ItemRow } from '@/components/ItemRow';
import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmSheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useScreenData } from '@/hooks/useScreenData';
import { useTableChanges } from '@/hooks/useTableChanges';
import { cartItems, EMPTY_FILTER, groupByCategory, type ItemFilter, type StatusFilter } from '@/lib/categories';
import { formatWhen } from '@/lib/format';
import { findPendingMatch, formatQuantity } from '@/lib/itemMerge';
import { applyRealtimeChange, deleteOptimistic, removeById, upsertById, type RealtimeChange } from '@/lib/itemStore';
import {
  deleteItemRemote,
  fetchProfileNames,
  messageOf,
  notifyItemEvent,
  personLabel,
  setPurchased,
  updateItem,
} from '@/lib/items';
import { can } from '@/lib/roles';
import { asksForExpiry, supportsExpiry } from '@/lib/shelf';
import { purchasedCount, stepQuantity } from '@/lib/shopping';
import { supabase } from '@/lib/supabase';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'To buy' },
  { value: 'purchased', label: 'Purchased' },
];

/** The Cart opens on what is still to be bought; bought items are under "Purchased". */
const CART_FILTER: ItemFilter = { ...EMPTY_FILTER, status: 'pending' };

type Props = {
  /** Null while the household has no list yet; the first add creates it. */
  listId: string | null;
  /** Rendered above the search field (list title and picker). */
  heading?: ReactNode;
  onListCreated?: () => void;
};

/** The shared shopping list: search, filters, category groups and live updates. */
export function ShoppingList({ listId, heading, onListCreated }: Props) {
  const { household, role, categories } = useHousehold();
  const { offline, reportError } = useNetwork();
  const timeZone = household?.timezone ?? 'UTC';
  const canEdit = can(role, 'editItems');

  const fetcher = useCallback(async (): Promise<ListItem[]> => {
    if (!listId) return [];
    const { data, error } = await supabase.from('list_items').select('*').eq('list_id', listId).order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as ListItem[];
  }, [listId]);
  const { data, error: loadError, loading, reload, setData } = useScreenData(fetcher, 'Could not load the list');

  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<ItemFilter>(CART_FILTER);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ListItem | null>(null);
  const [deleting, setDeleting] = useState<ListItem | null>(null);
  const [expiryFor, setExpiryFor] = useState<ListItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Struck off during this visit: still shown under "To buy", so a slip can be undone. */
  const [struck, setStruck] = useState<ReadonlySet<string>>(new Set());
  useFocusEffect(useCallback(() => () => setStruck(new Set()), []));

  const itemsRef = useRef<ListItem[]>([]);
  useEffect(() => {
    itemsRef.current = data ?? [];
    const ids = (data ?? []).flatMap((r) => [r.added_by, r.purchased_by]).filter((v): v is string => Boolean(v));
    fetchProfileNames(ids)
      .then((fetched) => setNames((prev) => ({ ...prev, ...fetched })))
      // Names are decoration; the row falls back to "A member".
      .catch(reportError);
  }, [data, reportError]);

  const onChange = useCallback(
    (payload: unknown) => {
      // With no list yet, any change may mean another member just created it. Not while the
      // add sheet is open: switching lists would discard the form.
      if (!listId) {
        if (!adding) onListCreated?.();
        return;
      }
      const change = payload as RealtimeChange<ListItem>;
      setData((items) => applyRealtimeChange(items, change));
    },
    [listId, adding, onListCreated, setData],
  );
  useTableChanges('list_items', onChange, listId ? `list_id=eq.${listId}` : undefined, reload);
  // An unfiltered subscription (no list yet) must not collect other lists' rows.
  const items = listId ? (data ?? []) : [];

  async function write(item: ListItem, fallback: string, action: () => Promise<void>) {
    setError(null);
    setNotice(null);
    setBusyId(item.id);
    try {
      await action();
    } catch (e) {
      reportError(e);
      setError(messageOf(e, fallback));
    } finally {
      setBusyId(null);
    }
  }

  const toggle = (item: ListItem) =>
    write(item, 'Could not update the item', async () => {
      const row = await setPurchased(item.id, !item.checked);
      // Restoring into an identical pending item folds this row away server-side.
      setData((current) => upsertById(row.id === item.id ? current : removeById(current, item.id), row));
      if (row.checked) {
        setStruck((ids) => new Set(ids).add(row.id));
        notifyItemEvent('item_purchased', row.id);
        if (canEdit && supportsExpiry(row) && asksForExpiry(categoryName(row.category_id))) setExpiryFor(row);
      }
    });

  function step(item: ListItem, delta: 1 | -1) {
    const result = stepQuantity(Number(item.quantity), delta);
    // Minus stops at 1; deleting is only through the trash button.
    if (result.kind === 'atMinimum') return;
    const { quantity } = result;
    void write(item, 'Could not change the quantity', async () => {
      const patch = { name: item.name, quantity, unit: item.unit, categoryId: item.category_id };
      await updateItem(item.id, patch, Number(item.quantity)).catch(async (e) => {
        await reload();
        throw e;
      });
      setData((current) => upsertById(current, { ...item, quantity, qty: String(quantity) }));
    });
  }

  function remove(item: ListItem) {
    setError(null);
    // KAN-54: the row leaves the screen at once and returns only if the server refuses.
    void deleteOptimistic({
      getItems: () => itemsRef.current,
      setItems: (next) => setData(() => next),
      id: item.id,
      remoteDelete: deleteItemRemote,
      onError: (message) => {
        setError(message);
        // The rollback restores an older snapshot; re-read to pick up later changes.
        void reload();
      },
    });
  }

  function added(row: ListItem) {
    if (!listId) return onListCreated?.();
    const twin = findPendingMatch(itemsRef.current, row.name, row.unit);
    setNotice(twin ? `Added to existing "${twin.name}" - now ${formatQuantity(row.quantity, row.unit)}` : null);
    if (row.list_id === listId) setData((current) => upsertById(current, row));
  }

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Other';
  const sections = groupByCategory(cartItems(items, filter, struck), categories);
  const filtering = Boolean(filter.text.trim()) || filter.status !== CART_FILTER.status || Boolean(filter.categoryId);

  const header = (
    <View style={styles.header}>
      {heading}
      <Text style={styles.count}>{purchasedCount(items)} purchased</Text>
      {canEdit ? <Button label="Add item" icon="add" disabled={offline} onPress={() => setAdding(true)} /> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <ErrorBanner error={error} />
      <ErrorBanner error={loadError} onRetry={() => void reload()} />
      <TextField label="Search items" value={filter.text} onChangeText={(text) => setFilter({ ...filter, text })} />
      <View style={styles.chips}>
        {STATUS_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} selected={filter.status === o.value} onPress={() => setFilter({ ...filter, status: o.value })} />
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

  const empty = loading ? (
    <Skeleton />
  ) : loadError && !data ? undefined : items.length > 0 && filtering ? (
    <EmptyState
      icon="search-outline"
      title="No items match"
      help="Try a different search or filter."
      actionLabel="Clear search"
      onAction={() => setFilter(CART_FILTER)}
    />
  ) : items.length > 0 ? (
    <EmptyState
      icon="checkmark-done-outline"
      title="Nothing left to buy"
      help="Bought items are under Purchased."
      actionLabel="Add item"
      onAction={() => setAdding(true)}
    />
  ) : (
    <EmptyState
      icon="cart-outline"
      title="Your list is empty"
      help="Add the first thing your household needs."
      actionLabel="Add item"
      onAction={() => setAdding(true)}
    />
  );

  return (
    <View style={styles.container}>
      <OfflineBanner onRetry={() => void reload()} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) => (
          <ItemRow
            item={item}
            category={categoryName(item.category_id)}
            canEdit={canEdit}
            disabled={offline || busyId === item.id}
            addedBy={personLabel(item.added_by, names)}
            purchasedBy={personLabel(item.purchased_by, names, 'A member')}
            purchasedWhen={formatWhen(item.purchased_at, timeZone)}
            onToggle={() => void toggle(item)}
            onStep={(delta) => step(item, delta)}
            onEdit={() => setEditing(item)}
            onDelete={() => setDeleting(item)}
          />
        )}
      />
      <AddProductSheet visible={adding} listId={listId} onClose={() => setAdding(false)} onAdded={added} />
      {editing ? (
        <EditItemSheet
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            // A bought item saved from here comes back as a new one: drop the crossed-out row.
            if (row.id !== editing.id) setStruck((ids) => new Set([...ids].filter((id) => id !== editing.id)));
            if (row.list_id === listId) setData((current) => upsertById(current, row));
          }}
          onFailed={() => void reload()}
        />
      ) : null}
      {expiryFor ? (
        <ExpirySheet item={expiryFor} onClose={() => setExpiryFor(null)} onSaved={(row) => setData((current) => upsertById(current, row))} />
      ) : null}
      <ConfirmSheet
        visible={deleting !== null}
        title="Delete item?"
        message={`Remove "${deleting?.name ?? ''}" from the list.`}
        confirmLabel="Delete"
        onConfirm={() => deleting && remove(deleting)}
        onClose={() => setDeleting(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, paddingBottom: spacing.xxl },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  count: { ...typography.caption, color: colors.textMuted },
  notice: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sectionHeader: { ...typography.section, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  separator: { height: spacing.sm },
});
