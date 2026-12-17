import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform, StyleSheet } from 'react-native';

import { Button } from '@/components/ui/Button';
import { radius, TOUCH_TARGET } from '@/lib/theme';

type Props = { disabled: boolean; busy: boolean; onGoogle: () => void; onApple: () => void };

/** Provider buttons. Apple's own native button, on iPhone only. */
export function SocialButtons({ disabled, busy, onGoogle, onApple }: Props) {
  return (
    <>
      <Button label="Continue with Google" variant="secondary" icon="logo-google" busy={busy} disabled={disabled} onPress={onGoogle} />
      {Platform.OS === 'ios' ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radius.card}
          style={styles.apple}
          onPress={() => {
            if (!disabled) onApple();
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ apple: { height: TOUCH_TARGET, width: '100%' } });
