import { isValidTimeZone } from './reminders.ts';

const UNNAMED_ZONES = new Set(['utc', 'etc/utc', 'etc/gmt', 'gmt', 'etc/universal', 'etc/zulu', 'etc/uct']);

/** A real IANA zone name, or null. Abbreviations ("EST") and offsets ("+05:00") are refused. */
export function normalizeTimeZone(value: string | null | undefined): string | null {
  const zone = value?.trim() ?? '';
  if (zone.toUpperCase() === 'UTC') return 'UTC';
  if (!/^[A-Za-z]+\//.test(zone) || !isValidTimeZone(zone)) return null;
  const canonical = new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
  // Only the capitalisation is corrected; an alias keeps the name the user knows.
  return canonical.toLowerCase() === zone.toLowerCase() ? canonical : zone;
}

type Candidates = { saved?: string | null; device?: string | null; household?: string | null };

/** The zone reminder times are typed and shown in. */
export function pickTimeZone({ saved, device, household }: Candidates): string {
  return normalizeTimeZone(saved) ?? normalizeTimeZone(device) ?? normalizeTimeZone(household) ?? 'UTC';
}

/** The zone name to show in reminder screens: empty when there is no place name to show. */
export function zoneLabel(zone: string): string {
  return UNNAMED_ZONES.has(zone.toLowerCase()) ? '' : zone;
}
