import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

export type PushRegistration =
  | { status: 'registered'; token: string }
  | { status: 'denied' | 'unsupported' | 'error'; reason: string };

/**
 * Registers this device's Expo push token for the signed-in user (AC16). Real delivery needs
 * a development/preview EAS build on a physical device; Expo Go on web or simulators reports
 * 'unsupported' and nothing is sent.
 */
export async function registerForPush(): Promise<PushRegistration> {
  if (Platform.OS === 'web') return { status: 'unsupported', reason: 'Push is not available on web' };
  try {
    const Device = await import('expo-device');
    if (!Device.isDevice) return { status: 'unsupported', reason: 'Push needs a physical device' };

    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'HomeCart',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: '#168B59',
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return { status: 'denied', reason: 'Notification permission was not granted' };

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return { status: 'error', reason: 'Missing EAS project id' };

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) return { status: 'error', reason: error.message };
    return { status: 'registered', token };
  } catch (e) {
    return { status: 'error', reason: e instanceof Error ? e.message : 'Push registration failed' };
  }
}
