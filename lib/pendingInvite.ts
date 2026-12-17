import AsyncStorage from '@react-native-async-storage/async-storage';

// Holds the code from an invite link across sign-in. The value is never logged.
const KEY = 'homecart.pendingInvite';

export const savePendingInvite = (code: string): Promise<void> => AsyncStorage.setItem(KEY, code);
export const readPendingInvite = (): Promise<string | null> => AsyncStorage.getItem(KEY);
export const clearPendingInvite = (): Promise<void> => AsyncStorage.removeItem(KEY);
