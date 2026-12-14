// Tiny external store for data-driven titles (the list name). The root layout subscribes so
// the browser tab title follows the screen without flashing a generic label.
let current: string | null = null;
const listeners = new Set<() => void>();

export function setDynamicTitle(title: string | null): void {
  const next = title?.trim() || null;
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

export function getDynamicTitle(): string | null {
  return current;
}

export function subscribeDynamicTitle(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
