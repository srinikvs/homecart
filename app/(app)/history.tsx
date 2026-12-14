import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useHousehold } from '@/contexts/HouseholdContext';
import { formatWhen } from '@/lib/format';
import { formatQuantity } from '@/lib/itemMerge';
import { fetchProfileNames, messageOf, personLabel } from '@/lib/items';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { ListItem } from '@/lib/types';

const HISTORY_LIMIT = 200;

type HistoryRow = ListItem & { lists: { name: string } | null };

/** AC17: previously purchased items - product, quantity, who bought it, and when. */
export default function HistoryScreen() {
  const { household, loading: householdLoading } = useHousehold();
  const timeZone = household?.timezone ?? 'UTC';
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      // RLS limits this to lists in the caller's household.
      const { data, error: fetchError } = await supabase
        .from('list_items')
        .select('*, lists(name)')
        .eq('checked', true)
        .order('purchased_at', { ascending: false, nullsFirst: false })
        .limit(HISTORY_LIMIT);
      if (fetchError) throw fetchError;
      const history = (data ?? []) as HistoryRow[];
      setRows(history);
      setNames(await fetchProfileNames(history.map((r) => r.purchased_by).filter((v): v is string => Boolean(v))));
      setError(null);
    } catch (e) {
      setError(messageOf(e, 'Failed to load history'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (householdLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ gap: 8, paddingBottom: 32 }}
        ListEmptyComponent={<Text style={styles.empty}>Nothing purchased yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.detail}>{formatQuantity(item.quantity, item.unit)}</Text>
              <Text style={styles.detail}>Purchased by {personLabel(item.purchased_by, names, 'A member')}</Text>
            </View>
            <View style={styles.right}>
              <Text style={styles.when}>{formatWhen(item.purchased_at ?? item.updated_at, timeZone)}</Text>
              {item.lists?.name ? <Text style={styles.detail}>{item.lists.name}</Text> : null}
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.primaryLight },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  error: { marginBottom: 8 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.white, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  right: { alignItems: 'flex-end' },
  when: { fontSize: 14, fontWeight: '600', color: colors.primary },
});
