import 'react-native-url-polyfill/auto';
import '@/lib/cryptoPolyfill';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/env';
import { createSessionStorage } from '@/lib/secureSessionStorage';

export const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
  auth: {
    storage: createSessionStorage({
      platform: Platform.OS,
      secure: SecureStore,
      fallback: AsyncStorage,
      hasWindow: () => typeof window !== 'undefined',
      // Readable after the first unlock, so the session can refresh in the background.
      options: Platform.OS === 'web' ? undefined : { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK },
    }),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
