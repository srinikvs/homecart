import { ExpoConfig, ConfigContext } from 'expo/config';

const IS_DEV = process.env.APP_VARIANT === 'development';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'HomeCart',
  slug: 'homecart',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  scheme: 'homecart',
  plugins: ['expo-router', 'expo-notifications'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.srinikvs.homecart',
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
  },
  web: {
    favicon: './assets/favicon.png',
  },
  extra: {
    eas: {
      projectId: '28f75cb7-b99b-448c-986a-5b3d10835258',
    },
    appVariant: IS_DEV ? 'development' : 'production',
  },
  experiments: {
    typedRoutes: true,
  },
});