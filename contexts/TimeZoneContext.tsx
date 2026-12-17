import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { detectTimeZone } from '@/lib/detectTimeZone';
import { loadProfileTimeZone, saveProfileTimeZone, type ProfileTimeZone } from '@/lib/profileTimeZone';
import { supabase } from '@/lib/supabase';
import { pickTimeZone } from '@/lib/timeZone';

type TimeZoneContextValue = {
  /** The zone reminder times are typed and shown in. */
  timeZone: string;
  /** False until the saved zone has been looked up. */
  ready: boolean;
  /** Stores the user's choice. Resolves false when the database cannot hold it yet. */
  save: (zone: string) => Promise<boolean>;
};

type Loaded = ProfileTimeZone & { userId: string; device: string | null };

const TimeZoneContext = createContext<TimeZoneContextValue | undefined>(undefined);

export function TimeZoneProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { household } = useHousehold();
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const device = detectTimeZone();
    try {
      const profile = await loadProfileTimeZone(supabase, userId, device);
      setLoaded({ ...profile, userId, device });
    } catch {
      // Offline or a server error: use the device zone and try again when the app resumes.
      setLoaded((previous) =>
        previous?.userId === userId ? { ...previous, device } : { userId, device, supported: true, saved: null },
      );
    }
  }, [userId]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => subscription.remove();
  }, [load]);

  const save = useCallback(
    async (zone: string) => {
      if (!userId) return false;
      const stored = await saveProfileTimeZone(supabase, userId, zone);
      if (stored) setLoaded({ userId, device: detectTimeZone(), supported: true, saved: zone });
      return stored;
    },
    [userId],
  );

  const current = loaded && loaded.userId === userId ? loaded : null;
  const timeZone = pickTimeZone({
    saved: current?.saved,
    device: current ? current.device : detectTimeZone(),
    household: household?.timezone,
  });
  const ready = !userId || current !== null;
  const value = useMemo(() => ({ timeZone, ready, save }), [timeZone, ready, save]);

  return <TimeZoneContext.Provider value={value}>{children}</TimeZoneContext.Provider>;
}

export function useUserTimeZone(): TimeZoneContextValue {
  const ctx = useContext(TimeZoneContext);
  if (!ctx) throw new Error('useUserTimeZone must be used within TimeZoneProvider');
  return ctx;
}
