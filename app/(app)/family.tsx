import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { InviteCard } from '@/components/InviteCard';
import { NotificationSettings } from '@/components/NotificationSettings';
import { TimeZonePicker } from '@/components/TimeZonePicker';
import { Avatar } from '@/components/ui/Avatar';
import { ErrorBanner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmSheet } from '@/components/ui/Sheet';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { useUserTimeZone } from '@/contexts/TimeZoneContext';
import { useScreenData } from '@/hooks/useScreenData';
import { fetchMembers } from '@/lib/data';
import { updateHouseholdTimezone } from '@/lib/household';
import { fetchProfileNames, messageOf } from '@/lib/items';
import { OWNER_ONLY_MESSAGE } from '@/lib/messages';
import { isValidTimeZone } from '@/lib/reminders';
import { can, type Capability } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { CARD_GAP, colors, SCREEN_PADDING, spacing, TOUCH_TARGET, typography } from '@/lib/theme';
import { householdZoneLabel, normalizeTimeZone } from '@/lib/timeZone';
import type { HouseholdMember } from '@/lib/types';

type Confirm = { kind: 'remove'; member: HouseholdMember; name: string } | { kind: 'delete' };

/** Household, members, invites (admin), notifications and account. */
export default function FamilyScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { household, role, error: householdError, refresh, expectLeave } = useHousehold();
  const { offline, reportError } = useNetwork();
  const householdId = household?.id ?? null;
  const userId = user?.id ?? '';
  const { timeZone, save: saveTimeZone } = useUserTimeZone();

  const fetcher = useCallback(async () => {
    const members = await fetchMembers(householdId as string);
    const names = await fetchProfileNames(members.map((m) => m.user_id));
    return { members, names };
  }, [householdId]);
  const { data, error, reload } = useScreenData(householdId ? fetcher : null, 'Could not load your family');

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [zoneDraft, setZoneDraft] = useState<string | null>(null);
  const [myZoneDraft, setMyZoneDraft] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, done?: string) {
    setActionError(null);
    setMessage(null);
    setBusy(true);
    try {
      await action();
      if (done) setMessage(done);
    } catch (e) {
      reportError(e);
      setActionError(messageOf(e, 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  }

  /** RLS enforces the same rule; this gives the plain-words answer up front. */
  function ownerOnly(capability: Capability, action: () => Promise<void>, done?: string) {
    if (!can(role, capability)) return setActionError(OWNER_ONLY_MESSAGE);
    void run(action, done);
  }

  const saveName = () =>
    run(async () => {
      const name = (nameDraft ?? '').trim();
      if (!name) return setActionError('Enter a display name');
      const { error: saveError } = await supabase.from('profiles').update({ display_name: name }).eq('id', userId);
      if (saveError) throw saveError;
      setNameDraft(null);
      await reload();
      setMessage('Display name saved');
    });

  const saveMyZone = () =>
    run(async () => {
      const zone = normalizeTimeZone(myZoneDraft);
      if (!zone) return setActionError('Unknown time zone (use e.g. America/Chicago)');
      if (!(await saveTimeZone(zone))) {
        return setActionError("Saving your time zone is not available yet. This device's time zone is used.");
      }
      setMyZoneDraft(null);
      setMessage('Your time zone is saved');
    });

  const saveZone = () =>
    ownerOnly('editHouseholdSettings', async () => {
      const zone = (zoneDraft ?? '').trim();
      if (!householdId) return;
      if (!isValidTimeZone(zone)) return setActionError('Unknown time zone');
      await updateHouseholdTimezone(householdId, zone);
      await refresh();
      setZoneDraft(null);
      setMessage('Household time zone saved. Repeating reminders follow it after their next run; check their times.');
    });

  const removeMember = (member: HouseholdMember) =>
    ownerOnly(
      'removeMembers',
      async () => {
        // RLS makes a refused delete affect zero rows rather than raise.
        const { data: removed, error: removeError } = await supabase.from('household_members').delete().eq('id', member.id).select('id');
        if (removeError) throw removeError;
        if (!removed?.length) return setActionError(OWNER_ONLY_MESSAGE);
        await reload();
      },
      'Member removed',
    );

  const deleteHousehold = () =>
    ownerOnly('deleteHousehold', async () => {
      expectLeave();
      const { data: deleted, error: deleteError } = await supabase.from('households').delete().eq('id', householdId as string).select('id');
      if (deleteError) throw deleteError;
      if (!deleted?.length) return setActionError(OWNER_ONLY_MESSAGE);
      // With no household left, the root guard moves to onboarding.
      await refresh();
    });

  const retry = () => void (householdId ? reload() : refresh());
  const myName = data?.names[userId] ?? '';

  return (
    <View style={styles.screen}>
      <OfflineBanner onRetry={retry} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ErrorBanner error={actionError} />
        <ErrorBanner error={error ?? householdError} onRetry={retry} />
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {/* Members never see the invite code or link; the database also refuses them. */}
        {household && can(role, 'viewInviteCode') ? (
          <InviteCard householdId={household.id} householdName={household.name} canGenerate={can(role, 'generateInvite')} />
        ) : null}
        <Button label="History" icon="time-outline" variant="secondary" onPress={() => router.navigate('/(app)/history')} />

        {!household || !data ? (
          error || householdError ? null : (
            <Skeleton />
          )
        ) : (
          <>
            <Card title={household.name}>
              <Text style={styles.meta}>Household time zone: {householdZoneLabel(household.timezone)}</Text>
              <Text style={styles.meta}>Reminders repeat on this clock. Times are shown in your own time zone.</Text>
              {can(role, 'editHouseholdSettings') ? (
                <>
                  <TimeZonePicker label="Household time zone" value={zoneDraft ?? household.timezone} onChange={setZoneDraft} />
                  <Button label="Save time zone" variant="secondary" busy={busy} disabled={offline || zoneDraft === null} onPress={saveZone} />
                </>
              ) : null}
            </Card>

            <Card title="Members">
              {data.members.length === 0 ? (
                <EmptyState icon="people-outline" title="No members to show" help="Reload to see your family." actionLabel="Retry" onAction={retry} />
              ) : (
                data.members.map((m) => {
                  const name = data.names[m.user_id] ?? 'Member';
                  return (
                    <View key={m.id} style={styles.member}>
                      <Avatar name={name} />
                      <View style={styles.grow}>
                        <Text style={styles.body}>
                          {name}
                          {m.user_id === userId ? ' (you)' : ''}
                        </Text>
                        <Text style={styles.meta}>{m.role === 'owner' ? 'Admin' : 'Member'}</Text>
                      </View>
                      {can(role, 'removeMembers') && m.role === 'member' ? (
                        <Button
                          label="Remove"
                          variant="destructive"
                          accessibilityLabel={`Remove ${name}`}
                          disabled={offline || busy}
                          onPress={() => setConfirm({ kind: 'remove', member: m, name })}
                        />
                      ) : null}
                    </View>
                  );
                })
              )}
            </Card>
          </>
        )}

        <NotificationSettings />

        <Card title="Your account">
          {user?.email ? <Text style={styles.meta}>{user.email}</Text> : null}
          <TextField label="Display name" value={nameDraft ?? myName} onChangeText={setNameDraft} />
          <Button label="Save name" variant="secondary" busy={busy} disabled={offline || nameDraft === null} onPress={() => void saveName()} />
          <TextField
            label="Time zone"
            autoCapitalize="none"
            autoCorrect={false}
            value={myZoneDraft ?? timeZone}
            onChangeText={setMyZoneDraft}
          />
          <Button
            label="Save my time zone"
            variant="secondary"
            busy={busy}
            disabled={offline || myZoneDraft === null}
            onPress={() => void saveMyZone()}
          />
          <Button label="Sign out" variant="text" onPress={() => void signOut()} />
        </Card>

        {can(role, 'deleteHousehold') ? (
          <Button label="Delete household" variant="destructive" disabled={offline || busy} onPress={() => setConfirm({ kind: 'delete' })} />
        ) : null}
      </ScrollView>

      <ConfirmSheet
        visible={confirm !== null}
        title={confirm?.kind === 'remove' ? 'Remove member?' : 'Delete household?'}
        message={
          confirm?.kind === 'remove'
            ? `${confirm.name} will lose access to the lists and reminders.`
            : 'All lists, items and reminders are deleted for everyone. This cannot be undone.'
        }
        confirmLabel={confirm?.kind === 'remove' ? 'Remove' : 'Delete household'}
        onConfirm={() => {
          if (confirm?.kind === 'remove') removeMember(confirm.member);
          else if (confirm) deleteHousehold();
        }}
        onClose={() => setConfirm(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING, gap: CARD_GAP, paddingBottom: spacing.xxl },
  message: { ...typography.caption, color: colors.primary },
  member: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH_TARGET },
  grow: { flex: 1 },
  body: { ...typography.body, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
});
