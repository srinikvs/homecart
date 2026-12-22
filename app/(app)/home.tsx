import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddProductSheet } from '@/components/AddProductSheet';
import { EditItemSheet } from '@/components/EditItemSheet';
import { ExpirySheet } from '@/components/ExpirySheet';
import { HomeItemRow } from '@/components/HomeItemRow';
import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card, StatCard } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useScreenData } from '@/hooks/useScreenData';
import { useTableChanges } from '@/hooks/useTableChanges';
import { fetchPendingSummary } from '@/lib/data';
import { formatWhen } from '@/lib/format';
import { greetingFor, recentPending, splitUpcoming } from '@/lib/home';
import { formatQuantity } from '@/lib/itemMerge';
import { fetchProfileNames, messageOf, notifyItemEvent, personLabel, setPurchased } from '@/lib/items';
import { fetchReminders } from '@/lib/reminderStore';
import { can } from '@/lib/roles';
import { addDays, asksForExpiry, expiryLabel, EXPIRY_WINDOW_DAYS, supportsExpiry } from '@/lib/shelf';
import { fetchExpiring, markUsedUp } from '@/lib/shelfData';
import { colors, CARD_GAP, SCREEN_PADDING, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import { todayInZone } from '@/lib/reminderRows';
import type { ListItem, ReminderRow } from '@/lib/types';

const RECENT_LIMIT = 5;

export default function HomeScreen() {
  const router = useRouter();
  const { household, role, categories, error: householdError, refresh } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const { timeZone } = useUserTimeZone();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ListItem | null>(null);
  const [expiryFor, setExpiryFor] = useState<ListItem | null>(null);
  /** Struck off during this visit: kept on screen, crossed out, so it can be undone. */
  const [struck, setStruck] = useState<ListItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const canEdit = can(role, 'editItems');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const expiringTop = useRef(0);
  const today = todayInZone(new Date(), timeZone);

  useFocusEffect(useCallback(() => () => setStruck([]), []));

  const fetcher = useCallback(async () => {
    const [pending, reminders, expiring] = await Promise.all([
      fetchPendingSummary(householdId as string, RECENT_LIMIT),
      fetchReminders(householdId as string),
      fetchExpiring(householdId as string, addDays(today, EXPIRY_WINDOW_DAYS)),
    ]);
    const names = await fetchProfileNames(pending.latest.map((i) => i.added_by).filter((v): v is string => Boolean(v)));
    return { pending, reminders, expiring, names };
  }, [householdId, today]);
  const { data, error, reload } = useScreenData(householdId ? fetcher : null, 'Could not load your home screen');

  const changed = useCallback(() => void reload(), [reload]);
  useTableChanges('list_items', changed);
  useTableChanges('reminders', changed);
  // Also re-checks membership: household_members may not be published either.
  const poll = useCallback(() => {
    void reload();
    void refresh();
  }, [reload, refresh]);
  useLiveRefresh(poll);

  const retry = () => void (householdId ? reload() : refresh());
  const upcoming = splitUpcoming(data?.reminders ?? []);
  const enabledCount = upcoming.weekly.length + upcoming.monthly.length + upcoming.custom.length;
  const struckIds = new Set(struck.map((i) => i.id));
  const recent = [...recentPending(data?.pending.latest ?? [], RECENT_LIMIT).filter((i) => !struckIds.has(i.id)), ...struck].sort(
    (a, b) => b.created_at.localeCompare(a.created_at),
  );
  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Other';

  async function write(item: ListItem, fallback: string, action: () => Promise<void>) {
    setActionError(null);
    setBusyId(item.id);
    try {
      await action();
    } catch (e) {
      reportError(e);
      setActionError(messageOf(e, fallback));
    } finally {
      setBusyId(null);
    }
  }

  const toggle = (item: ListItem) =>
    write(item, 'Could not update the item', async () => {
      const row = await setPurchased(item.id, !item.checked);
      if (row.checked) {
        setStruck((rows) => [...rows.filter((r) => r.id !== row.id), row]);
        notifyItemEvent('item_purchased', row.id);
        if (canEdit && supportsExpiry(row) && asksForExpiry(categoryName(row.category_id))) setExpiryFor(row);
        await reload();
      } else {
        await reload();
        setStruck((rows) => rows.filter((r) => r.id !== item.id));
      }
    });

  const finishItem = (item: ListItem) =>
    write(item, 'Could not update the item', async () => {
      await markUsedUp(item.id);
      await reload();
    });

  const openReminder = (id: string) => router.push({ pathname: '/(app)/reminders/edit', params: { id } }, { withAnchor: true });
  const openShopping = () => router.push('/(app)/lists');

  const reminderGroup = (title: string, rows: ReminderRow[]) =>
    rows.length === 0 ? null : (
      <View style={styles.group}>
        <Text style={styles.groupTitle}>{title}</Text>
        {rows.map((r) => (
          <Pressable key={r.id} accessibilityRole="button" style={styles.row} onPress={() => openReminder(r.id)}>
            <Text style={styles.body}>{r.product_name}</Text>
            <Text style={styles.meta}>
              {r.frequency === 'custom' ? `Every ${r.interval_days} days · ` : ''}
              {formatWhen(r.next_run, timeZone)}
            </Text>
          </Pressable>
        ))}
      </View>
    );

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={retry} />
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.greeting}>{greetingFor(new Date(), timeZone)}</Text>
          <Text style={styles.meta}>{household?.name ?? ''}</Text>
        </View>
        <ErrorBanner error={error ?? householdError} onRetry={retry} />
        <ErrorBanner error={actionError} />

        {!data ? (
          error || householdError ? null : (
            <Skeleton />
          )
        ) : (
          <>
            <View style={styles.stats}>
              <StatCard label="To buy" value={data.pending.count} onPress={openShopping} />
              <StatCard label="Reminders" value={enabledCount} onPress={() => router.push('/(app)/reminders')} />
              {data.expiring ? (
                <StatCard label="Expiring" value={data.expiring.length} onPress={() => scroll.current?.scrollTo({ y: expiringTop.current })} />
              ) : null}
            </View>

            <Card title="Recently added by family">
              {recent.length === 0 ? (
                <EmptyState
                  icon="cart-outline"
                  title="Nothing to buy yet"
                  help="Items your family adds show up here."
                  actionLabel="Add item"
                  onAction={() => setAdding(true)}
                />
              ) : (
                recent.map((item) => (
                  <HomeItemRow
                    key={item.id}
                    name={item.name}
                    detail={`${formatQuantity(item.quantity, item.unit)} · Added by ${personLabel(item.added_by, data.names)}`}
                    purchased={item.checked}
                    canEdit={canEdit}
                    disabled={offline || busyId === item.id}
                    onToggle={() => void toggle(item)}
                    onEdit={() => setEditing(item)}
                  />
                ))
              )}
            </Card>

            {data.expiring ? (
              <View onLayout={(e) => (expiringTop.current = e.nativeEvent.layout.y)}>
                <Card title="Expiring soon">
                  {data.expiring.length === 0 ? (
                    <Text style={styles.meta}>Nothing expires in the next {EXPIRY_WINDOW_DAYS} days.</Text>
                  ) : (
                    data.expiring.map((item) => (
                      <View key={item.id} style={styles.expiring}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${item.name}`}
                          disabled={!canEdit || offline}
                          style={[styles.row, styles.grow]}
                          onPress={() => setEditing(item)}
                        >
                          <Text style={styles.body}>{item.name}</Text>
                          <Text style={styles.meta}>{expiryLabel(item.expires_on as string, today)}</Text>
                        </Pressable>
                        {canEdit ? (
                          <Button
                            label="Used up"
                            variant="text"
                            accessibilityLabel={`${item.name} is used up`}
                            disabled={offline || busyId === item.id}
                            onPress={() => void finishItem(item)}
                          />
                        ) : null}
                      </View>
                    ))
                  )}
                </Card>
              </View>
            ) : null}
          </>
        )}

        <Button label="Quick Add Item" icon="add" disabled={offline} onPress={() => setAdding(true)} />
        <Button label="View Cart" variant="secondary" onPress={openShopping} />
        {can(role, 'viewInviteCode') ? (
          <Button label="Invite family" variant="secondary" icon="person-add-outline" onPress={() => router.navigate('/(app)/family')} />
        ) : null}

        {data ? (
          <Card title="Upcoming reminders">
            {enabledCount === 0 ? (
              <EmptyState
                icon="alarm-outline"
                title="No reminders yet"
                help="Set a schedule so you never run out."
                actionLabel="Add reminder"
                onAction={() => router.push('/(app)/reminders/edit', { withAnchor: true })}
              />
            ) : (
              <>
                {reminderGroup('Weekly', upcoming.weekly)}
                {reminderGroup('Monthly', upcoming.monthly)}
                {reminderGroup('Custom', upcoming.custom)}
              </>
            )}
          </Card>
        ) : null}
      </ScrollView>
      <AddProductSheet visible={adding} listId={null} onClose={() => setAdding(false)} onAdded={() => void reload()} />
      {editing ? (
        <EditItemSheet
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            // A bought item saved from here comes back as a new one: drop the crossed-out row.
            setStruck((rows) => (row.id === editing.id ? rows.map((r) => (r.id === row.id ? row : r)) : rows.filter((r) => r.id !== editing.id)));
            void reload();
          }}
          onFailed={() => void reload()}
        />
      ) : null}
      {expiryFor ? <ExpirySheet item={expiryFor} onClose={() => setExpiryFor(null)} onSaved={() => void reload()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, gap: CARD_GAP, paddingBottom: spacing.xxl },
  greeting: { ...typography.display, color: colors.text },
  stats: { flexDirection: 'row', gap: CARD_GAP },
  expiring: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  group: { gap: spacing.xs },
  groupTitle: { ...typography.caption, fontWeight: '600', color: colors.textMuted },
  row: { minHeight: TOUCH_TARGET, justifyContent: 'center' },
  body: { ...typography.body, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
});
