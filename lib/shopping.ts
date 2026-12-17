export const MIN_STEP_QUANTITY = 1;

export type StepResult = { kind: 'set'; quantity: number } | { kind: 'atMinimum' };

/**
 * The - and + buttons change the quantity by 1. Minus never takes it below 1 (UI-06): from 1 or
 * less it does nothing, and from between 1 and 2 it stops at 1. Removing an item is the trash
 * button's job.
 */
export function stepQuantity(current: number, delta: number): StepResult {
  const quantity = Math.round((current + delta) * 1000) / 1000;
  if (delta >= 0) return { kind: 'set', quantity };
  if (current <= MIN_STEP_QUANTITY) return { kind: 'atMinimum' };
  return { kind: 'set', quantity: Math.max(MIN_STEP_QUANTITY, quantity) };
}

/** Whether the minus button can lower this quantity. */
export function canStepDown(current: number): boolean {
  return current > MIN_STEP_QUANTITY;
}

export function purchasedCount(items: readonly { checked: boolean }[]): number {
  return items.filter((i) => i.checked).length;
}

/** One shared list by default; with several, the chosen one or else the first. */
export function pickList<T extends { id: string }>(lists: readonly T[], selectedId: string | null): T | null {
  return lists.find((l) => l.id === selectedId) ?? lists[0] ?? null;
}
