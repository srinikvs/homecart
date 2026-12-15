import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useHousehold } from '@/contexts/HouseholdContext';
import { getInviteCode, regenerateInviteCode, updateHouseholdTimezone } from '@/lib/household';
import { fetchProfileNames, messageOf } from '@/lib/items';
import { isValidTimeZone } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { colors, TOUCH_TARGET } from '@/lib/theme';
import type { HouseholdMember } from '@/lib/types';

/**
 * Admin-only controls (KAN-53): invite code, time zone, removing members, deleting the
 * household. The parent only renders this for owners, and the database enforces it too.
 */
export function AdminSettings() {
  const router = useRouter();
  const { household, refresh } = useHousehold();
  const householdId = household?.id ?? '';
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [timezone, setTimezone] = useState(household?.timezone ?? 'UTC');
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    const { data, error: membersError } = await supabase.from('household_members').select('*').eq('household_id', householdId);
    if (membersError) throw membersError;
    const rows = (data ?? []) as HouseholdMember[];
    setMembers(rows);
    setNames(await fetchProfileNames(rows.map((m) => m.user_id)));
  }, [householdId]);

  useEffect(() => {
    if (!householdId) return;
    void (async () => {
      try {
        setInviteCode(await getInviteCode(householdId));
        await loadMembers();
      } catch (e) {
        setError(messageOf(e, 'Could not load admin settings'));
      }
    })();
  }, [householdId, loadMembers]);

  async function run(action: () => Promise<void>, done?: string) {
    setError(null);
    setMessage(null);
    try {
      await action();
      if (done) setMessage(done);
    } catch (e) {
      setError(messageOf(e, 'Something went wrong'));
    }
  }

  const saveTimezone = () =>
    run(async () => {
      const zone = timezone.trim();
      if (!isValidTimeZone(zone)) throw new Error('Unknown time zone (use e.g. America/Chicago)');
      await updateHouseholdTimezone(householdId, zone);
      await refresh();
    }, 'Time zone saved. Existing reminders update the next time they are saved or re-enabled.');

  const regenerate = () => run(async () => setInviteCode(await regenerateInviteCode(householdId)), 'New invite code generated.');

  const removeMember = (m: HouseholdMember) =>
    run(async () => {
      const { error: removeError } = await supabase.from('household_members').delete().eq('id', m.id);
      if (removeError) throw removeError;
      await loadMembers();
    });

  const deleteHousehold = () =>
    run(async () => {
      const { error: deleteError } = await supabase.from('households').delete().eq('id', householdId);
      if (deleteError) throw deleteError;
      await refresh();
      router.replace('/(app)/household');
    });

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Household admin</Text>

      <Text style={styles.label}>Invite code</Text>
      <Text selectable style={styles.code}>{inviteCode ?? '…'}</Text>
      <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void regenerate()}>
        <Text style={styles.secondaryText}>Generate a new code</Text>
      </Pressable>

      <Text style={styles.label}>Household time zone</Text>
      <TextInput accessibilityLabel="Household time zone" autoCapitalize="none" style={styles.input} value={timezone} onChangeText={setTimezone} />
      <Pressable accessibilityRole="button" style={styles.button} onPress={() => void saveTimezone()}>
        <Text style={styles.buttonText}>Save time zone</Text>
      </Pressable>

      <Text style={styles.label}>Members</Text>
      {members.map((m) => (
        <View key={m.id} style={styles.memberRow}>
          <Text style={styles.member}>
            {names[m.user_id] ?? 'Member'} · {m.role === 'owner' ? 'Admin' : 'Member'}
          </Text>
          {m.role === 'member' ? (
            <Pressable accessibilityRole="button" style={styles.remove} onPress={() => void removeMember(m)}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      ))}

      <Pressable accessibilityRole="button" style={styles.danger} onPress={() => (confirmDelete ? void deleteHousehold() : setConfirmDelete(true))}>
        <Text style={styles.dangerText}>{confirmDelete ? 'Tap again to delete household' : 'Delete household'}</Text>
      </Pressable>

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.white, borderRadius: 12, padding: 14, gap: 8 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  label: { fontSize: 14, fontWeight: '600', color: colors.textMuted, marginTop: 8 },
  code: { fontSize: 22, fontWeight: '700', letterSpacing: 1, color: colors.text },
  input: { minHeight: TOUCH_TARGET, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  button: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, borderRadius: 10 },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  secondary: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primaryLight, borderRadius: 10 },
  secondaryText: { color: colors.primary, fontWeight: '700', fontSize: 16 },
  memberRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_TARGET },
  member: { fontSize: 16, color: colors.text, flex: 1 },
  remove: { minHeight: TOUCH_TARGET - 8, justifyContent: 'center', paddingHorizontal: 12 },
  removeText: { color: colors.danger, fontWeight: '600' },
  danger: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.danger, marginTop: 12 },
  dangerText: { color: colors.danger, fontWeight: '700', fontSize: 16 },
  message: { color: colors.primary, fontSize: 14 },
});
