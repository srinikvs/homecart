import { StyleSheet, View } from 'react-native';

import { colors, radius, SCREEN_PADDING, spacing } from '@/lib/theme';

/** Loading placeholders shaped like a list of cards. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.box}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.card}>
          <View style={[styles.line, styles.long]} />
          <View style={[styles.line, styles.short]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, padding: SCREEN_PADDING },
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.sm },
  line: { height: spacing.md, borderRadius: radius.input, backgroundColor: colors.border, opacity: 0.6 },
  long: { width: '70%' },
  short: { width: '40%' },
});
