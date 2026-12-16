import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ShoppingList } from '@/components/ShoppingList';
import { useNetwork } from '@/contexts/NetworkContext';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';
import { setDynamicTitle } from '@/lib/titleStore';

/** Neutral gray bar shown instead of any generic label until the list name loads (KAN-47). */
function TitleSkeleton() {
  return <View accessibilityLabel="Loading list name" style={styles.skeleton} />;
}

export default function ListDetailScreen() {
  const { id, name: nameParam } = useLocalSearchParams<{ id: string; name?: string }>();
  const listId = typeof id === 'string' ? id : '';
  const { reportError } = useNetwork();
  const [listName, setListName] = useState<string | null>(
    typeof nameParam === 'string' && nameParam.trim() ? nameParam.trim() : null,
  );

  useEffect(() => {
    if (!listId) return;
    void supabase
      .from('lists')
      .select('name')
      .eq('id', listId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) reportError(error);
        else if (data?.name) setListName(data.name);
      });
  }, [listId, reportError]);

  // The header and browser tab title follow the list name; cleared on leave so the next
  // list never flashes the previous (or a generic) title.
  useEffect(() => {
    setDynamicTitle(listName);
  }, [listName]);
  useEffect(() => () => setDynamicTitle(null), []);

  return (
    <>
      <Stack.Screen
        options={{
          title: listName ?? '',
          headerTitle: listName ? undefined : () => <TitleSkeleton />,
        }}
      />
      <ShoppingList listId={listId || null} />
    </>
  );
}

const styles = StyleSheet.create({
  skeleton: { height: spacing.xl, width: 120, borderRadius: radius.input, backgroundColor: colors.border },
});
