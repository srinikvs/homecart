Draft. Do not merge without Veera.

# KAN-59: HomeCart consumer UI on the KAN-43 backend

UI only. No changes under `supabase/` (migrations, tests, functions). Nothing was applied, deployed or built with EAS.

## Summary

- Sign in / sign up with email, Google and Apple; create-or-join household onboarding; invite links.
- Five tabs: Home (new), Shopping, Reminders, History, Family & Settings.
- Add product sheet with suggestions and an optional reminder.
- Design tokens and a component kit; loading, empty, offline and error states.
- Firebase config wiring, iOS push entitlement, preview app variant, SYSTEM_ALERT_WINDOW removed.

## Navigation changes

- New: `onboarding`, `join`, `auth-callback`, `(app)/home`, `(app)/family`.
- Shopping keeps the `lists` route. `/settings` and `/household` redirect to Family & Settings and are hidden from the tab bar.
- After sign-in the app opens Home, or onboarding without a household.

## Before merging

- **Nothing here has been run on a device, simulator or browser.** `.tsx` screens are typechecked, linted, bundled and source-inspected only. The planned local web smoke test did not run (the server command was not approved).
- Three superseded files are no longer imported and should be deleted (deletion was not approved during this run): `components/AdminSettings.tsx`, `components/ItemForm.tsx`, `components/Chip.tsx`.
- The Expo versioned docs could not be fetched in this run; APIs were checked against the installed packages' type definitions.

## Acceptance criteria

| AC | Status | Notes |
| --- | --- | --- |
| 1 Build | Partly | Tests pass; the APK needs `homecart-build`. |
| 2 Dev backend only | Partly | The repo names only the dev ref; the URL comes from build env. Inspect the APK. |
| 3 No secrets in bundle | Partly | Only `EXPO_PUBLIC_` URL and anon key are read. Inspect the APK/IPA. |
| 4 Android Firebase config | Partly | Wired; needs the injected file and a build. |
| 5 Config not in repo | Done | Both files are git-ignored. |
| 6 iOS push setup | Partly | Plugin adds `aps-environment`; APNs key and delivery are ITE/device. |
| 7 Token registration | Partly | Client calls `register_push_token`; needs a phone. |
| 8 Push delivery | Not doable in code | Needs a build, a device and the dev backend. |
| 9 Auth providers | Partly | UI and flows are in; providers must be enabled on dev. |
| 10 Create household | Done in code | Verify on dev. |
| 11 Join household | Done in code | Verify on dev. |
| 12 Home data | Done in code | |
| 13 Add and merge | Done in code | Uses `add_list_item`. |
| 14 Purchase and restore | Done in code | Uses `set_item_purchased`. |
| 15 Edit, quantity, delete | Done in code | A write is refused if the quantity changed meanwhile. |
| 16 Attribution | Done in code | |
| 17 Categories | Done in code | Seeded categories in `sort_order`. |
| 18 Reminders CRUD | Done in code | |
| 19 Snooze and skip | Done in code | Editing other fields keeps a snoozed or skipped run. |
| 20 History | Done in code | |
| 21 Invites and roles | Done in code | `can()` in the UI; RLS/RPC still enforce. |
| 22 Notification preferences | Done in code | |
| 23 Household isolation | Backend unchanged | Not re-verified here. |
| 24 Anonymous blocked | Backend unchanged | Not re-verified here. |
| 25 MVP scope | Done | The bundle contains Ionicons glyph names such as `barcode-outline`; there is no such screen, label or route. |
| 26 Five tabs | Done | Rendering needs a device. |
| 27 Design tokens | Done | |
| 28 States | Done in source | Visual check needs a device. |
| 29 Signed-out routes | Done in code | Guard is unit tested; not checked in a browser. |
| 30 Realtime | Done in code | Needs two clients on dev. See the limitations. |
| 31 Build config | Done in config | Confirm on the preview APK. |
| 32 Prod untouched | Done | Nothing deployed or migrated. |

## Review fixes

1. MVP is shopping list and reminders only: no inventory, low-stock, budget or store-management UI.
2. Loading, empty, offline and error states on the tabs, Add product, sign in and onboarding.
3. Google / Apple sign-in and create-or-join onboarding before the tabs.
4. Locked tokens in `lib/theme.ts` and a kit in `components/ui/`.
5. `android.googleServicesFile` wiring for Android push.

## Section 11 defaults used

Google and Apple plus email (Apple on iPhone only); light mode only; no item notes; invite code plus link, no expiry; section 6 design values; past items before the common list; History "Add again"; one shared list (first list and a picker when there are several; "New list" kept for members and admin); preview variant fixed and SYSTEM_ALERT_WINDOW removed; no prod.

## Build config

- `extra.appVariant` follows `APP_VARIANT` (development, preview, production); unset means development.
- SYSTEM_ALERT_WINDOW is in `android.blockedPermissions` unless `APP_VARIANT=development`, where the React Native error overlay uses it. No added dependency is known to need it.

## Known limitations

- Only `list_items` is in the Realtime publication. Reminder changes and member removal show on the next tab focus or app resume. Adding the tables needs a migration (out of scope).
- Password reset cannot be completed in the app: no screen handles the emailed link. This is already true on main.
- Session tokens stay in AsyncStorage. Spec section 9 prefers platform secure storage (to decide with ITE).
- Picking a suggestion fills name and category, not a reminder frequency (the design table is not in the spec text).
- Google sign-in needs a development or preview build, or web; Expo Go uses a different redirect URL.

## New dependencies

`@expo/vector-icons`, `expo-apple-authentication`, `expo-clipboard`, `expo-crypto`, `expo-font`, `expo-network`, `expo-web-browser`; dev: `@types/node` (22.x). React and react-dom stay at 19.3.0.

## Results

| Command | Result |
| --- | --- |
| `npm ci` | succeeded; 3 moderate audit findings |
| `npm test` | 219 passed, 0 failed |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings |
| `npx expo export --platform android` | bundled |
| `npx expo export --platform web` | bundled |

## Notes for ITE

- Set `GOOGLE_SERVICES_JSON` in `homecart-build` to the absolute path of the Jenkins secret file. A git-ignored copy inside the repo may be left out of the EAS upload.
- Enable the Google and Apple providers on dev Supabase. Allow redirects `homecart://auth-callback` and `https://homecart-dev.pages.dev/auth-callback`.
- Apple: enable the Sign in with Apple capability on the app ID and add `com.srinikvs.homecart` as a client ID.
- Add the APNs key in EAS credentials.
- The client now uses the PKCE auth flow; re-check email confirmation and reset links on dev.
