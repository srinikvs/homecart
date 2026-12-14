import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useHousehold } from '@/contexts/HouseholdContext';
import { getInviteCode } from '@/lib/household';
import { supabase } from '@/lib/supabase';
import { can } from '@/lib/roles';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import type { ShoppingList } from '@/lib/types';

export default function ListsScreen() {
  const router = useRouter();
  const { household, role, loading: householdLoading } = useHousehold();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const householdId = household?.id ?? null;
  // KAN-53: the invite code is admin-only. Members never fetch or render it.
  const showInvite = can(role, 'viewInviteCode');

  const load = useCallback(async () => {
    if (!householdId) return;
    setError(null);
    try {
      const { data, error: listsError } = await supabase
        .from('lists')
        .select('*')
        .eq('household_id', householdId)
        .order('created_at', { ascending: true });
      if (listsError) throw listsError;
      setLists(data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load lists');
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    if (householdLoading) return;
    if (!householdId) {
      router.replace('/(app)/household');
      return;
    }
    void (async () => {
      await load();
    })();
  }, [householdLoading, householdId, load, router]);

  useEffect(() => {
    // Members never fetch the code; the banner below also requires showInvite.
    if (!householdId || !showInvite) return;
    getInviteCode(householdId)
      .then(setInviteCode)
      .catch(() => setInviteCode(null));
  }, [householdId, showInvite]);

  async function createList() {
    if (!householdId || !can(role, 'createList')) return;
    const name = newListName.trim();
    if (!name) return;

    setBusy(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('lists').insert({ household_id: householdId, name });
      if (insertError) throw insertError;
      setNewListName('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create list');
    } finally {
      setBusy(false);
    }
  }

  if (householdLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {showInvite && inviteCode ? (
        <View style={styles.inviteBanner}>
          <Text style={styles.inviteLabel}>Invite code (admin only)</Text>
          <Text selectable style={styles.inviteCode}>
            {inviteCode}
          </Text>
        </View>
      ) : null}

      <View style={styles.row}>
        <TextInput
          accessibilityLabel="New list name"
          placeholder="New list name"
          style={[styles.input, { flex: 1 }]}
          value={newListName}
          onChangeText={setNewListName}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[styles.addButton, busy && styles.buttonDisabled]}
          onPress={createList}
        >
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>

      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}

      <FlatList
        data={lists}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
        ListEmptyComponent={<Text style={styles.empty}>No lists yet. Add your first list above.</Text>}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            style={styles.listCard}
            onPress={() => router.push({ pathname: '/(app)/lists/[id]', params: { id: item.id, name: item.name } })}
          >
            <Text style={styles.listName}>{item.name}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.primaryLight },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  inviteBanner: { backgroundColor: colors.white, borderRadius: 10, padding: 12, marginBottom: 12 },
  inviteLabel: { fontSize: 13, color: colors.textMuted },
  inviteCode: { fontSize: 20, fontWeight: '700', letterSpacing: 1, color: colors.text },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    fontSize: 16,
    color: colors.text,
  },
  addButton: {
    minHeight: TOUCH_TARGET,
    minWidth: 72,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
  },
  addButtonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  buttonDisabled: { opacity: 0.7 },
  listCard: {
    minHeight: TOUCH_TARGET + 8,
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
  },
  listName: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
  error: { marginVertical: 8 },
});
