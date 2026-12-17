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
import { AppState } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/contexts/NetworkContext';
import type { MembershipStatus } from '@/lib/authGuard';
import type { Category } from '@/lib/categories';
import { isSessionError, userMessage } from '@/lib/errorText';
import { getMyMembership, type Membership } from '@/lib/household';
import { REMOVED_MESSAGE } from '@/lib/messages';
import { clearPendingInvite } from '@/lib/pendingInvite';
import { supabase } from '@/lib/supabase';
import type { Household, HouseholdRole } from '@/lib/types';

type HouseholdContextValue = {
  household: Household | null;
  role: HouseholdRole | null;
  categories: Category[];
  status: MembershipStatus;
  loading: boolean;
  error: string | null;
  /** "You are no longer a member of this household." after a removal. */
  notice: string | null;
  refresh: () => Promise<void>;
  /** Call before an action that intentionally leaves the household, so no removal notice shows. */
  expectLeave: () => void;
};

type Loaded = { userId: string; membership: Membership | null };

const HouseholdContext = createContext<HouseholdContextValue | undefined>(undefined);

/** The signed-in user's household, role and the preloaded categories. */
export function HouseholdProvider({ children }: { children: ReactNode }) {
  const { user, expireSession } = useAuth();
  const { reportError, reportSuccess } = useNetwork();
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [failure, setFailure] = useState<{ userId: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastRef = useRef<Loaded | null>(null);
  const leaving = useRef(false);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!userId) return;
    // A slow earlier lookup must not overwrite a newer one (e.g. just after joining).
    const request = ++latest.current;
    try {
      const [membership, cats] = await Promise.all([
        getMyMembership(),
        supabase.from('categories').select('id, name, sort_order').order('sort_order'),
      ]);
      if (request !== latest.current) return;
      const previous = lastRef.current;
      if (previous?.userId === userId && previous.membership && !membership && !leaving.current) {
        setNotice(REMOVED_MESSAGE);
      }
      if (membership) {
        setNotice(null);
        void clearPendingInvite();
      }
      leaving.current = false;
      lastRef.current = { userId, membership };
      setLoaded(lastRef.current);
      if (cats.data) setCategories(cats.data);
      setFailure(null);
      reportSuccess();
    } catch (e) {
      if (request !== latest.current) return;
      // The last loaded household stays on screen.
      reportError(e);
      if (isSessionError(e)) expireSession();
      setFailure({ userId, message: userMessage(e, 'Could not load your household') });
    }
  }, [userId, expireSession, reportError, reportSuccess]);

  useEffect(() => {
    void (async () => {
      await refresh();
    })();
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`membership:${userId}`)
      // DELETE events cannot be filtered, so any change re-reads our own membership.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_members' }, () => void refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  const expectLeave = useCallback(() => {
    leaving.current = true;
  }, []);

  const current = loaded && loaded.userId === userId ? loaded : null;
  const error = failure && failure.userId === userId ? failure.message : null;
  const status: MembershipStatus = current ? (current.membership ? 'member' : 'none') : error ? 'error' : 'loading';

  const value = useMemo<HouseholdContextValue>(
    () => ({
      household: current?.membership?.household ?? null,
      role: current?.membership?.role ?? null,
      categories,
      status,
      loading: status === 'loading',
      error,
      notice,
      refresh,
      expectLeave,
    }),
    [current, categories, status, error, notice, refresh, expectLeave],
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdContextValue {
  const ctx = useContext(HouseholdContext);
  if (!ctx) throw new Error('useHousehold must be used within HouseholdProvider');
  return ctx;
}
