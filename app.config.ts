/// <reference types="node" />
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

type Variant = 'development' | 'preview' | 'production';

/** From APP_VARIANT (set per profile in eas.json); unset means a local development run. */
function appVariant(): Variant {
  const value = process.env.APP_VARIANT;
  return value === 'preview' || value === 'production' ? value : 'development';
}

/**
 * Firebase config for Android push. It is injected at build time (never committed), so it is
 * referenced only when present and builds without it keep working.
 */
function googleServicesFile(projectRoot: string): string | undefined {
  const path = resolve(projectRoot, process.env.GOOGLE_SERVICES_JSON || './google-services.json');
  return existsSync(path) ? path : undefined;
}

export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const firebase = googleServicesFile(projectRoot ?? process.cwd());
  return {
    ...config,
    name: 'RestockBuddy',
    slug: 'homecart',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    scheme: 'homecart',
    plugins: [
      'expo-router',
      'expo-notifications',
      'expo-web-browser',
      'expo-font',
      'expo-localization',
      'expo-apple-authentication',
      // No biometric prompt is used, so no Face ID usage text is declared.
      ['expo-secure-store', { faceIDPermission: false }],
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.srinikvs.homecart',
      usesAppleSignIn: true,
      infoPlist: {
        // The app only uses exempt encryption (HTTPS); declared so TestFlight skips the export prompt.
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: 'com.srinikvs.homecart',
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      // Only the development error overlay needs to draw over other apps. Unless the build
      // is explicitly a development one, the permission is removed.
      blockedPermissions: process.env.APP_VARIANT === 'development' ? [] : ['android.permission.SYSTEM_ALERT_WINDOW'],
      ...(firebase ? { googleServicesFile: firebase } : {}),
    },
    web: {
      favicon: './assets/favicon.png',
    },
    extra: {
      eas: {
        projectId: '28f75cb7-b99b-448c-986a-5b3d10835258',
      },
      appVariant: appVariant(),
    },
    experiments: {
      typedRoutes: true,
    },
  };
};
