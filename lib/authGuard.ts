export const SIGN_IN_ROUTE = '/(auth)/sign-in';
export const HOME_ROUTE = '/';
export const ONBOARDING_ROUTE = '/onboarding';

/** Alias URLs that are not screens themselves; they resolve based on the session. */
const ALIAS_SEGMENTS: readonly string[] = ['login'];

/** Top-level route segments that require a session. Anything else is not a known route. */
const PROTECTED_SEGMENTS: readonly string[] = ['(app)', 'onboarding'];

/** What we know about the signed-in user's household. */
export type MembershipStatus = 'loading' | 'member' | 'none' | 'error';

type GuardInput = {
  hasSession: boolean;
  loading: boolean;
  segments: readonly string[];
  membership?: MembershipStatus;
};

/**
 * Decides where the auth guard should send the user, or null to stay put.
 *
 * - Never redirects while the session is still being restored.
 * - Signed-in users are sent home from the (auth) group and from the /login alias.
 * - Signed-in users known to have no household are sent from the tabs to onboarding.
 *   A failed or pending lookup never sends anyone there.
 * - Signed-out users are sent to sign-in only from known protected routes (the root,
 *   the (app) group and onboarding) or the /login alias. Unknown URLs are left alone so
 *   the not-found screen is shown.
 */
export function getAuthRedirect({ hasSession, loading, segments, membership }: GuardInput): string | null {
  if (loading) return null;

  const first = segments[0];

  if (first === '(auth)') return hasSession ? HOME_ROUTE : null;
  if (first !== undefined && ALIAS_SEGMENTS.includes(first)) {
    return hasSession ? HOME_ROUTE : SIGN_IN_ROUTE;
  }

  const isProtected = first === undefined || PROTECTED_SEGMENTS.includes(first);
  if (!hasSession) return isProtected ? SIGN_IN_ROUTE : null;
  if (first === '(app)' && membership === 'none') return ONBOARDING_ROUTE;
  return null;
}
