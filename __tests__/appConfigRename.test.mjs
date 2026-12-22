import assert from 'node:assert/strict';
import test from 'node:test';

import createConfig from '../app.config.ts';

const config = createConfig({ config: {}, projectRoot: '/nonexistent-project-root' });

test('app display name is RestockBuddy', () => {
  assert.equal(config.name, 'RestockBuddy');
});

test('iOS declares ITSAppUsesNonExemptEncryption as false', () => {
  assert.equal(config.ios?.infoPlist?.ITSAppUsesNonExemptEncryption, false);
});

test('iOS bundle identifier and existing iOS properties are preserved', () => {
  assert.equal(config.ios?.bundleIdentifier, 'com.srinikvs.homecart');
  assert.equal(config.ios?.supportsTablet, true);
  assert.equal(config.ios?.usesAppleSignIn, true);
});

test('identifiers that EAS, signing and deep links rely on are unchanged', () => {
  assert.equal(config.slug, 'homecart');
  assert.equal(config.scheme, 'homecart');
  assert.equal(config.android?.package, 'com.srinikvs.homecart');
  assert.equal(config.extra?.eas?.projectId, '28f75cb7-b99b-448c-986a-5b3d10835258');
});
