export const SIGN_IN_ROUTE = '/(auth)/sign-in';
export const HOME_ROUTE = '/';

type GuardInput = {
  hasSession: boolean;
  loading: boolean;
  segments: readonly string[];
};

/**
 * Decides where the auth guard should send the user, or null to stay put.
 * Signed-out users are sent to sign-in from anywhere outside the (auth) group,
 * including unmatched deep links (segments like ['+not-found'] or []).
 */
export function getAuthRedirect({ hasSession, loading, segments }: GuardInput): string | null {
  if (loading) return null;

  const inAuthGroup = segments[0] === '(auth)';

  if (!hasSession && !inAuthGroup) return SIGN_IN_ROUTE;
  if (hasSession && inAuthGroup) return HOME_ROUTE;
  return null;
}
