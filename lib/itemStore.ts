// Pure state transitions for the list detail screen. Everything returns new arrays.

export type HasId = { id: string };

export function removeById<T extends HasId>(items: readonly T[], id: string): T[] {
  return items.filter((i) => i.id !== id);
}

export function upsertById<T extends HasId>(items: readonly T[], next: T): T[] {
  return items.some((i) => i.id === next.id)
    ? items.map((i) => (i.id === next.id ? next : i))
    : [...items, next];
}

export type RealtimeChange<T extends HasId> = {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Partial<T> | null;
  old: Partial<T> | null;
};

/**
 * Applies a Supabase Realtime change. DELETE events carry only the primary key (and
 * cannot be filtered by list_id), so we remove by id; ids not on this screen are ignored.
 */
export function applyRealtimeChange<T extends HasId>(items: readonly T[], change: RealtimeChange<T>): T[] {
  if (change.eventType === 'DELETE') {
    const id = change.old?.id;
    return id ? removeById(items, id) : [...items];
  }
  if (change.new?.id) return upsertById(items, change.new as T);
  return [...items];
}

/**
 * Optimistic delete: the item disappears immediately; if the remote delete fails the
 * previous list is restored and the error is surfaced via `onError`.
 */
export async function deleteOptimistic<T extends HasId>(args: {
  getItems: () => readonly T[];
  setItems: (items: T[]) => void;
  id: string;
  remoteDelete: (id: string) => Promise<{ error: { message: string } | null }>;
  onError?: (message: string) => void;
}): Promise<boolean> {
  const previous = [...args.getItems()];
  args.setItems(removeById(previous, args.id));
  try {
    const { error } = await args.remoteDelete(args.id);
    if (!error) return true;
    args.setItems(previous);
    args.onError?.(error.message);
  } catch (e) {
    args.setItems(previous);
    args.onError?.(e instanceof Error ? e.message : 'Could not delete item');
  }
  return false;
}
