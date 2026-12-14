# HomeCart

KAN-43 MVP: a family-shared shopping list app for Android and iOS.

**Stack:** React Native (Expo SDK 58), TypeScript, [expo-router](https://docs.expo.dev/router/introduction/), and [Supabase](https://supabase.com/) (email + password auth, Postgres, Realtime).

## Features (this PR)

- Sign up, sign in, sign out, and password reset
- Session persisted with AsyncStorage + Supabase auth
- Households with invite codes and member roles
- Shared shopping lists and items (add, check, delete)
- Realtime updates on list items via Supabase Realtime
- SQL migrations with row-level security (RLS)
- `eas.json` profiles: `development`, `preview` (internal APK), `production`
- Jenkins-friendly `scripts/ci-build.sh` smoke pipeline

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

Push delivery goes through the `PushProvider` interface (`supabase/functions/_shared/notifications.ts`): `ExpoPushProvider` for real sends and `FakePushProvider` for tests. Receiving pushes on a device needs an EAS development or preview build; Expo Go and web only exercise the plumbing.

Shared pure logic (recurrence and time zones, reminder planning, merge matching, notification planning) lives in `supabase/functions/_shared/` and is re-exported from `lib/` so the app and the Edge Functions use identical code.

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
| `npm test` | Node smoke tests |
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
5. Configure password reset redirect URL in Supabase Auth (`homecart://reset-password`) if using deep links.

## CI

Jenkins (macOS agent) should call:

```bash
./scripts/ci-build.sh
```

The smoke path requires no Supabase or Expo secrets.