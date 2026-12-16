export type StepResult = { kind: 'set'; quantity: number } | { kind: 'confirmDelete' };

/** Quantity must stay above 0; a step that would reach 0 asks to delete instead. */
export function stepQuantity(current: number, delta: number): StepResult {
  const quantity = Math.round((current + delta) * 1000) / 1000;
  return quantity > 0 ? { kind: 'set', quantity } : { kind: 'confirmDelete' };
}

export function purchasedCount(items: readonly { checked: boolean }[]): number {
  return items.filter((i) => i.checked).length;
}

/** One shared list by default; with several, the chosen one or else the first. */
export function pickList<T extends { id: string }>(lists: readonly T[], selectedId: string | null): T | null {
  return lists.find((l) => l.id === selectedId) ?? lists[0] ?? null;
}
