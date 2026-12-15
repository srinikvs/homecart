import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { ERROR_TEXT_STYLE } from '@/lib/errorText';

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
};

export function ErrorText({ children, style }: Props) {
  return (
    <Text accessibilityRole="alert" style={[styles.error, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: ERROR_TEXT_STYLE,
});
