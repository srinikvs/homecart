import { INVITE_NOT_FOUND_MESSAGE, OFFLINE_MESSAGE, OWNER_ONLY_MESSAGE, SESSION_EXPIRED_MESSAGE } from './messages.ts';
import { colors, typography } from './theme.ts';

export const ERROR_BACKGROUND = colors.background;

/** Shared style for form/inline error messages: readable size, AA contrast on light backgrounds. */
export const ERROR_TEXT_STYLE = {
  color: colors.danger,
  fontSize: typography.caption.fontSize,
  fontWeight: '500',
} as const;

type ErrorShape = { message?: unknown; code?: unknown; name?: unknown };

const shape = (e: unknown): ErrorShape => (e && typeof e === 'object' ? (e as ErrorShape) : {});

export function isNetworkError(e: unknown): boolean {
  const { message, name } = shape(e);
  if (name === 'AuthRetryableFetchError') return true;
  return typeof message === 'string' && /network request failed|failed to fetch|networkerror|load failed|fetch failed/i.test(message);
}

export function isSessionError(e: unknown): boolean {
  const { message, code } = shape(e);
  if (code === 'PGRST301' || code === 'PGRST303') return true;
  return typeof message === 'string' && /jwt expired|refresh token not found|invalid refresh token/i.test(message);
}

/** An Error whose message was written for people and is safe to show as is. */
export class UserError extends Error {
  name = 'UserError';
}

/** Plain words for any thrown value. Raw database text never reaches the screen. */
export function userMessage(e: unknown, fallback: string): string {
  const { message, code, name } = shape(e);
  if (isNetworkError(e)) return OFFLINE_MESSAGE;
  if (isSessionError(e)) return SESSION_EXPIRED_MESSAGE;
  if (code === '42501') return OWNER_ONLY_MESSAGE;
  if (code === '23505') return 'An identical pending item already exists on this list.';
  if (typeof message !== 'string' || !message) return fallback;
  if (/invalid invite code|invite code is required/i.test(message)) return INVITE_NOT_FOUND_MESSAGE;
  // Supabase Auth and our own UserError messages are written for end users.
  if (name === 'UserError' || (typeof name === 'string' && name.startsWith('Auth'))) return message;
  return fallback;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
