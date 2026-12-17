import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorText } from '@/components/ErrorText';
import { Button } from '@/components/ui/Button';
import { useNetwork } from '@/contexts/NetworkContext';
import { OFFLINE_MESSAGE } from '@/lib/messages';
import { colors, radius, spacing, typography } from '@/lib/theme';

type BannerProps = { message: string; actionLabel: string; onAction: () => void };

export function Banner({ message, actionLabel, onAction }: BannerProps) {
  return (
    <View accessibilityRole="alert" style={[styles.banner, styles.warning]}>
      <Ionicons name="alert-circle-outline" size={20} color={colors.warning} />
      <Text style={styles.warningText}>{message}</Text>
      <Button label={actionLabel} variant="text" onPress={onAction} />
    </View>
  );
}

/** Shown on every screen while the server cannot be reached; nothing is queued. */
export function OfflineBanner({ onRetry }: { onRetry: () => void }) {
  const { offline, reportSuccess } = useNetwork();
  if (!offline) return null;
  return (
    <Banner
      message={OFFLINE_MESSAGE}
      actionLabel="Retry"
      onAction={() => {
        reportSuccess();
        onRetry();
      }}
    />
  );
}

/** Inline plain-words error with Retry. The offline case is covered by OfflineBanner. */
export function ErrorBanner({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  const { offline } = useNetwork();
  if (!error || (offline && error === OFFLINE_MESSAGE)) return null;
  return (
    <View style={styles.banner}>
      <ErrorText style={styles.errorText}>{error}</ErrorText>
      {onRetry ? <Button label="Retry" variant="text" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.input },
  warning: { backgroundColor: colors.warningBg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  warningText: { ...typography.caption, color: colors.warning, flex: 1 },
  errorText: { flex: 1 },
});
