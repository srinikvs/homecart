import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useNetwork } from '@/contexts/NetworkContext';
import { createPoller } from '@/lib/polling';

/**
 * Re-reads a focused screen on an interval, on window focus (web) and on reconnect.
 * App resume is already covered by useScreenData.
 */
export function useLiveRefresh(refresh: () => void): void {
  const { offline } = useNetwork();
  const latest = useRef(refresh);
  const focused = useRef(false);
  const wasOffline = useRef(offline);

  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      const run = () => latest.current();
      const poller = createPoller(run);
      focused.current = true;
      poller.setActive(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
      poller.setFocused(true);
      const subscription = AppState.addEventListener('change', (state) => poller.setActive(state === 'active'));
      const web = Platform.OS === 'web' && typeof window !== 'undefined';
      if (web) window.addEventListener('focus', run);
      return () => {
        focused.current = false;
        poller.setFocused(false);
        subscription.remove();
        if (web) window.removeEventListener('focus', run);
      };
    }, []),
  );

  useEffect(() => {
    if (wasOffline.current && !offline && focused.current) latest.current();
    wasOffline.current = offline;
  }, [offline]);
}
