import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/lib/theme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  help: string;
  actionLabel: string;
  onAction: () => void;
};

export function EmptyState({ icon, title, help, actionLabel, onAction }: Props) {
  return (
    <View style={styles.box}>
      <Ionicons name={icon} size={40} color={colors.textMuted} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.help}>{help}</Text>
      <Button label={actionLabel} onPress={onAction} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  title: { ...typography.section, color: colors.text, textAlign: 'center' },
  help: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
});
