import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, SectionList, StyleSheet, Text, View } from 'react-native';

import { ReminderCard } from '@/components/ReminderCard';
import { Banner, ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmSheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useScreenData } from '@/hooks/useScreenData';
import { useTableChanges } from '@/hooks/useTableChanges';
import { messageOf } from '@/lib/items';
import { getPushPermission } from '@/lib/pushNotifications';
import { nextRunOnEnable, nextRunOnSkip, nextRunOnSnooze, scheduleFromRow } from '@/lib/reminderRows';
import { deleteReminder, fetchReminders, patchReminder } from '@/lib/reminderStore';
import { rowInZone } from '@/lib/scheduleZone';
import { colors, SCREEN_PADDING, spacing, typography } from '@/lib/theme';
import { zoneLabel } from '@/lib/timeZone';
import type { ReminderRow } from '@/lib/types';

export default function RemindersScreen() {
  const router = useRouter();
  const { household, error: householdError, refresh } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const { timeZone } = useUserTimeZone();
  // Stored schedules are on the household's clock; they are shown on the user's.
  const householdZone = household?.timezone ?? 'UTC';
  const zone = zoneLabel(timeZone);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<ReminderRow | null>(null);
  const [pushDenied, setPushDenied] = useState(false);

  const fetcher = useCallback(() => fetchReminders(householdId as string), [householdId]);
  const { data, error, reload } = useScreenData(householdId ? fetcher : null, 'Could not load reminders');
  const changed = useCallback(() => void reload(), [reload]);
  useTableChanges('reminders', changed);
  // Also re-checks membership: household_members may not be published either.
  const poll = useCallback(() => {
    void reload();
    void refresh();
  }, [reload, refresh]);
  useLiveRefresh(poll);

  useFocusEffect(
    useCallback(() => {
      void getPushPermission().then((permission) => setPushDenied(permission === 'denied'));
    }, []),
  );

  async function run(action: () => Promise<void>) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (e) {
      reportError(e);
      setActionError(messageOf(e, 'Could not update the reminder'));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (r: ReminderRow, enabled: boolean) =>
    run(() =>
      patchReminder(r.id, {
        enabled,
        // Re-enabling recomputes the next run so it never fires for a stale past occurrence.
        ...(enabled ? { next_run: nextRunOnEnable(scheduleFromRow(r, householdZone), new Date()) } : {}),
      }),
    );
  const snooze = (r: ReminderRow, minutes: number) =>
    run(() => patchReminder(r.id, { next_run: nextRunOnSnooze(new Date(), minutes) }));
  const skip = (r: ReminderRow) =>
    run(() => patchReminder(r.id, { next_run: nextRunOnSkip(scheduleFromRow(r, householdZone), r.next_run, new Date()) }));

  const retry = () => void (householdId ? reload() : refresh());
  const add = () => router.push('/(app)/reminders/edit');
  const sections = [
    { title: 'Enabled', data: (data ?? []).filter((r) => r.enabled) },
    { title: 'Disabled', data: (data ?? []).filter((r) => !r.enabled) },
  ].filter((s) => s.data.length > 0);

  const header = (
    <View style={styles.header}>
      <Button label="Add reminder" icon="add" disabled={offline} onPress={add} />
      {pushDenied ? (
        <Banner message="Notifications are off on this phone" actionLabel="Open settings" onAction={() => void Linking.openSettings()} />
      ) : null}
      {zone ? <Text style={styles.meta}>Times shown in {zone}</Text> : null}
      <ErrorBanner error={actionError} />
      <ErrorBanner error={error ?? householdError} onRetry={retry} />
    </View>
  );

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={retry} />
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        ListEmptyComponent={
          data ? (
            <EmptyState
              icon="alarm-outline"
              title="No reminders yet."
              help="Add one so you never run out."
              actionLabel="Add reminder"
              onAction={add}
            />
          ) : error || householdError ? undefined : (
            <Skeleton />
          )
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item: r }) => (
          <ReminderCard
            reminder={rowInZone(r, householdZone, timeZone, new Date())}
            timeZone={timeZone}
            disabled={offline || busy}
            onOpen={() => router.push({ pathname: '/(app)/reminders/edit', params: { id: r.id } })}
            onToggle={(enabled) => void toggle(r, enabled)}
            onSnooze={(minutes) => void snooze(r, minutes)}
            onSkip={() => void skip(r)}
            onDelete={() => setDeleting(r)}
          />
        )}
      />
      <ConfirmSheet
        visible={deleting !== null}
        title="Delete reminder?"
        message={`Stop reminding about "${deleting?.product_name ?? ''}".`}
        confirmLabel="Delete"
        onConfirm={() => deleting && void run(() => deleteReminder(deleting.id))}
        onClose={() => setDeleting(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, paddingBottom: spacing.xxl, gap: spacing.sm },
  header: { gap: spacing.sm },
  meta: { ...typography.caption, color: colors.textMuted },
  sectionHeader: { ...typography.section, color: colors.text, marginTop: spacing.md },
});
