import { StyleSheet, Text, View } from 'react-native';

import { initials } from '@/lib/members';
import { colors, typography } from '@/lib/theme';

const SIZE = 40;

export function Avatar({ name }: { name: string }) {
  return (
    <View style={styles.circle}>
      <Text style={styles.text}>{initials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  text: { ...typography.caption, fontWeight: '600', color: colors.primary },
});
