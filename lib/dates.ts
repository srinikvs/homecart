// Dates are typed and shown as MM/DD/YYYY and stored as YYYY-MM-DD.

const FORMAT_MESSAGE = 'Enter the date as MM/DD/YYYY';
const US_DATE = /^(\d{2})\/(\d{2})\/([1-9]\d{3})$/;
const SEGMENT_LENGTHS = [2, 2, 4];

/** "2027-01-05" -> "01/05/2027". Other text is returned unchanged. */
export function isoToUsDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : iso;
}

/** "01/05/2027" -> "2027-01-05", or null when it is not a real calendar date. */
export function usToIsoDate(value: string): string | null {
  const match = US_DATE.exec(value.trim());
  if (!match) return null;
  const [, month, day, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  // Date rolls 02/30 over into March, so only a real date comes back unchanged.
  const real = date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
  return real ? `${year}-${month}-${day}` : null;
}

export function usDateError(value: string): string | null {
  if (usToIsoDate(value) !== null) return null;
  return US_DATE.test(value.trim()) ? 'That date does not exist' : FORMAT_MESSAGE;
}

/**
 * Adds the slashes while the user types at the end of the field. Deletions and edits in the
 * middle are kept as typed, so the mask never fights the cursor.
 */
export function maskDateInput(next: string, previous: string): string {
  if (next.length <= previous.length || !next.startsWith(previous)) return next;
  let done = '';
  let segment = 0;
  let current = '';
  for (const char of next) {
    if (/\d/.test(char)) {
      if (current.length === SEGMENT_LENGTHS[segment]) {
        if (segment === 2) break;
        done += `${current}/`;
        segment += 1;
        current = '';
      }
      current += char;
    } else if (char === '/' && segment < 2 && current) {
      done += `${current.padStart(2, '0')}/`;
      segment += 1;
      current = '';
    }
  }
  return done + current;
}
