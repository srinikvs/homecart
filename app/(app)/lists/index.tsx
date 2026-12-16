import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { ShoppingList } from '@/components/ShoppingList';
import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Sheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useScreenData } from '@/hooks/useScreenData';
import { createList, DEFAULT_LIST_NAME, fetchLists } from '@/lib/data';
import { messageOf } from '@/lib/items';
import { can } from '@/lib/roles';
import { pickList } from '@/lib/shopping';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';

/** Shopping tab: the household's shared list, with a picker when there are several. */
export default function ShoppingScreen() {
  const { household, role, error: householdError, refresh } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const fetcher = useCallback(() => fetchLists(householdId as string), [householdId]);
  const { data: lists, error, loading, reload } = useScreenData(householdId ? fetcher : null, 'Could not load your lists');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  async function create() {
    if (!householdId || !can(role, 'createList')) return;
    setBusy(true);
    setCreateError(null);
    try {
      const list = await createList(householdId, name);
      await reload();
      setSelectedId(list.id);
      setName('');
      setCreating(false);
    } catch (e) {
      reportError(e);
      setCreateError(messageOf(e, 'Could not create the list'));
    } finally {
      setBusy(false);
    }
  }

  if (!lists) {
    const retry = () => void (householdId ? reload() : refresh());
    return (
      <View style={styles.pending}>
        <OfflineBanner onRetry={retry} />
        {loading && !householdError ? (
          <Skeleton />
        ) : (
          <EmptyState
            icon="cloud-offline-outline"
            title="List unavailable"
            help={error ?? householdError ?? 'Could not load your lists'}
            actionLabel="Retry"
            onAction={retry}
          />
        )}
      </View>
    );
  }

  const list = pickList(lists, selectedId);
  const heading = (
    <View style={styles.heading}>
      <Text style={styles.title}>{list?.name ?? DEFAULT_LIST_NAME}</Text>
      <ErrorBanner error={error} onRetry={() => void reload()} />
      <View style={styles.picker}>
        {lists.length > 1
          ? lists.map((l) => <Chip key={l.id} label={l.name} selected={l.id === list?.id} onPress={() => setSelectedId(l.id)} />)
          : null}
        {can(role, 'createList') ? <Button label="New list" variant="text" disabled={offline} onPress={() => setCreating(true)} /> : null}
      </View>
    </View>
  );

  return (
    <>
      <ShoppingList key={list?.id ?? 'none'} listId={list?.id ?? null} heading={heading} onListCreated={() => void reload()} />
      <Sheet visible={creating} title="New list" onClose={() => setCreating(false)}>
        <TextField label="List name" value={name} onChangeText={setName} />
        {createError ? <ErrorText>{createError}</ErrorText> : null}
        <Button label="Create list" busy={busy} disabled={offline} onPress={() => void create()} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pending: { flex: 1, padding: SCREEN_PADDING, backgroundColor: colors.background },
  heading: { gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  picker: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
});
