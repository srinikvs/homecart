Draft. Do not merge without Veera.

# KAN-59: HomeCart consumer UI on the KAN-43 backend

UI, plus one new migration file in fix 5 that is **not applied**. No changes to Supabase functions or existing migrations. Nothing was deployed or built with EAS.

## Fix 6: reminder on Edit item

Reported by Veera on 2026-12-17: Edit item had no reminder button. No database or Supabase function changes.

**What it does**

- Edit item now has the same "Set a reminder" switch as Add product, revealing the same schedule fields (Repeat, Day of week or month, Start date MM/DD/YYYY, Notification time on the user's clock).
- Bad dates or times show an inline error and nothing is saved.
- Save waits while reminders load. If they cannot be loaded, a retry is offered and the item can still be saved without touching reminders.

**How a reminder is matched to an item**

Reminders store no item id. A reminder belongs to an item when it has the same list, product name and unit (ignoring case and extra spaces), which is how the list decides two entries are the same. An enabled match is shown first, then the oldest.

**Existing and new reminders**

- No match, switch on: a reminder is created from the item and the entered schedule.
- Match, switch on: that reminder is updated, not duplicated. A changed name, unit, quantity or category is copied to it. Unchanged ones keep the reminder's own values, so a merged list quantity (say 3) does not replace the reminder's quantity (say 1).
- Nothing changed: the reminder is not written, so a snooze, skip or recent run is not undone.
- Match that is switched off: its schedule is loaded with the switch off and a note. Switching it on re-enables it with a new next run.
- Switch turned off: every enabled match is disabled, not deleted. It stays under Disabled on the Reminders screen.
- If the item saves but the reminder fails, the sheet stays open with "The item was saved." and Save can be retried.

**Known limitations**

- The match breaks if an item's name or unit, or a reminder's, is changed anywhere else. It also breaks on a rename here when the reminders could not be loaded.

**Results:** `npm test` 307/307 (16 new in `__tests__/kan59Fix6.test.mjs`), typecheck and lint clean, web export succeeds. Not run on a device or browser. The Expo versioned docs were not fetched (the request was denied); only components already used in the app were added to this screen.

## Fix 5: date format, time zone, unit presets

Requested by Veera on 2026-12-17.

**Dates**

- The reminder start date is entered and shown as MM/DD/YYYY, with slashes added while typing. Impossible dates (such as 02/30/2027) show an inline error.
- The database still stores YYYY-MM-DD (`lib/dates.ts`). Short labels such as "Dec 21" are unchanged.

**Time zone**

- Detected with `expo-localization` on phones and `Intl` on web. It is saved to `profiles.timezone` at first sign-in only if nothing is saved. Family & Settings has an editable "Time zone" field (real IANA names only).
- The zone used is: saved, then device, then household, then UTC internally. The reminder form and list never print "UTC".
- Reminder times are typed and shown on the user's clock, on the reminder screens, Add product and Home. History and purchase times still use the household zone.

**How user and household time zones interact**

- Stored reminders (`start_date`, `time_of_day`, day fields) stay on the **household** clock, because the `process-reminders` function computes repeats from `households.timezone` and was not changed. The app converts on the way in and out.
- Existing reminders are not rewritten. Editing a reminder without touching its schedule keeps the stored schedule and next run.
- The owner-only household time zone control is kept. Family & Settings still shows its value, including "UTC".

**Known limitations**

- **Repeats can move by an hour.** The first run is at the user's local time. Later runs follow the household clock, so if the two zones change clocks differently (for example household `UTC`, user in New York), a 9:00 reminder set in winter fires at 10:00 after the spring change. The app then shows 10:00.
  - Workaround: the owner sets the household time zone to the family's zone before creating reminders. Changing it later also moves existing reminders from their following runs, so check them.
  - Full fix (not in this PR): store a time zone per reminder and use it in `process-reminders`.
- When the conversion crosses midnight, monthly reminders on days 2-30 can be a day off in months shorter than the chosen day.
- Household members can read each other's saved time zone (existing `profiles` read policy). Only the user can change their own.

**Migration (NOT applied):** `supabase/migrations/20251217130000_profile_timezone.sql` adds a nullable `profiles.timezone` with a format check. ITE runs `homecart-migrate-dev` only after Veera approves. Until then the app does not crash: it uses the detected device zone, and saving a zone says it is not available yet.

**Units:** presets are now gallon, dozen, pack, bottle, Lbs, Oz, Kg(s). The custom unit field stays. Stored units are not changed; an existing "L" or "kg" item still shows its unit with no chip selected.

**Build:** `expo-localization` is a new native module (added to `app.config.ts` plugins), so phones need a new development or preview build.

**Results:** `npm test` 291/291 (25 new in `__tests__/kan59Fix5.test.mjs`), typecheck and lint clean, web export succeeds. Not run on a device or browser; Android export not re-run. The Expo versioned docs were not fetched (the request was denied); APIs were checked against the installed packages.

## Summary

- Sign in / sign up with email, Google and Apple; create-or-join household onboarding; invite links.
- Five tabs: Home, Shopping, Reminders, History, Family & Settings, in a navigation bar at the top of the screen (fix 3).
- Add product sheet with suggestions and an optional reminder.
- Design tokens and a component kit; loading, empty, offline and error states.
- Firebase config wiring, iOS push entitlement, preview app variant, SYSTEM_ALERT_WINDOW removed.
- Fix 1 (dev QA, Jira comments 10301 and 10302): working email links and password reset, live reminders, suggestion frequency, secure session storage.

Dev QA of the first build was **FAIL**. The blocking AC9 item (Google and Apple providers off in dev Supabase Auth) is a dev configuration step and is **not** fixed by this PR.

## Navigation

- Routes: `onboarding`, `join`, `auth-callback`, `update-password` (new in fix 1), `(app)/home`, `(app)/family`.
- Shopping keeps the `lists` route. `/settings` and `/household` redirect to Family & Settings and are hidden from the tab bar.
- After sign-in the app opens Home, or onboarding without a household. After a reset link it stays on `update-password` until a password is saved or the user signs out.

## Fix 4: item rows and web icons

From Veera's review of the dev site. UI and build config only.

**Item rows**

- Quantity uses visible "-" and "+" text buttons on either side of the number (48 dp, outlined, same labels and disabled state). The add and reminder sheets share this control, so they change too.
- The separate Edit button is gone. The item name is now a link (primary color, underlined; struck through as well when purchased) that opens the same edit sheet. It is plain text without edit rights and a dimmed, disabled link while the row is saving or offline.
- Delete stays a trash icon with the same label and confirmation sheet.

**Empty squares on web**

- Cause: the web export wrote the icon font to `dist/assets/node_modules/...`. Cloudflare Pages uploads skip `node_modules` folders, so the font was never on the site. The export output was confirmed here; the upload behaviour is from knowledge of the Pages tooling and was not checked against the deploy job or the live site.
- Fix: `metro.config.js` adds an asset plugin (`scripts/webAssetPaths.js`) that writes those assets to `assets/vendor_modules/...` in exports. This also moves the router's images, such as the header back arrow. Dev server URLs are unchanged.
- The root layout also loads the Ionicons font with `useFonts` before showing screens. A load error does not block the app.

**Top navigation review:** no change. By source inspection it sits under the header on web, iOS and Android, applies the top inset when there is no header, and content scrolls below it.

**Results:** `npm test` 266/266 (9 new in `__tests__/kan59Fix4.test.mjs`), typecheck and lint clean, web and Android exports succeed. Not run on a device or browser. The Expo versioned docs were not fetched (the request was denied); APIs were checked against the installed packages.

**Check after the dev deploy:** icons show on https://homecart-dev.pages.dev, and the `.ttf` request returns the font (not a 404 or HTML page).

## Fix 3: navigation at the top

The five-tab bar moved from the bottom to the top on **web, iOS and Android**.

- It sits directly under the page header, which already clears the status bar, notch and Dynamic Island. A screen without a header gets the top safe-area inset on the bar itself. Left and right insets apply in landscape.
- It is outside the scrolling content, so content scrolls below it and never under it. It shows on all five tabs and on the list and reminder detail screens; back buttons and titles are the stack headers as before.
- The row scrolls sideways when the labels do not fit, and keeps the active tab in view. Targets are at least 48 dp, with tab roles and selected state.
- Routes, URLs, order, icons, colors and redirects are unchanged. Pressing the active tab on a detail screen returns to its first screen.
- The bottom tab bar is gone, and screens now pad for the home indicator themselves.
- How: `components/TopNav.tsx` is rendered through `screenLayout`. `tabBarPosition: 'top'` alone would have put the bar above the header.
- On web the tabs are now buttons with the tab role rather than links, so "open in new tab" on them is no longer offered.
- Tests: `__tests__/kan59TopNav.test.mjs` (7 new), covering the tab order, press behaviour and source checks for placement, insets and accessibility. Results are below.

## Before merging

- **Nothing here has been run on a device, simulator or browser by the author.** Logic is unit tested; `.tsx` screens are typechecked, linted, bundled and source-inspected only.
- The Expo versioned docs were not fetched; APIs were checked against the installed packages.

## Fix 1

| # | Item | Status |
| --- | --- | --- |
| 1 | PKCE email links (F2) | Done in code |
| 2 | Live reminders (F4) | Done client-side (refresh, not push) |
| 3 | Suggestion frequency (F5) | Done |
| 4 | Remove unused files (F6) | Done |
| 5 | Secure session storage (F3) | Done in code |
| 6 | This description | Done |

### 1. Email links and password reset

- Sign-up sends `emailRedirectTo` and reset sends `redirectTo`. Web: `<current origin>/auth-callback`. Native: the app link `homecart://auth-callback`, because a PKCE code can only be exchanged where the request started. `EXPO_PUBLIC_WEB_URL` (then the dev site) is used only on web without an origin.
- `auth-callback` reads the code or error, exchanges it, shows a spinner, and on failure a plain message with a link to Sign in. A code is exchanged once even when the Google flow and the screen both receive it; the Google web popup leaves the code to the opening tab.
- A recovery link (reported by supabase-js as `redirectType: 'recovery'`) opens "Set a new password" (new and confirm, at least 6 characters, `updateUser`). The unfinished state survives a reload.

### 2. Reminders update live

- Home and Reminders re-read every 20 seconds while focused and in the foreground, on web window focus and on reconnect (app resume already reloaded). The same refresh re-checks household membership. The Realtime subscription stays.
- For true push, a migration would need: `alter publication supabase_realtime add table public.reminders;` (plus `alter table public.reminders replica identity full;` if DELETE payloads are needed). Apply on **dev only** through `homecart-migrate-dev` after approval.

### 3. Suggestion frequency

Picking a suggestion fills name, category and the usual frequency: weekly for vegetables, milk, eggs, bread; every 3 months for toothbrush and tongue cleaner; monthly for the other common items. Past items with a matching name get the same; others are unchanged. "Set a reminder" stays off until the user turns it on.

### 4. Remove unused files

`components/AdminSettings.tsx`, `components/ItemForm.tsx` and `components/Chip.tsx` were removed and are imported nowhere.

### 5. Secure session storage

- iOS and Android use `expo-secure-store`, split into chunks under the 2048-byte limit; web keeps AsyncStorage.
- A session left in AsyncStorage by an earlier build is moved on first read and deleted.
- Store errors read as signed out.
- The config plugin is in `app.config.ts` with the Face ID text disabled. A new native build is needed.

## Acceptance criteria

"QA pass" means dev QA passed it on the first build; the rest is the author's assessment.

| AC | Status | Notes |
| --- | --- | --- |
| 1 Build | Partly | Tests and exports pass; the APK needs `homecart-build`. |
| 2 Dev backend only | QA pass | |
| 3 No secrets in bundle | QA pass | |
| 4 Android Firebase config | Partly | Wired; needs the injected file and a build. |
| 5 Config not in repo | QA pass | |
| 6 iOS push setup | Partly | Plugin adds `aps-environment`; APNs key and delivery are ITE/device. |
| 7 Token registration | Partly | Client calls `register_push_token`; needs a phone. |
| 8 Push delivery | Not doable in code | Needs a build, a device and the dev backend. |
| 9 Auth providers | **Blocked (QA fail)** | Providers must be enabled on dev Supabase. |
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
| 24 Anonymous blocked | QA pass | |
| 25 MVP scope | QA pass | |
| 26 Five tabs | QA pass | |
| 27 Design tokens | QA pass | |
| 28 States | Done in source | Visual check needs a device. |
| 29 Signed-out routes | Done in code | Guard is unit tested, including the new routes. |
| 30 Realtime | Done in code | Needs two clients on dev. Reminders refresh every 20 s. |
| 31 Build config | Done in config | Confirm on the preview APK. |
| 32 Prod untouched | QA pass | Fix 1 deploys and migrates nothing. |

## Review fixes (first build)

1. MVP is shopping list and reminders only.
2. Loading, empty, offline and error states on the tabs, Add product, sign in and onboarding.
3. Google / Apple sign-in and create-or-join onboarding before the tabs.
4. Locked tokens in `lib/theme.ts` and a kit in `components/ui/`.
5. `android.googleServicesFile` wiring for Android push.

## Section 11 defaults used

Google and Apple plus email (Apple on iPhone only); light mode only; no item notes; invite code plus link, no expiry; section 6 design values; past items before the common list; History "Add again"; one shared list (first list and a picker when there are several; "New list" kept for members and admin); preview variant fixed and SYSTEM_ALERT_WINDOW removed; no prod.

## Build config

- `extra.appVariant` follows `APP_VARIANT` (development, preview, production); unset means development.
- SYSTEM_ALERT_WINDOW is in `android.blockedPermissions` unless `APP_VARIANT=development`.

## New dependencies

`@expo/vector-icons`, `expo-apple-authentication`, `expo-clipboard`, `expo-crypto`, `expo-font`, `expo-network`, `expo-web-browser`, `expo-secure-store` (fix 1); dev: `@types/node` (22.x). React and react-dom stay at 19.3.0.

## Results

| Command | Result |
| --- | --- |
| `npm ci` | succeeded; 3 moderate audit findings |
| `npm test` | 257 passed, 0 failed (219 earlier, 31 new up to fix 2, 7 new in fix 3) |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings |
| `npx expo export --platform android` | exit 0 |
| `npx expo export --platform web` | exit 0 |

## Known limitations

- Only `list_items` is in the Realtime publication. Reminder changes and member removal appear on Home and Reminders within about 20 seconds; other screens update on focus or resume.
- An email link opened on a different device or browser from the request cannot sign in. A sign-up is still confirmed and the user can sign in; a password reset must be requested again from that device.
- Native email links need an installed development or preview build (Expo Go uses a different URL) and do nothing on a computer.
- On iOS the Keychain can keep a session after the app is reinstalled.
- Google sign-in needs a development or preview build, or web.

## Notes for ITE

- **Dev Supabase Auth redirect allow-list:** add `https://homecart-dev.pages.dev/auth-callback` (sign-up and reset on web) and `homecart://auth-callback` (native and OAuth). `homecart://reset-password` is no longer sent. Without these, Supabase sends the link to the Site URL and it will not complete.
- Re-test on dev: sign-up confirmation, password reset, and Google sign-in once enabled.
- Enable the Google and Apple providers on dev Supabase.
- Set `GOOGLE_SERVICES_JSON` in `homecart-build` to the absolute path of the Jenkins secret file.
- Apple: enable the Sign in with Apple capability on the app ID and add `com.srinikvs.homecart` as a client ID.
- Add the APNs key in EAS credentials.
- Optional: the reminders publication change above, dev only, after approval.
