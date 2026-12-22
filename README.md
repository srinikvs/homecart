# RestockBuddy

KAN-43 MVP: a family-shared shopping list app for Android and iOS.

**Stack:** React Native (Expo SDK 58), TypeScript, [expo-router](https://docs.expo.dev/router/introduction/), and [Supabase](https://supabase.com/) (email, Google and Apple auth, Postgres, Realtime).

## Features (KAN-59 consumer UI)

The MVP is a shared shopping list plus reminders.

- Sign up and sign in with email and password, Google, or Apple (iPhone)
- Onboarding: create a household or join one with an invite code or invite link
- Five tabs: Home, Shopping, Reminders, History, Family & Settings
- Add product sheet with suggestions and an optional reminder
- Loading, empty, offline and error states on every screen
- Member roles; only the Admin sees the invite code or manages the household
- SQL migrations with row-level security (RLS)
- `eas.json` profiles: `development`, `preview` (internal APK), `production`
- Jenkins-friendly `scripts/ci-build.sh` smoke pipeline

## Navigation

| Route | Screen |
| --- | --- |
| `app/(auth)/` | Sign in, sign up, password reset |
| `app/onboarding.tsx` | Create or join a household (signed in, no household) |
| `app/join.tsx` | Invite link target: `homecart://join?code=<code>` |
| `app/auth-callback.tsx` | Target of confirmation and password reset emails, and of OAuth |
| `app/update-password.tsx` | Set a new password after a reset link |
| `app/(app)/home.tsx` | Home |
| `app/(app)/lists/` | Shopping |
| `app/(app)/reminders/` | Reminders |
| `app/(app)/history.tsx` | History |
| `app/(app)/family.tsx` | Family & Settings |

`lib/authGuard.ts` decides between sign in, onboarding and the tabs. The old `/settings` and `/household` URLs redirect to Family & Settings.

## Auth providers

Email and password work out of the box. Google and Apple must be enabled on the **dev** Supabase project (Authentication → Providers); client secrets live only in Supabase.

- Add `homecart://auth-callback` and `https://homecart-dev.pages.dev/auth-callback` to the allowed redirect URLs.
- Confirmation and password reset emails use the same two URLs: web returns to its own origin, native to the app. The PKCE link must be opened in the browser or app that requested it.
- Google uses the Supabase OAuth redirect (PKCE).
- Apple uses native Sign in with Apple, shown on iPhone only. It needs the capability on the app ID and `com.srinikvs.homecart` listed as a client ID in the Supabase Apple provider.

## Design system

`lib/theme.ts` holds the colors, type scale, spacing, radius and touch target; screens use these tokens and no hard-coded colors (checked by `npm test`). The component kit is in `components/ui/`. Light mode only.

## Push configuration

- **Android:** `google-services.json` for `com.srinikvs.homecart` is not committed. `homecart-build` injects it from a Jenkins secret. Set `GOOGLE_SERVICES_JSON` to the **absolute path** of that file (preferred), or place it at the repo root. EAS leaves git-ignored files out of the build upload, so a copy at the root may not reach the build. `app.config.ts` sets `android.googleServicesFile` only when the file exists.
- **iOS:** the `expo-notifications` plugin adds the `aps-environment` entitlement. The APNs key belongs in EAS credentials.

## Prerequisites

- Node.js 20+ and npm
- [Expo Go](https://expo.dev/go) on a device (optional, for quick testing)
- Supabase CLI (optional, for applying migrations): `npm i -g supabase`

## Environment variables

Copy the example file and fill in values from your **dev** Supabase project:

```bash
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Project URL (`https://<ref>.supabase.co`) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Publishable / anon key (never commit real keys) |
| `EXPO_PUBLIC_WEB_URL` | Optional. Web only: base URL for email links when there is no page origin (default: the dev site) |

Use separate Supabase projects for **dev** and **prod**. For EAS builds, set the same variables in the [Expo dashboard](https://expo.dev) per build profile (`development`, `preview`, `production`) so each profile points at the matching Supabase project.

Do **not** commit `.env` files or secrets.

## Supabase setup

1. Create Supabase project(s) for dev and prod.
2. Enable **Email** provider under Authentication → Providers.
3. Apply migrations:

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   Or run the SQL in `supabase/migrations/` manually in the SQL editor.

4. In the Supabase dashboard, confirm `list_items` is enabled for Realtime (the migration adds it to `supabase_realtime`).

### Data model

- `households` — name, unique `invite_code`, creator
- `household_members` — `owner` / `member` roles
- `lists` — per household
- `list_items` — `name`, `qty`, `checked`, `added_by`, timestamps

Members join via `join_household_by_invite(code)` RPC. RLS restricts all reads/writes to the user’s household. The creator becomes the `owner` (admin) member via a trigger; `created_by` defaults to `auth.uid()`.

Migration `20251214120000_household_create_rls.sql` fixes household creation (KAN-43 D1). Apply it to **dev only** (`supabase link --project-ref omguciptbhaiaawmgtyo && supabase db push`) and verify with `supabase/tests/household_rls.sql`.

Migration `20251215120000_fix_household_members_rls_recursion.sql` fixes KAN-50 (`household_members` SELECT returned 500 / `54001 stack depth limit exceeded`): the membership helpers `is_household_member` / `is_list_member` are now `SECURITY DEFINER`, so the policy no longer re-enters itself. Apply to **dev only** and re-run `supabase/tests/household_rls.sql`.

### Fixpack 3 (KAN-43: KAN-47 follow-up, KAN-51 to KAN-54, AC5-AC19)

Migrations (apply to **dev only**, in order, through `homecart-migrate-dev`; never prod):

1. `20251216120000_fixpack3.sql` — household `timezone`; owner-only invite code (column hidden from members, read via `get_household_invite_code` / `regenerate_household_invite_code`); owner-only household update/delete and member removal; `profiles` (display names); preloaded `categories`; `list_items` `quantity`/`unit`/`category_id`/`purchased_by`/`purchased_at`; pending-unique index plus `add_list_item` and `set_item_purchased` RPCs (merge on add, merge on restore); purchase audit trigger; `reminders`, `push_tokens` (+ `register_push_token`) and `notification_preferences`.
2. `20251216120100_reminders_cron.sql` — pg_cron job calling the `process-reminders` Edge Function every 5 minutes. Needs Vault secrets `project_url` and `reminders_cron_secret` (same value as the function secret `CRON_SECRET`); none are stored in the repo.

Then run `supabase/tests/household_rls.sql` and `supabase/tests/fixpack3_rls.sql` (both roll back) and deploy the functions in `supabase/functions/`: `process-reminders` (cron secret auth) and `notify` (user JWT; push on item added / purchased).

CORS (KAN-55): both functions use `supabase/functions/_shared/cors.ts`. OPTIONS preflights are answered first, and every response (errors included) echoes an allowed `Origin` with `Vary: Origin` (never `*`). Allowed: `https://homecart-dev.pages.dev`, `http://localhost` on any port, and any origins listed in the optional function secret `WEB_ORIGINS` (comma-separated, e.g. the production web origin). Functions must be redeployed for changes to take effect.

Roles (KAN-53, owner decision 2026-12-14): members can create and edit lists and items. Only the admin (owner) can see or generate the invite code, remove members, change household settings and delete the household. This is enforced in RLS/RPC and mirrored in the UI by `lib/roles.ts`.

### TestFlight feedback (build 1.0.0 (3))

Migrations (apply to dev first through `homecart-migrate-dev`):

1. `20261222120000_indian_groceries_category.sql` adds the "Indian Groceries" category.
2. `20261222120100_item_expiry.sql` adds `list_items.expires_on` / `used_up_at`. Until it is applied, the app hides everything about expiry.

Push delivery goes through the `PushProvider` interface (`supabase/functions/_shared/notifications.ts`): `ExpoPushProvider` for real sends and `FakePushProvider` for tests. Receiving pushes on a device needs an EAS development or preview build; Expo Go and web only exercise the plumbing.

Shared pure logic (recurrence and time zones, reminder planning, merge matching, notification planning) lives in `supabase/functions/_shared/` and is re-exported from `lib/` so the app and the Edge Functions use identical code.

## MCP server (KAN-57)

`supabase/functions/mcp` is a Supabase Edge Function that exposes HomeCart as an [MCP](https://modelcontextprotocol.io) server over Streamable HTTP (JSON-RPC 2.0 over POST, JSON replies, stateless). It is a thin layer over the existing tables, RPCs and RLS: no new permissions, no new tables, no owner-only actions, and no service-role key for list or item access (the service role only reads push tokens and preferences, exactly like `notify`).

Tools: `list_households`, `get_list` (read-only helpers), `add_item` (uses `add_list_item`, merges same name and unit), `remove_item`, `update_quantity`, and `checkout`. Items can be addressed by `item_id`, or by `list_id` + `name` (+ `unit`). **Checkout means "we bought these"**: the list's pending items (all, or the given `item_ids`) are marked purchased in one transaction by the new `checkout_list` function (migration `20251217120000_checkout_list.sql`, SECURITY INVOKER, built on `set_item_purchased`). Nothing is deleted and there are no payments.

Behaviour worth knowing:

- **Auth:** `Authorization: Bearer <the user's HomeCart access token>` on every request. The function validates it with `auth.getUser()` and then acts as that user, so RLS decides access. Missing, expired or invalid tokens get HTTP 401 with `WWW-Authenticate` before any tool runs. OAuth discovery is a v2 item.
- **Errors:** business failures are tool results with `isError: true` and `{ code, message }` (`LIST_NOT_FOUND`, `ITEM_NOT_FOUND`, `AMBIGUOUS_ITEM`, `ITEM_ALREADY_PURCHASED`, `NOTHING_TO_CHECK_OUT`, `INVALID_NAME`, `INVALID_QUANTITY`, `UNKNOWN_CATEGORY`, `INVALID_ARGUMENTS`, `RATE_LIMITED`, `INTERNAL_ERROR`). A list or item in another household looks exactly like one that does not exist.
- **Rate limit:** 60 tool calls per minute per user (in memory per function instance).
- **Notifications:** `add_item` sends `item_added`; `checkout` sends one `item_purchased` summary. They reuse `_shared/notifications.ts` and `recipients.ts` and respect preferences. A push failure is logged and never fails the tool call.
- **Logs:** request id, tool name and error class only; never tokens, keys, bodies or invite codes.
- The JSON-RPC layer is implemented directly (`protocol.ts`) rather than with the MCP TypeScript SDK, so it can be unit-tested in Node and has no extra Deno dependency.

Configuration: variable names are listed in `supabase/functions/mcp/.env.example` (names only; values are Supabase function secrets on the **dev** project, never committed). `supabase/config.toml` sets `[functions.mcp] verify_jwt = false` because the function validates the token itself. CORS comes from `_shared/cors.ts` plus the `mcp-session-id` / `mcp-protocol-version` headers.

### Run the server

```bash
# Local: provide the variables from .env.example in a git-ignored env file, then
supabase functions serve mcp --env-file <your-local-env-file>
# Endpoint: http://localhost:54321/functions/v1/mcp

# Dev project (ITE, through Jenkins only; never prod):
#   apply migration 20251217120000_checkout_list.sql via homecart-migrate-dev
#   deploy `mcp` alongside notify and process-reminders via homecart-reminders-dev
# Endpoint: https://<dev-project-ref>.supabase.co/functions/v1/mcp
```

### Connect a client

Get an access token for a **dev** test user (for example by signing in to the dev app, or with supabase-js `signInWithPassword`), keep it in an environment variable such as `HOMECART_ACCESS_TOKEN`, and never paste it into files that are committed. Access tokens expire; refresh and restart the client when you get a 401.

- **MCP Inspector:** `npx @modelcontextprotocol/inspector`, choose transport *Streamable HTTP*, set the URL to the endpoint, add the header `Authorization: Bearer <token>`, then *Connect* and *List Tools*.
- **Cursor:** in `.cursor/mcp.json` (git-ignored) add `{ "mcpServers": { "homecart": { "url": "<endpoint>", "headers": { "Authorization": "Bearer ${env:HOMECART_ACCESS_TOKEN}" } } } }`.
- **Claude Desktop:** it reaches remote servers through the `mcp-remote` bridge. In `claude_desktop_config.json` add a server with `"command": "npx"` and `"args": ["mcp-remote", "<endpoint>", "--header", "Authorization:${AUTH_HEADER}"]`, with `"env": { "AUTH_HEADER": "Bearer <token>" }`. Then ask, for example, "add 2 litres of milk to the Costco list".

### Acceptance criteria: tests versus manual dev check

Run with `npm test` (`__tests__/mcpTools.test.mjs`, `mcpProtocol.test.mjs`, `mcpRepo.test.mjs`). The tests use an in-memory stand-in that hides other households' rows the way RLS does, so real RLS, the database trigger and Realtime still need a check on dev.

| AC | Covered by tests | Manual dev check still needed |
| --- | --- | --- |
| AC1 connect, six tools with schemas | Yes (`initialize`, `tools/list`) | Run once against the dev endpoint with a real token |
| AC2 no or bad token gives 401 | Yes (none, wrong scheme, unknown, tampered, auth error) | Expired real token |
| AC3 list households, no invite code | Yes | Real RLS for B and C on dev |
| AC4 add new item | Yes (result, attribution, push call) | Appears in the app for A and B within 5 s without reload |
| AC5 add merges | Yes | Real `add_list_item` merge, one pending row |
| AC6 add validation | Yes | None |
| AC7 update quantity (id, name, 0) | Yes | None |
| AC8 ambiguous name | Yes | None |
| AC9 remove item | Yes | Disappears from every open app (Realtime, KAN-54) |
| AC10 checkout all | Yes | History shows purchaser and time; real `checkout_list` transaction |
| AC11 partial checkout, skipped | Yes | None |
| AC12 empty checkout | Yes | None |
| AC13 purchased items are history | Yes: `update_quantity` and `remove_item` reject purchased items (by `item_id` or `list_id` + name) with `ITEM_ALREADY_PURCHASED`; the delete itself only matches pending rows | None |
| AC14 household isolation | Yes (against the RLS-like stand-in) | C against H1 ids on dev, nothing changes |
| AC15 member rights, no owner powers | Yes (member B uses all tools; no owner-only inputs exist) | B on dev |
| AC16 attribution | Partly (unknown or forged fields are rejected, names come from the caller) | `added_by` / `purchased_by` set by the `list_items_audit` trigger |
| AC17 notifications | Partly (right event and payload, failure does not fail the call) | Real push on the EAS build, respecting preferences |
| AC18 no secrets | Yes for tool output, errors and the log lines the server writes | Skim the deployed function logs |
| AC19 app unaffected | Yes (existing app tests still pass) | App works as before on dev |
| AC20 prod untouched | No code targets prod | Confirm nothing was deployed or migrated on prod |

## Run locally (Expo Go)

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go. Use the same Wi‑Fi network as your machine.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint (expo config) |
| `npm test` | Node tests: logic, routing, role gating, source and config checks (no `.tsx` rendering) |
| `npx expo export --platform android` / `web` | Check that both platforms bundle |
| `npm start` | Expo dev server |
| `scripts/ci-build.sh` | CI smoke: `npm ci`, typecheck, lint, test, `expo export` |

Optional local EAS preview build (requires `EXPO_TOKEN`):

```bash
EXPO_TOKEN=*** scripts/ci-build.sh --eas-local --platform android
```

## EAS build profiles

See `eas.json`:

- **development** — dev client, internal distribution, simulator iOS / APK Android
- **preview** — internal APK (Android), internal iOS
- **production** — store builds with auto-increment

Update `extra.eas.projectId` in `app.config.ts` after linking the Expo project (`eas init`).

## Manual steps after merge

1. Create **dev** and **prod** Supabase projects; add URL + anon key to `.env` (local) and Expo env per profile (EAS).
2. Apply `supabase/migrations` to each project.
3. Run `eas init` and set the real EAS `projectId` in `app.config.ts`.
4. Configure `EXPO_TOKEN` in Jenkins for optional `--eas-local` builds.
5. Add the auth redirect URLs listed under [Auth providers](#auth-providers) to Supabase Auth.

## CI

Jenkins (macOS agent) should call:

```bash
./scripts/ci-build.sh
```

The smoke path requires no Supabase or Expo secrets.