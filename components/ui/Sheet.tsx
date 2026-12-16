import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, radius, SCREEN_PADDING, spacing, typography } from '@/lib/theme';

type Props = { visible: boolean; title: string; onClose: () => void; children: ReactNode };

/** Bottom sheet used by Add product, edit item, pickers and confirmations. */
export function Sheet({ visible, title, onClose, children }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
        <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Button label="Close" variant="text" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type ConfirmProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

/** Destructive confirmation. React Native's Alert does nothing on web, so this is a sheet. */
export function ConfirmSheet({ visible, title, message, confirmLabel, onConfirm, onClose }: ConfirmProps) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Text style={styles.message}>{message}</Text>
      <Button
        label={confirmLabel}
        variant="destructive"
        onPress={() => {
          onClose();
          onConfirm();
        }}
      />
      <Button label="Cancel" variant="text" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SCREEN_PADDING },
  title: { ...typography.title, color: colors.text, flex: 1 },
  content: { padding: SCREEN_PADDING, paddingBottom: spacing.xxl, gap: spacing.md },
  message: { ...typography.body, color: colors.text },
});
