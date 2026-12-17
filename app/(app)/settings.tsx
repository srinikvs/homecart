import { Redirect } from 'expo-router';

/** Old URL: settings are part of Family & Settings now. */
export default function SettingsRedirect() {
  return <Redirect href="/(app)/family" />;
}
