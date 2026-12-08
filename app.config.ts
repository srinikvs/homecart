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
  plugins: ['expo-router'],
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
  extra: {
    eas: {
      projectId: '00000000-0000-0000-0000-000000000000',
    },
    appVariant: IS_DEV ? 'development' : 'production',
  },
  experiments: {
    typedRoutes: true,
  },
});