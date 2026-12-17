import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { formatUsDateTime } from '@/lib/format';
import { formatQuantity } from '@/lib/itemMerge';
import { describeSchedule } from '@/lib/reminderRows';
import { FREQUENCY_LABELS, SNOOZE_OPTIONS_MINUTES } from '@/lib/reminders';
import { colors, radius, spacing, typography } from '@/lib/theme';
import type { ReminderRow } from '@/lib/types';

const SNOOZE_LABELS: Readonly<Record<number, string>> = { 60: '1 hour', 180: '3 hours', 1440: 'Tomorrow' };

type Props = {
  reminder: ReminderRow;
  timeZone: string;
  disabled: boolean;
  onOpen: () => void;
  onToggle: (enabled: boolean) => void;
  onSnooze: (minutes: number) => void;
  onSkip: () => void;
  onDelete: () => void;
};

export function ReminderCard({ reminder: r, timeZone, disabled, ...actions }: Props) {
  const frequency = r.frequency === 'custom' ? `Every ${r.interval_days} days` : FREQUENCY_LABELS[r.frequency];
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Pressable style={styles.body} accessibilityRole="button" accessibilityLabel={`Edit ${r.product_name} reminder`} onPress={actions.onOpen}>
          <Text style={styles.name}>{r.product_name}</Text>
          <Text style={styles.meta}>
            {formatQuantity(r.quantity, r.unit)} · {frequency}
          </Text>
          <Text style={styles.meta}>{describeSchedule(r)}</Text>
          <Text style={styles.meta}>{r.enabled && r.next_run ? `Next: ${formatUsDateTime(r.next_run, timeZone)}` : 'Off'}</Text>
        </Pressable>
        <Switch
          accessibilityLabel={`${r.product_name} reminder enabled`}
          value={r.enabled}
          disabled={disabled}
          onValueChange={actions.onToggle}
          trackColor={{ true: colors.primary, false: colors.border }}
        />
      </View>
      <View style={styles.actions}>
        {r.enabled ? (
          <>
            {SNOOZE_OPTIONS_MINUTES.map((m) => (
              <Button
                key={m}
                variant="text"
                label={`Snooze ${SNOOZE_LABELS[m] ?? `${m} min`}`}
                disabled={disabled}
                onPress={() => actions.onSnooze(m)}
              />
            ))}
            <Button variant="text" label="Skip once" disabled={disabled} onPress={actions.onSkip} />
          </>
        ) : null}
        <Button variant="destructive" label="Delete" disabled={disabled} onPress={actions.onDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  body: { flex: 1 },
  name: { ...typography.section, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
