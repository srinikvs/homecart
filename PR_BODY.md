Draft. Do not merge without Veera.

# KAN-43 fixpack 9: rename the app to RestockBuddy and add the iOS encryption flag

Veera renamed the iOS app in App Store Connect to RestockBuddy and asked (2026-12-18, KAN-43 room) for the app display name to match, plus the non-exempt encryption flag for TestFlight.

Config and copy only. No database changes: no SQL migrations added or edited, no database commands run, no changes under `supabase/functions`. Nothing was built, submitted or deployed, and `main` is untouched.

## What changed

**`app.config.ts`**
- `name` is now `'RestockBuddy'` (the display name on the home screen and in stores).
- `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` is added. The app uses only exempt encryption (HTTPS), so TestFlight no longer asks the export-compliance question per build. All existing `ios` properties (`supportsTablet`, `bundleIdentifier`, `usesAppleSignIn`) are kept.

**User-facing copy changed from HomeCart to RestockBuddy**
- Browser tab title suffix (`APP_NAME` in `lib/documentTitle.ts`, so "Shopping — RestockBuddy")
- Sign-in heading: "Sign in to RestockBuddy" (`app/(auth)/sign-in.tsx`)
- Auth screen logo accessibility label (`components/AuthScreen.tsx`)
- Invite share message: "Join <household> on RestockBuddy with invite code ..." (`lib/invite.ts`)
- Android notification channel name (`lib/pushNotifications.ts`)
- README title

## Intentionally unchanged

So EAS, Apple signing, deep links and the backend keep working:
- `slug` (`homecart`), `scheme` (`homecart`, so `homecart://` links still work)
- `ios.bundleIdentifier` and `android.package` (`com.srinikvs.homecart`)
- `extra.eas.projectId` and `APP_VARIANT` handling
- package name, repo name, env variable names, URLs (`homecart-dev.pages.dev`), storage keys (`homecart.*`)
- Everything under `supabase/` (migrations, functions, config). One user-visible fallback string, `'HomeCart'` in `supabase/functions/process-reminders/index.ts` (reminder notification title when a list has no name), is **not** changed because function changes are out of scope. Follow-up if wanted; it needs a function redeploy.
- Internal docs and comments that mention HomeCart (README body, MCP server name `homecart-mcp`, Jenkins job names).

## Tests

- New `__tests__/appConfigRename.test.mjs`: name is `RestockBuddy`; `ios.infoPlist.ITSAppUsesNonExemptEncryption` is `false`; `ios.bundleIdentifier` stays `com.srinikvs.homecart` (plus slug, scheme, android package, EAS project id unchanged).
- Updated `documentTitle.test.mjs` and `listDetailTitle.test.mjs` for the new display string.

Results:
- `npm test`: 319 pass, 0 fail
- `npm run typecheck`: clean
- `npm run lint`: clean

## Before release

- The `name` and `infoPlist` changes only take effect in a new native build; an OTA update will not apply them.
