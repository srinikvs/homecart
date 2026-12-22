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

/** The choices for the household time zone: the US zones and India. */
export const HOUSEHOLD_ZONES: readonly { value: string; label: string }[] = [
  { value: 'America/New_York', label: 'US Eastern (New York)' },
  { value: 'America/Chicago', label: 'US Central (Chicago)' },
  { value: 'America/Denver', label: 'US Mountain (Denver)' },
  { value: 'America/Phoenix', label: 'US Arizona (Phoenix)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (Los Angeles)' },
  { value: 'America/Anchorage', label: 'US Alaska (Anchorage)' },
  { value: 'Pacific/Honolulu', label: 'US Hawaii (Honolulu)' },
  { value: 'Asia/Kolkata', label: 'India (Kolkata)' },
];

/** Some devices still report India by its old name. */
export const canonicalHouseholdZone = (zone: string) => (zone === 'Asia/Calcutta' ? 'Asia/Kolkata' : zone);

/** A saved zone outside the list keeps its own name. */
export function householdZoneLabel(zone: string): string {
  const value = canonicalHouseholdZone(zone);
  return HOUSEHOLD_ZONES.find((z) => z.value === value)?.label ?? zone;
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
