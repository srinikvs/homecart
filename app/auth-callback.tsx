import { Redirect } from 'expo-router';

/**
 * OAuth redirect target. lib/socialAuth.ts reads the result from the browser session; this
 * route only exists so the deep link (or web popup URL) resolves to a screen.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
