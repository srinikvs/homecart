import { useLocalSearchParams } from 'expo-router';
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
import { supabase } from '@/lib/supabase';
import type { ListItem } from '@/lib/types';

export default function ListDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listId = typeof id === 'string' ? id : '';
  const [items, setItems] = useState<ListItem[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!listId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('list_items')
        .select('*')
        .eq('list_id', listId)
        .order('created_at', { ascending: true });
      if (fetchError) throw fetchError;
      setItems(data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load items');
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!listId) return;
      setLoading(true);
      setError(null);
      try {
        const { data, error: fetchError } = await supabase
          .from('list_items')
          .select('*')
          .eq('list_id', listId)
          .order('created_at', { ascending: true });
        if (cancelled) return;
        if (fetchError) throw fetchError;
        setItems(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load items');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [listId]);

  useEffect(() => {
    if (!listId) return;

    const channel = supabase
      .channel(`list_items:${listId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'list_items',
          filter: `list_id=eq.${listId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [listId, load]);

  async function addItem() {
    const trimmed = name.trim();
    if (!trimmed || !listId) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error: insertError } = await supabase.from('list_items').insert({
      list_id: listId,
      name: trimmed,
      qty: qty.trim() || '1',
      added_by: user?.id ?? null,
    });

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setName('');
    setQty('1');
    await load();
  }

  async function toggleChecked(item: ListItem) {
    const { error: updateError } = await supabase
      .from('list_items')
      .update({ checked: !item.checked })
      .eq('id', item.id);
    if (updateError) setError(updateError.message);
  }

  async function deleteItem(itemId: string) {
    const { error: deleteError } = await supabase.from('list_items').delete().eq('id', itemId);
    if (deleteError) setError(deleteError.message);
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
      <View style={styles.form}>
        <TextInput
          placeholder="Item name"
          style={[styles.input, { flex: 2 }]}
          value={name}
          onChangeText={setName}
        />
        <TextInput placeholder="Qty" style={[styles.input, { flex: 1 }]} value={qty} onChangeText={setQty} />
        <Pressable style={styles.addButton} onPress={addItem}>
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>

      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 8 }}
        ListEmptyComponent={<Text style={styles.empty}>No items yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable style={styles.checkbox} onPress={() => void toggleChecked(item)}>
              <Text>{item.checked ? '☑' : '☐'}</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, item.checked && styles.itemChecked]}>{item.name}</Text>
              <Text style={styles.itemQty}>Qty: {item.qty}</Text>
            </View>
            <Pressable onPress={() => void deleteItem(item.id)}>
              <Text style={styles.delete}>Delete</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f6f8' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  form: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#d0d7de',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  addButton: {
    justifyContent: 'center',
    backgroundColor: '#0b6e4f',
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  addButtonText: { color: '#fff', fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
  },
  checkbox: { padding: 4 },
  itemName: { fontSize: 16, fontWeight: '600' },
  itemChecked: { textDecorationLine: 'line-through', color: '#777' },
  itemQty: { color: '#666', fontSize: 13 },
  delete: { color: '#b42318' },
  empty: { textAlign: 'center', color: '#666', marginTop: 24 },
  error: { marginBottom: 8 },
});