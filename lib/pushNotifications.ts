import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { userMessage } from '@/lib/errorText';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

export type PushRegistration =
  | { status: 'registered'; token: string }
  | { status: 'denied' | 'unsupported' | 'error'; reason: string };

export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

const TOKEN_KEY = 'homecart.pushToken';

export async function getPushPermission(): Promise<PushPermission> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    const Notifications = await import('expo-notifications');
    const { status } = await Notifications.getPermissionsAsync();
    return status;
  } catch {
    return 'unsupported';
  }
}

/**
 * Registers this device's Expo push token for the signed-in user (AC7). Real delivery needs
 * a development/preview EAS build on a physical device; web and simulators report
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
        name: 'RestockBuddy',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: colors.primary,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return { status: 'denied', reason: 'Notification permission was not granted' };

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return { status: 'error', reason: 'Missing EAS project id' };

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) return { status: 'error', reason: userMessage(error, 'Push registration failed') };
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return { status: 'registered', token };
  } catch (e) {
    return { status: 'error', reason: userMessage(e, 'Push registration failed') };
  }
}

/** Stops push to this device on sign out. Best effort: sign out proceeds if it fails. */
export async function unregisterPush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    const { error } = await supabase.from('push_tokens').delete().eq('token', token);
    if (!error) await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // Offline or storage failure: the token is reassigned at the next registration.
  }
}
