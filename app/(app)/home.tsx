import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddProductSheet } from '@/components/AddProductSheet';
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
import { fetchProfileNames, personLabel } from '@/lib/items';
import { fetchReminders } from '@/lib/reminderStore';
import { colors, CARD_GAP, SCREEN_PADDING, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import type { ReminderRow } from '@/lib/types';

const RECENT_LIMIT = 5;

export default function HomeScreen() {
  const router = useRouter();
  const { household, error: householdError, refresh } = useHousehold();
  const { offline } = useNetwork();
  const householdId = household?.id ?? null;
  const { timeZone } = useUserTimeZone();
  const [adding, setAdding] = useState(false);

  const fetcher = useCallback(async () => {
    const [pending, reminders] = await Promise.all([
      fetchPendingSummary(householdId as string, RECENT_LIMIT),
      fetchReminders(householdId as string),
    ]);
    const names = await fetchProfileNames(pending.latest.map((i) => i.added_by).filter((v): v is string => Boolean(v)));
    return { pending, reminders, names };
  }, [householdId]);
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
  const recent = recentPending(data?.pending.latest ?? [], RECENT_LIMIT);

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
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.greeting}>{greetingFor(new Date(), timeZone)}</Text>
          <Text style={styles.meta}>{household?.name ?? ''}</Text>
        </View>
        <ErrorBanner error={error ?? householdError} onRetry={retry} />

        {!data ? (
          error || householdError ? null : (
            <Skeleton />
          )
        ) : (
          <>
            <View style={styles.stats}>
              <StatCard label="To buy" value={data.pending.count} onPress={openShopping} />
              <StatCard label="Reminders" value={enabledCount} onPress={() => router.push('/(app)/reminders')} />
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
                  <View key={item.id} style={styles.row}>
                    <Text style={styles.body}>{item.name}</Text>
                    <Text style={styles.meta}>
                      {formatQuantity(item.quantity, item.unit)} · Added by {personLabel(item.added_by, data.names)}
                    </Text>
                  </View>
                ))
              )}
            </Card>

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
          </>
        )}

        <Button label="Quick Add Item" icon="add" disabled={offline} onPress={() => setAdding(true)} />
        <Button label="View Shopping List" variant="secondary" onPress={openShopping} />
      </ScrollView>
      <AddProductSheet visible={adding} listId={null} onClose={() => setAdding(false)} onAdded={() => void reload()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, gap: CARD_GAP, paddingBottom: spacing.xxl },
  greeting: { ...typography.display, color: colors.text },
  stats: { flexDirection: 'row', gap: CARD_GAP },
  group: { gap: spacing.xs },
  groupTitle: { ...typography.caption, fontWeight: '600', color: colors.textMuted },
  row: { minHeight: TOUCH_TARGET, justifyContent: 'center' },
  body: { ...typography.body, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
});
