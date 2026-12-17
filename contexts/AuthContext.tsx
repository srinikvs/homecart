import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { authRedirectUrl } from '@/lib/authRedirect';
import { SESSION_EXPIRED_MESSAGE } from '@/lib/messages';
import { clearPendingInvite } from '@/lib/pendingInvite';
import { getPushPermission, registerForPush, unregisterPush } from '@/lib/pushNotifications';
import { signInWithApple, signInWithGoogle } from '@/lib/socialAuth';
import { supabase } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  /** Set when the session ended without the user asking ("Please sign in again."). */
  notice: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Resolves true when the account still needs email confirmation. */
  signUp: (email: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
  expireSession: () => void;
  resetPassword: (email: string) => Promise<void>;
  /** True after a reset link signed the user in, until a new password is set. */
  recovery: boolean;
  updatePassword: (password: string) => Promise<void>;
};

/** Holds the user id of an unfinished password recovery, so a reload does not skip it. */
const RECOVERY_KEY = 'homecart.passwordRecovery';

/** Where confirmation and reset emails send the user on this platform. */
function emailRedirectUrl(): string {
  return authRedirectUrl({
    platform: Platform.OS,
    origin: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null,
    envWebUrl: process.env.EXPO_PUBLIC_WEB_URL,
    nativeUrl: Linking.createURL('auth-callback'),
  });
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(false);
  const signingOut = useRef(false);

  const endRecovery = useCallback(() => {
    setRecoveryUserId(null);
    // If this fails, the new-password screen only shows once more.
    void AsyncStorage.removeItem(RECOVERY_KEY).catch(() => undefined);
  }, []);

  useEffect(() => {
    void AsyncStorage.getItem(RECOVERY_KEY)
      .then((stored) => setRecoveryUserId((current) => current ?? stored))
      .catch(() => undefined)
      .finally(() => setRecoveryLoaded(true));

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT' && !signingOut.current) setNotice(SESSION_EXPIRED_MESSAGE);
      if (nextSession) setNotice(null);
      if (event === 'PASSWORD_RECOVERY' && nextSession) {
        setRecoveryUserId(nextSession.user.id);
        void AsyncStorage.setItem(RECOVERY_KEY, nextSession.user.id).catch(() => undefined);
      }
      if (event === 'SIGNED_OUT') endRecovery();
      setSession(nextSession);
      setLoading(false);
    });

    return () => subscription.subscription.unsubscribe();
  }, [endRecovery]);

  // Re-register on each sign-in when already allowed: this moves the device's token to the
  // current account, even if an earlier sign-out could not delete it.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    void getPushPermission().then((permission) => {
      if (permission === 'granted') void registerForPush();
    });
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: emailRedirectUrl() },
    });
    if (error) throw error;
    return !data.session;
  }, []);

  const signOut = useCallback(async () => {
    signingOut.current = true;
    try {
      await unregisterPush();
      await clearPendingInvite();
      const { error } = await supabase.auth.signOut();
      // Offline, the server call fails; the local session must still be cleared.
      if (error) await supabase.auth.signOut({ scope: 'local' });
    } finally {
      signingOut.current = false;
    }
  }, []);

  const expireSession = useCallback(() => {
    void supabase.auth.signOut({ scope: 'local' });
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: emailRedirectUrl(),
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(
    async (password: string) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      endRecovery();
    },
    [endRecovery],
  );

  const recovery = userId !== null && recoveryUserId === userId;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      // The guard must not run before it knows whether a recovery is unfinished.
      loading: loading || !recoveryLoaded,
      notice,
      signIn,
      signUp,
      signInWithGoogle,
      signInWithApple,
      signOut,
      expireSession,
      resetPassword,
      recovery,
      updatePassword,
    }),
    [
      session,
      loading,
      recoveryLoaded,
      notice,
      signIn,
      signUp,
      signOut,
      expireSession,
      resetPassword,
      recovery,
      updatePassword,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
