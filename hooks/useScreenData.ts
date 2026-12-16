import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { isSessionError, userMessage } from '@/lib/errorText';

type State<T> = { data: T | null; error: string | null };

/**
 * Loads a screen's data when it gains focus and keeps the last loaded value when a later
 * load fails. Pass a memoized fetcher, or null while its inputs are not ready.
 */
export function useScreenData<T>(fetcher: (() => Promise<T>) | null, fallback: string) {
  const { expireSession } = useAuth();
  const { refresh: refreshHousehold } = useHousehold();
  const { reportError, reportSuccess } = useNetwork();
  const [state, setState] = useState<State<T>>({ data: null, error: null });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!fetcher) return;
    const request = ++latest.current;
    try {
      const data = await fetcher();
      if (request !== latest.current) return;
      reportSuccess();
      setState({ data, error: null });
    } catch (e) {
      if (request !== latest.current) return;
      reportError(e);
      if (isSessionError(e)) expireSession();
      setState((s) => ({ data: s.data, error: userMessage(e, fallback) }));
    }
  }, [fetcher, fallback, expireSession, reportError, reportSuccess]);

  useFocusEffect(
    useCallback(() => {
      // A removed member finds out on the next load of any tab.
      void refreshHousehold();
      void reload();
    }, [refreshHousehold, reload]),
  );

  // Focus does not fire when the app returns from the background.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void reload();
    });
    return () => subscription.remove();
  }, [reload]);

  const setData = useCallback((update: (previous: T) => T) => {
    setState((s) => (s.data === null ? s : { ...s, data: update(s.data) }));
  }, []);

  return {
    data: state.data,
    error: state.error,
    loading: state.data === null && state.error === null,
    reload,
    setData,
  };
}
