import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useScreenData } from '@/hooks/useScreenData';
import { formatWhen } from '@/lib/format';
import { groupHistory } from '@/lib/history';
import { formatQuantity } from '@/lib/itemMerge';
import { addItem, fetchProfileNames, messageOf, notifyItemEvent, personLabel } from '@/lib/items';
import { supabase } from '@/lib/supabase';
import { colors, radius, SCREEN_PADDING, spacing, typography } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

const HISTORY_LIMIT = 200;

/** Purchased items, newest first, grouped by date in the household time zone (AC20). */
export default function HistoryScreen() {
  const router = useRouter();
  const { household, error: householdError, refresh } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const timeZone = household?.timezone ?? 'UTC';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetcher = useCallback(async () => {
    const { data, error } = await supabase
      .from('list_items')
      .select('*, lists!inner(household_id)')
      .eq('lists.household_id', householdId as string)
      .eq('checked', true)
      .order('purchased_at', { ascending: false, nullsFirst: false })
      .limit(HISTORY_LIMIT);
    if (error) throw error;
    const rows = (data ?? []) as ListItem[];
    const names = await fetchProfileNames(rows.map((r) => r.purchased_by).filter((v): v is string => Boolean(v)));
    return { rows, names };
  }, [householdId]);
  const { data, error, reload } = useScreenData(householdId ? fetcher : null, 'Could not load history');

  async function addAgain(item: ListItem) {
    setBusyId(item.id);
    setNotice(null);
    setActionError(null);
    try {
      const row = await addItem({
        listId: item.list_id,
        name: item.name,
        quantity: Number(item.quantity),
        unit: item.unit,
        categoryId: item.category_id,
      });
      notifyItemEvent('item_added', row.id);
      setNotice(`Added "${row.name}" to the list`);
    } catch (e) {
      reportError(e);
      setActionError(messageOf(e, 'Could not add the item again'));
    } finally {
      setBusyId(null);
    }
  }

  const retry = () => void (householdId ? reload() : refresh());
  const sections = groupHistory(data?.rows ?? [], timeZone);

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={retry} />
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <ErrorBanner error={actionError} />
            <ErrorBanner error={error ?? householdError} onRetry={retry} />
          </View>
        }
        ListEmptyComponent={
          data ? (
            <EmptyState
              icon="time-outline"
              title="No purchases yet"
              help="Items you mark as purchased appear here."
              actionLabel="View Shopping List"
              onAction={() => router.push('/(app)/lists')}
            />
          ) : error || householdError ? undefined : (
            <Skeleton />
          )
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.body}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{formatQuantity(item.quantity, item.unit)}</Text>
              <Text style={styles.meta}>
                Purchased by {personLabel(item.purchased_by, data?.names ?? {}, 'A member')} ·{' '}
                {formatWhen(item.purchased_at ?? item.updated_at, timeZone)}
              </Text>
            </View>
            <Button
              label="Add again"
              variant="secondary"
              accessibilityLabel={`Add ${item.name} again`}
              busy={busyId === item.id}
              disabled={offline || busyId !== null}
              onPress={() => void addAgain(item)}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, paddingBottom: spacing.xxl, gap: spacing.sm },
  notice: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  sectionHeader: { ...typography.section, color: colors.text, marginTop: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  body: { flex: 1 },
  name: { ...typography.body, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
});
