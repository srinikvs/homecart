import { Redirect } from 'expo-router';

/** Old URL: create/join lives in onboarding; the root guard sends users without a household there. */
export default function HouseholdRedirect() {
  return <Redirect href="/(app)/family" />;
}
