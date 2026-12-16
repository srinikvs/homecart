import { useEffect, useId, useRef } from 'react';

import { supabase } from '@/lib/supabase';

let subscriptions = 0;

/**
 * Subscribes to Realtime changes on one table. INSERT and UPDATE honour the filter;
 * DELETE events carry only the primary key and cannot be filtered (KAN-54).
 */
export function useTableChanges(
  table: string,
  onChange: (payload: unknown) => void,
  filter?: string,
  /** Called whenever the channel (re)connects: missed changes are not replayed. */
  onSubscribed?: () => void,
): void {
  const id = useId();
  const handler = useRef(onChange);
  const subscribed = useRef(onSubscribed);

  useEffect(() => {
    handler.current = onChange;
    subscribed.current = onSubscribed;
  }, [onChange, onSubscribed]);

  useEffect(() => {
    const apply = (payload: unknown) => handler.current(payload);
    const scoped = { schema: 'public', table, ...(filter ? { filter } : {}) };
    // A fresh topic per subscription: removal is async, and a reused channel rejects new handlers.
    subscriptions += 1;
    const channel = supabase
      .channel(`${table}:${id}:${subscriptions}`)
      .on('postgres_changes', { event: 'INSERT', ...scoped }, apply)
      .on('postgres_changes', { event: 'UPDATE', ...scoped }, apply)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, apply)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') subscribed.current?.();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [table, filter, id]);
}
