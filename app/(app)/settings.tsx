import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdminSettings } from '@/components/AdminSettings';
import { NotificationSettings } from '@/components/NotificationSettings';
import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { can } from '@/lib/roles';
import { colors, TOUCH_TARGET } from '@/lib/theme';

export default function SettingsScreen() {
  const { signOut, user } = useAuth();
  const { household, role } = useHousehold();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{household?.name ?? 'Household'}</Text>
        <Text style={styles.detail}>{role === 'owner' ? 'You are the household admin' : 'You are a member'}</Text>
        <Text style={styles.detail}>Time zone: {household?.timezone ?? 'UTC'}</Text>
        {user?.email ? <Text style={styles.detail}>{user.email}</Text> : null}
      </View>

      <NotificationSettings />

      {/* Members never see invite/removal/deletion controls (the database also refuses them). */}
      {can(role, 'viewInviteCode') ? <AdminSettings /> : null}

      <Pressable accessibilityRole="button" style={styles.signOut} onPress={() => void signOut()}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, backgroundColor: colors.primaryLight, paddingBottom: 48 },
  card: { backgroundColor: colors.white, borderRadius: 12, padding: 14, gap: 4 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  detail: { fontSize: 14, color: colors.textMuted },
  signOut: { minHeight: TOUCH_TARGET, justifyContent: 'center', alignItems: 'center' },
  signOutText: { color: colors.textMuted, fontSize: 16 },
});
