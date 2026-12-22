import { Redirect } from 'expo-router';

/** Old URL: settings are part of Account now. */
export default function SettingsRedirect() {
  return <Redirect href="/(app)/family" />;
}
