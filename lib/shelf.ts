// Bought food that is close to its expiry date.
import type { ListItem } from './types.ts';

/** Items expiring within this many days (or already expired) show on Home. */
export const EXPIRY_WINDOW_DAYS = 7;

const NOT_FOOD: readonly string[] = ['Paper Products', 'Personal Care', 'Cleaning'];

/** Whether buying something in this category should ask for an expiry date. */
export function asksForExpiry(categoryName: string): boolean {
  return !NOT_FOOD.includes(categoryName);
}

/** False while the database has no expiry column, so nothing about expiry is offered. */
export function supportsExpiry(item: ListItem): boolean {
  return 'expires_on' in item;
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

export function addDays(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** Both dates are YYYY-MM-DD. */
export function expiryLabel(expiresOn: string, today: string): string {
  const days = dayNumber(expiresOn) - dayNumber(today);
  if (days === 0) return 'Expires today';
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  return days > 0 ? `Expires in ${count}` : `Expired ${count} ago`;
}
