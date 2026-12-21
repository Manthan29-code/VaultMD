import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'VaultMD',
  slug: 'vaultmd',
  version: '1.0.0',
  scheme: 'vaultmd',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.vaultmd.app',
  },
  android: {
    package: 'com.vaultmd.app',
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: {
    favicon: './assets/favicon.png',
    bundler: 'metro',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-sharing',
    [
      'expo-sqlite',
      {
        enableFTS: true,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'VaultMD accesses your photos so you can embed images in your notes.',
        cameraPermission: 'VaultMD uses your camera so you can capture and embed photos in your notes.',
        microphonePermission: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
