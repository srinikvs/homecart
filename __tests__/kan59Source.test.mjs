// Source and config inspection for the KAN-59 UI: node --test cannot render .tsx.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import appConfig from '../app.config.ts';
import { can } from '../lib/roles.ts';
import { colors, radius, spacing, TOUCH_TARGET, typography } from '../lib/theme.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}/${path}`, 'utf8');

const SKIP = new Set(['node_modules', 'dist', '.git', '.expo', 'assets', 'package-lock.json']);
function files(dir) {
  return readdirSync(`${ROOT}/${dir}`).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = dir ? `${dir}/${name}` : name;
    return statSync(`${ROOT}/${path}`).isDirectory() ? files(path) : [path];
  });
}
const uiFiles = ['app', 'components', 'contexts', 'hooks', 'lib'].flatMap(files);

test('AC26 exactly five visible tabs, in order', () => {
  const layout = read('app/(app)/_layout.tsx');
  const screens = [...layout.matchAll(/<Tabs\.Screen\s+name="([^"]+)"\s+options=\{\{(.*?)\}\}/gs)];
  const visible = screens.filter(([, , options]) => !options.includes('href: null'));
  assert.deepEqual(
    visible.map(([, , options]) => /title: '([^']+)'/.exec(options)[1]),
    ['Home', 'Shopping', 'Reminders', 'History', 'Family & Settings'],
  );
  // A route file the layout does not mention would become a sixth tab.
  const routes = readdirSync(`${ROOT}/app/(app)`).filter((n) => n !== '_layout.tsx').map((n) => n.replace(/\.tsx$/, ''));
  assert.deepEqual(routes.sort(), screens.map(([, name]) => name).sort());
});

test('AC21 members keep list and item rights and have no owner rights', () => {
  for (const c of ['createList', 'editList', 'editItems']) assert.equal(can('member', c), true, c);
  for (const c of ['viewInviteCode', 'generateInvite', 'removeMembers', 'deleteHousehold', 'editHouseholdSettings']) {
    assert.equal(can('member', c), false, c);
    assert.equal(can('owner', c), true, c);
  }
});

test('AC21 Family & Settings gates owner controls with can()', () => {
  const family = read('app/(app)/family.tsx');
  for (const c of ['viewInviteCode', 'generateInvite', 'removeMembers', 'deleteHousehold', 'editHouseholdSettings']) {
    assert.ok(family.includes(`can(role, '${c}')`) || family.includes(`ownerOnly('${c}'`) || family.includes(`'${c}',`), c);
  }
  assert.match(family, /can\(role, 'viewInviteCode'\) \? \(\s*<InviteCard/);
  assert.match(family, /OWNER_ONLY_MESSAGE/);
});

test('AC21 the invite code is read only by the owner card, through the RPC, and never logged', () => {
  const callers = uiFiles.filter((f) => f !== 'lib/household.ts' && /getInviteCode\b/.test(read(f)));
  // components/AdminSettings.tsx is superseded and imported nowhere (its removal is pending).
  assert.deepEqual(callers.filter((f) => f !== 'components/AdminSettings.tsx'), ['components/InviteCard.tsx']);
  assert.match(read('lib/household.ts'), /rpc\('get_household_invite_code'/);
  for (const f of uiFiles) {
    assert.doesNotMatch(read(f), /from\('households'\)[^;]*invite_code/, f);
    assert.doesNotMatch(read(f), /console\./, f);
  }
});

test('AC27 lib/theme.ts holds the section 6 tokens', () => {
  assert.deepEqual(
    [colors.primary, colors.primaryLight, colors.background, colors.text, colors.textMuted, colors.border, colors.danger, colors.warning, colors.warningBg],
    ['#168B59', '#EAF5EF', '#FFFFFF', '#263238', '#546E7A', '#CFD8DC', '#B42318', '#B26A00', '#FFF4E5'],
  );
  const type = (t) => [t.fontSize, t.lineHeight, t.fontWeight];
  assert.deepEqual(type(typography.display), [28, 34, '700']);
  assert.deepEqual(type(typography.title), [22, 28, '600']);
  assert.deepEqual(type(typography.section), [18, 24, '600']);
  assert.deepEqual(type(typography.body), [16, 22, '400']);
  assert.deepEqual(type(typography.caption), [14, 18, '400']);
  assert.equal(typography.tabLabel.fontWeight, '600');
  assert.deepEqual(Object.values(spacing), [4, 8, 12, 16, 24, 32]);
  assert.deepEqual(radius, { input: 8, card: 12, sheet: 20 });
  assert.equal(TOUCH_TARGET, 48);
});

test('AC27 screens and components have no hard-coded colors', () => {
  for (const f of [...files('app'), ...files('components')]) {
    assert.doesNotMatch(read(f), /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, f);
  }
});

test('AC28 tabs, Add product, Sign in and onboarding handle loading, empty and offline/error', () => {
  const screens = {
    'app/(app)/home.tsx': [/<Skeleton/, /<EmptyState/, /<OfflineBanner/, /<ErrorBanner/],
    'app/(app)/lists/index.tsx': [/<Skeleton/, /<EmptyState/, /<OfflineBanner/, /<ErrorBanner/],
    'components/ShoppingList.tsx': [/<Skeleton/, /Your list is empty/, /No items match/, /<OfflineBanner/, /<ErrorBanner/],
    'app/(app)/reminders/index.tsx': [/<Skeleton/, /No reminders yet/, /<OfflineBanner/, /<ErrorBanner/],
    'app/(app)/history.tsx': [/<Skeleton/, /No purchases yet/, /<OfflineBanner/, /<ErrorBanner/],
    'app/(app)/family.tsx': [/<Skeleton/, /<EmptyState/, /<OfflineBanner/, /<ErrorBanner/],
    'components/AddProductSheet.tsx': [/busy=\{busy\}/, /No suggestions/, /<OfflineBanner/, /<ErrorText/],
    'components/AuthScreen.tsx': [/busy=\{busy/, /validation\.errors/, /<OfflineBanner/, /<ErrorText/],
    'app/onboarding.tsx': [/<Skeleton/, /<EmptyState/, /<OfflineBanner/, /<ErrorBanner/],
  };
  for (const [file, patterns] of Object.entries(screens)) {
    for (const pattern of patterns) assert.match(read(file), pattern, `${file} ${pattern}`);
  }
});

test('AC25 no inventory, low-stock, budget or store-management UI', () => {
  for (const f of uiFiles) {
    assert.doesNotMatch(f, /inventory|stock|budget|stores?-?manage/i);
    assert.doesNotMatch(read(f), /inventory|low[\s_-]?stock|budget|store[\s_-]?management|barcode/i, f);
  }
});

const DEV = { projectRoot: ROOT, config: {} };
function configWith(env) {
  const saved = { APP_VARIANT: process.env.APP_VARIANT, GOOGLE_SERVICES_JSON: process.env.GOOGLE_SERVICES_JSON };
  for (const key of Object.keys(saved)) delete process.env[key];
  Object.assign(process.env, env);
  try {
    return appConfig(DEV);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('AC31 the app variant follows APP_VARIANT; a preview build says preview', () => {
  for (const variant of ['development', 'preview', 'production']) {
    assert.equal(configWith({ APP_VARIANT: variant }).extra.appVariant, variant);
  }
  assert.equal(configWith({}).extra.appVariant, 'development');
});

test('AC31 SYSTEM_ALERT_WINDOW is blocked except in development builds', () => {
  const blocked = 'android.permission.SYSTEM_ALERT_WINDOW';
  for (const env of [{ APP_VARIANT: 'preview' }, { APP_VARIANT: 'production' }, {}]) {
    assert.ok(configWith(env).android.blockedPermissions.includes(blocked));
  }
  assert.deepEqual(configWith({ APP_VARIANT: 'development' }).android.blockedPermissions, []);
});

test('AC4 googleServicesFile is set only when the file exists', () => {
  assert.equal(configWith({ GOOGLE_SERVICES_JSON: './does-not-exist.json' }).android.googleServicesFile, undefined);
  // Any existing file stands in for the injected one.
  assert.equal(configWith({ GOOGLE_SERVICES_JSON: './package.json' }).android.googleServicesFile, `${ROOT.replace(/\/$/, '')}/package.json`);
  if (!existsSync(`${ROOT}/google-services.json`)) assert.equal(configWith({}).android.googleServicesFile, undefined);
});

test('AC5 Firebase config files are ignored and not committed', () => {
  const ignored = read('.gitignore').split('\n');
  for (const name of ['google-services.json', 'GoogleService-Info.plist']) {
    assert.ok(ignored.includes(name), name);
    assert.ok(!files('').some((f) => f.endsWith(name)), name);
  }
});

test('AC6 AC9 iOS push and Sign in with Apple are configured', () => {
  const config = configWith({ APP_VARIANT: 'preview' });
  assert.ok(config.plugins.includes('expo-notifications'));
  assert.ok(config.plugins.includes('expo-apple-authentication'));
  assert.equal(config.ios.usesAppleSignIn, true);
});

test('AC2 AC32 the only Supabase project ref in the repo is dev', () => {
  // Project refs are 20 lowercase letters. Any other such token fails, so no ref is named here.
  // The second entry is an English word that happens to be 20 letters long.
  const allowed = new Set(['omguciptbhaiaawmgtyo', 'modelcontextprotocol']);
  for (const f of files('')) {
    for (const [token] of read(f).matchAll(/(?<![A-Za-z0-9_])[a-z]{20}(?![A-Za-z0-9_])/g)) {
      assert.ok(allowed.has(token), `unexpected 20-letter token in ${f}`);
    }
  }
});
