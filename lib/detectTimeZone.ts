/** The browser's time zone, or null when it cannot be read. Phones use detectTimeZone.native.ts. */
export function detectTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
