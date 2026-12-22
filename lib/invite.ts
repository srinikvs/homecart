const CODE_PATTERN = /^[a-z0-9-]{1,64}$/;

/** A usable invite code from user input or a link parameter, else null. Never logged. */
export function parseInviteCode(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toLowerCase();
  return CODE_PATTERN.test(code) ? code : null;
}

/** App-scheme link on phones; the site's own /join page when a web origin is given. */
export function buildInviteLink(code: string, webOrigin: string | null): string {
  const query = `join?code=${encodeURIComponent(code)}`;
  return webOrigin ? `${webOrigin}/${query}` : `homecart://${query}`;
}

export function inviteMessage(householdName: string, code: string, link: string): string {
  return `Join ${householdName} on RestockBuddy with invite code ${code}\n${link}`;
}
