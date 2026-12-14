import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useAuth } from '@/contexts/AuthContext';
import { getMyHousehold } from '@/lib/household';
import { supabase } from '@/lib/supabase';
import type { Household, ShoppingList } from '@/lib/types';

export default function ListsScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [household, setHousehold] = useState<Household | null>(null);
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [newListName, setNewListName] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const h = await getMyHousehold();
      if (!h) {
        router.replace('/(app)/household');
        return;
      }
      setHousehold(h);

      const { data, error: listsError } = await supabase
        .from('lists')
        .select('*')
        .eq('household_id', h.id)
        .order('created_at', { ascending: true });

      if (listsError) throw listsError;
      setLists(data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load lists');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await load();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function createList() {
    if (!household) return;
    const name = newListName.trim();
    if (!name) return;

    setBusy(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('lists').insert({
        household_id: household.id,
        name,
      });
      if (insertError) throw insertError;
      setNewListName('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create list');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {household ? (
        <View style={styles.inviteBanner}>
          <Text style={styles.inviteLabel}>Invite code</Text>
          <Text style={styles.inviteCode}>{household.invite_code}</Text>
        </View>
      ) : null}

      <View style={styles.row}>
        <TextInput
          placeholder="New list name"
          style={[styles.input, { flex: 1 }]}
          value={newListName}
          onChangeText={setNewListName}
        />
        <Pressable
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
            style={styles.listCard}
            onPress={() => router.push(`/(app)/lists/${item.id}`)}
          >
            <Text style={styles.listName}>{item.name}</Text>
          </Pressable>
        )}
      />

      <Pressable style={styles.signOut} onPress={() => void signOut()}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f6f8' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  inviteBanner: {
    backgroundColor: '#e8f5ef',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  inviteLabel: { fontSize: 12, color: '#555' },
  inviteCode: { fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: '#d0d7de',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  addButton: {
    backgroundColor: '#0b6e4f',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  addButtonText: { color: '#fff', fontWeight: '600' },
  buttonDisabled: { opacity: 0.7 },
  listCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
  },
  listName: { fontSize: 17, fontWeight: '600' },
  empty: { color: '#666', textAlign: 'center', marginTop: 24 },
  error: { marginVertical: 8 },
  signOut: { alignItems: 'center', paddingVertical: 16 },
  signOutText: { color: '#555' },
});