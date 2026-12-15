import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import {
  createHousehold,
  getMyHousehold,
  joinHouseholdByInvite,
} from '@/lib/household';
import type { Household } from '@/lib/types';

export default function HouseholdScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { refresh: refreshHousehold } = useHousehold();
  const [loading, setLoading] = useState(true);
  const [household, setHousehold] = useState<Household | null>(null);
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getMyHousehold();
        if (cancelled) return;
        setHousehold(data);
        if (data) {
          router.replace('/(app)/lists');
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load household');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      await createHousehold(householdName);
      await refreshHousehold();
      router.replace('/(app)/lists');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create household');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    setBusy(true);
    setError(null);
    try {
      await joinHouseholdByInvite(inviteCode);
      await refreshHousehold();
      router.replace('/(app)/lists');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join household');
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

  if (household) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Set up your household</Text>
      <Text style={styles.lead}>Create a new household or join with an invite code.</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Create household</Text>
        <TextInput
          placeholder="Household name"
          style={styles.input}
          value={householdName}
          onChangeText={setHouseholdName}
        />
        <PrimaryButton disabled={busy} label="Create" onPress={handleCreate} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Join with invite code</Text>
        <TextInput
          autoCapitalize="none"
          placeholder="Invite code"
          style={styles.input}
          value={inviteCode}
          onChangeText={setInviteCode}
        />
        <PrimaryButton disabled={busy} label="Join" onPress={handleJoin} />
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}
      {busy ? <ActivityIndicator /> : null}

      <Pressable style={styles.signOut} onPress={() => void signOut()}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      style={[styles.button, disabled && styles.buttonDisabled]}
      onPress={onPress}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, backgroundColor: '#f4f6f8', flexGrow: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  heading: { fontSize: 26, fontWeight: '700' },
  lead: { color: '#555', marginBottom: 8 },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  sectionTitle: { fontWeight: '600', fontSize: 16 },
  input: {
    borderWidth: 1,
    borderColor: '#d0d7de',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#0b6e4f',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: '600' },
  signOut: { marginTop: 24, alignItems: 'center' },
  signOutText: { color: '#555' },
});