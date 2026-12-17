import { addNetworkStateListener, useNetworkState } from 'expo-network';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isNetworkError } from '@/lib/errorText';

type NetworkContextValue = {
  /** True when the device has no connection or the last request could not reach the server. */
  offline: boolean;
  reportError: (error: unknown) => void;
  reportSuccess: () => void;
};

const NetworkContext = createContext<NetworkContextValue | undefined>(undefined);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const state = useNetworkState();
  const [requestFailed, setRequestFailed] = useState(false);

  // A connectivity change makes an earlier failed request stale.
  useEffect(() => {
    const subscription = addNetworkStateListener(() => setRequestFailed(false));
    return () => subscription.remove();
  }, []);

  const reportError = useCallback((error: unknown) => {
    if (isNetworkError(error)) setRequestFailed(true);
  }, []);
  const reportSuccess = useCallback(() => setRequestFailed(false), []);

  const offline = requestFailed || state.isConnected === false || state.isInternetReachable === false;
  const value = useMemo(() => ({ offline, reportError, reportSuccess }), [offline, reportError, reportSuccess]);

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetwork must be used within NetworkProvider');
  return ctx;
}
