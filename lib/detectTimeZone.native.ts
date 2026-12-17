import { getCalendars } from 'expo-localization';

/** The phone's time zone, with Intl as the fallback, or null when neither can be read. */
export function detectTimeZone(): string | null {
  try {
    const zone = getCalendars()[0]?.timeZone;
    if (zone) return zone;
  } catch {
    // Fall through to Intl.
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
