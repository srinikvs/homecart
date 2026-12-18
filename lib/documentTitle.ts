export const APP_NAME = 'RestockBuddy';

/** Shown instead of a generic label while a dynamic title (e.g. a list name) loads. */
export const LOADING_LABEL = 'Loading…';

const TITLES: Readonly<Record<string, string>> = {
  '(auth)/sign-in': 'Sign in',
  '(auth)/sign-up': 'Create account',
  '(auth)/reset-password': 'Reset password',
  login: 'Sign in',
  onboarding: 'Set up your household',
  join: 'Join a household',
  'auth-callback': 'Signing in',
  'update-password': 'Set a new password',
  '(app)/home': 'Home',
  '(app)/lists': 'Shopping',
  '(app)/reminders': 'Reminders',
  '(app)/reminders/edit': 'Reminder',
  '(app)/history': 'History',
  '(app)/family': 'Family & Settings',
  // Old URLs that redirect to Family & Settings.
  '(app)/household': 'Household',
  '(app)/settings': 'Settings',
  '+not-found': 'Page not found',
};

/** Routes whose title is data-driven (the list name). */
const DYNAMIC_ROUTES: readonly string[] = ['(app)/lists/[id]'];

/**
 * Browser tab title for the given expo-router segments, e.g. "Shopping — RestockBuddy".
 * For dynamic routes pass the loaded name; until it is known a neutral placeholder is used.
 */
export function getDocumentTitle(segments: readonly string[], dynamicLabel?: string | null): string {
  const key = segments.join('/');
  if (DYNAMIC_ROUTES.includes(key)) {
    const name = dynamicLabel?.trim();
    return `${name || LOADING_LABEL} — ${APP_NAME}`;
  }
  const label = TITLES[key];
  return label ? `${label} — ${APP_NAME}` : APP_NAME;
}
