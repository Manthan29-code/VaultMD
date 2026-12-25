import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'VaultMD',
  slug: 'vaultmd',
  version: '1.3.0',
  scheme: 'vaultmd',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.vaultmd.app',
    infoPlist: {
      LSSupportsOpeningDocumentsInPlace: false,
      CFBundleDocumentTypes: [
        {
          CFBundleTypeName: 'Markdown Document',
          LSHandlerRank: 'Alternate',
          LSItemContentTypes: ['net.daringfireball.markdown', 'public.plain-text'],
        },
      ],
    },
  },
  android: {
    package: 'com.vaultmd.app',
    versionCode: 13,
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#3D4EB1',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    intentFilters: [
      {
        action: 'VIEW',
        category: ['DEFAULT', 'BROWSABLE'],
        data: [
          { scheme: 'file', mimeType: 'text/markdown' },
          { scheme: 'content', mimeType: 'text/markdown' },
          { scheme: 'file', mimeType: 'text/plain' },
          { scheme: 'content', mimeType: 'text/plain' },
          { scheme: 'file', mimeType: 'text/*' },
          { scheme: 'content', mimeType: 'text/*' },
          { scheme: 'file', mimeType: 'application/octet-stream', pathPattern: '.*\\.md' },
          { scheme: 'content', mimeType: 'application/octet-stream', pathPattern: '.*\\.md' },
          { scheme: 'file', mimeType: 'application/octet-stream', pathPattern: '.*\\.markdown' },
          { scheme: 'content', mimeType: 'application/octet-stream', pathPattern: '.*\\.markdown' },
        ],
      },
    ],
  },
  web: {
    favicon: './assets/favicon.png',
    bundler: 'metro',
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-sharing',
      {
        ios: {
          enabled: true,
          activationRule: {
            supportsText: true,
          },
        },
        android: {
          enabled: true,
          singleShareMimeTypes: ['text/markdown', 'text/plain', 'text/*'],
        },
      },
    ],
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
        cameraPermission:
          'VaultMD uses your camera so you can capture and embed photos in your notes.',
        microphonePermission: false,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          enablePngCrunchInReleaseBuilds: true,
          useLegacyPackaging: true,
        },
      },
    ],
    './plugins/withAndroidSplits',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    githubRepo: 'Manthan29-code/VaultMD',
    eas: {
      projectId: 'c0a086fc-8544-407f-a1aa-f6eb805917af',
    },
  },
});
