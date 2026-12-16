import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { TextField } from '@/components/ui/TextField';
import { WEEKDAYS } from '@/lib/format';
import { withFrequency, type ReminderDraft } from '@/lib/reminderForm';
import { FREQUENCIES, FREQUENCY_LABELS } from '@/lib/reminders';
import { colors, spacing, typography } from '@/lib/theme';

type Props = { draft: ReminderDraft; timeZone: string; onChange: (next: ReminderDraft) => void };

/** Frequency, day or date, start date and notification time of a reminder. */
export function ScheduleFields({ draft, timeZone, onChange }: Props) {
  const showWeekday = draft.frequency === 'weekly' || draft.frequency === 'biweekly';
  const showMonthDay = draft.frequency === 'monthly' || draft.frequency === 'quarterly';

  return (
    <>
      <Text style={styles.label}>Repeat</Text>
      <View style={styles.wrap}>
        {FREQUENCIES.map((f) => (
          <Chip key={f} label={FREQUENCY_LABELS[f]} selected={draft.frequency === f} onPress={() => onChange(withFrequency(draft, f))} />
        ))}
      </View>

      {draft.frequency === 'custom' ? (
        <TextField
          label="Repeat every N days"
          keyboardType="number-pad"
          value={draft.intervalDays}
          onChangeText={(intervalDays) => onChange({ ...draft, intervalDays })}
        />
      ) : null}

      {showWeekday ? (
        <>
          <Text style={styles.label}>Day of week</Text>
          <View style={styles.wrap}>
            {WEEKDAYS.map((name, i) => (
              <Chip key={name} label={name.slice(0, 3)} selected={draft.dayOfWeek === i} onPress={() => onChange({ ...draft, dayOfWeek: i })} />
            ))}
          </View>
        </>
      ) : null}

      {showMonthDay ? (
        <TextField
          label="Day of month (1-31)"
          keyboardType="number-pad"
          value={draft.dayOfMonth}
          onChangeText={(dayOfMonth) => onChange({ ...draft, dayOfMonth })}
        />
      ) : null}

      <TextField
        label="Start date (YYYY-MM-DD)"
        autoCapitalize="none"
        value={draft.startDate}
        onChangeText={(startDate) => onChange({ ...draft, startDate })}
      />
      <TextField
        label={`Notification time (24h HH:MM, ${timeZone})`}
        autoCapitalize="none"
        value={draft.timeOfDay}
        onChangeText={(timeOfDay) => onChange({ ...draft, timeOfDay })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  label: { ...typography.caption, color: colors.textMuted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
