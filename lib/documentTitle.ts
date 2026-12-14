export const APP_NAME = 'HomeCart';

const TITLES: Readonly<Record<string, string>> = {
  '(auth)/sign-in': 'Sign in',
  '(auth)/sign-up': 'Create account',
  '(auth)/reset-password': 'Reset password',
  login: 'Sign in',
  '(app)/household': 'Household',
  '(app)/lists': 'Shopping',
  '(app)/lists/[id]': 'Shopping list',
  '+not-found': 'Page not found',
};

/** Browser tab title for the given expo-router segments, e.g. "Shopping — HomeCart". */
export function getDocumentTitle(segments: readonly string[]): string {
  const label = TITLES[segments.join('/')];
  return label ? `${label} — ${APP_NAME}` : APP_NAME;
}
