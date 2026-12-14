export const SIGN_IN_ROUTE = '/(auth)/sign-in';
export const HOME_ROUTE = '/';

/** Alias URLs that are not screens themselves; they resolve based on the session. */
const ALIAS_SEGMENTS: readonly string[] = ['login'];

/** Top-level route segments that require a session. Anything else is not a known route. */
const PROTECTED_SEGMENTS: readonly string[] = ['(app)'];

type GuardInput = {
  hasSession: boolean;
  loading: boolean;
  segments: readonly string[];
};

/**
 * Decides where the auth guard should send the user, or null to stay put.
 *
 * - Never redirects while the session is still being restored.
 * - Signed-in users are sent home from the (auth) group and from the /login alias.
 * - Signed-out users are sent to sign-in only from known protected routes (the root
 *   and the (app) group) or the /login alias. Unknown URLs (e.g. ['+not-found'] or
 *   ['settings']) are left alone so the not-found screen is shown.
 */
export function getAuthRedirect({ hasSession, loading, segments }: GuardInput): string | null {
  if (loading) return null;

  const first = segments[0];

  if (first === '(auth)') return hasSession ? HOME_ROUTE : null;
  if (first !== undefined && ALIAS_SEGMENTS.includes(first)) {
    return hasSession ? HOME_ROUTE : SIGN_IN_ROUTE;
  }

  const isProtected = first === undefined || PROTECTED_SEGMENTS.includes(first);
  if (!hasSession && isProtected) return SIGN_IN_ROUTE;
  return null;
}
