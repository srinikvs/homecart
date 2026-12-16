import type { Session, User } from '@supabase/supabase-js';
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
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const signingOut = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT' && !signingOut.current) setNotice(SESSION_EXPIRED_MESSAGE);
      if (nextSession) setNotice(null);
      setSession(nextSession);
      setLoading(false);
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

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
    const { data, error } = await supabase.auth.signUp({ email, password });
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
      redirectTo: 'homecart://reset-password',
    });
    if (error) throw error;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      notice,
      signIn,
      signUp,
      signInWithGoogle,
      signInWithApple,
      signOut,
      expireSession,
      resetPassword,
    }),
    [session, loading, notice, signIn, signUp, signOut, expireSession, resetPassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
