/** Dev web deployment, used on web only when no page origin or configured URL is available. */
export const DEV_WEB_URL = 'https://homecart-dev.pages.dev';

type Input = {
  platform: string;
  /** window.location.origin on web. */
  origin?: string | null;
  /** EXPO_PUBLIC_WEB_URL. */
  envWebUrl?: string | null;
  /** The app deep link for auth-callback on this install. */
  nativeUrl: string;
};

const webUrl = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim().replace(/\/+$/, '');
  return trimmed && /^https?:\/\//.test(trimmed) ? trimmed : null;
};

/**
 * Where a confirmation or password-reset email link should land. A PKCE code can only be
 * exchanged where the flow started, so web returns to this site and native to the app.
 */
export function authRedirectUrl({ platform, origin, envWebUrl, nativeUrl }: Input): string {
  if (platform !== 'web') return nativeUrl;
  return `${webUrl(origin) ?? webUrl(envWebUrl) ?? DEV_WEB_URL}/auth-callback`;
}
