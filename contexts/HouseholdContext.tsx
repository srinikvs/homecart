import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { Category } from '@/lib/categories';
import { getMyMembership, type Membership } from '@/lib/household';
import { supabase } from '@/lib/supabase';
import type { Household, HouseholdRole } from '@/lib/types';

type HouseholdContextValue = {
  household: Household | null;
  role: HouseholdRole | null;
  categories: Category[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const HouseholdContext = createContext<HouseholdContextValue | undefined>(undefined);

/** Loads the signed-in user's household, role and the preloaded categories once. */
export function HouseholdProvider({ children }: { children: ReactNode }) {
  const [membership, setMembership] = useState<Membership | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [m, cats] = await Promise.all([
        getMyMembership(),
        supabase.from('categories').select('id, name, sort_order').order('sort_order'),
      ]);
      setMembership(m);
      setCategories(cats.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load household');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await refresh();
    })();
  }, [refresh]);

  const value = useMemo<HouseholdContextValue>(
    () => ({
      household: membership?.household ?? null,
      role: membership?.role ?? null,
      categories,
      loading,
      error,
      refresh,
    }),
    [membership, categories, loading, error, refresh],
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdContextValue {
  const ctx = useContext(HouseholdContext);
  if (!ctx) throw new Error('useHousehold must be used within HouseholdProvider');
  return ctx;
}
