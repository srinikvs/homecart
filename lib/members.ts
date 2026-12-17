export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return `${parts[0].charAt(0)}${last.charAt(0)}`.toUpperCase();
}

/**
 * The database names new users after their email local part. Returns the provider name to
 * store instead, or null when the current name was chosen by someone or there is none.
 */
export function displayNameUpdate(current: string, email: string, providerName: string | null | undefined): string | null {
  const name = providerName?.trim();
  if (!name || name === current) return null;
  const fallback = email.split('@')[0];
  return current === fallback || current === 'Member' ? name : null;
}
