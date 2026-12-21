import type { Material3Scheme } from '@pchmn/expo-material3-theme';
import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export type ThemePreference = 'system' | 'light' | 'dark' | 'oled';

export const FALLBACK_SOURCE_COLOR = '#4A638D';

export const FALLBACK_LIGHT_SCHEME: Partial<Material3Scheme> = {
  primary: '#415E91',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D7E2FF',
  onPrimaryContainer: '#001B3E',
  secondary: '#565E71',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#DAE2F9',
  onSecondaryContainer: '#131C2B',
  tertiary: '#705575',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FAD8FD',
  onTertiaryContainer: '#28132E',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#410002',
  background: '#F9F9FF',
  onBackground: '#191C20',
  surface: '#F9F9FF',
  onSurface: '#191C20',
  surfaceVariant: '#E0E2EC',
  onSurfaceVariant: '#44474E',
  outline: '#74777F',
  outlineVariant: '#C4C6D0',
  surfaceDisabled: 'rgba(25, 28, 32, 0.12)',
  onSurfaceDisabled: 'rgba(25, 28, 32, 0.38)',
  inverseSurface: '#2E3036',
  inverseOnSurface: '#F0F0F7',
  inversePrimary: '#ABC7FF',
};

export const FALLBACK_DARK_SCHEME: Partial<Material3Scheme> = {
  primary: '#ABC7FF',
  onPrimary: '#0A305F',
  primaryContainer: '#274777',
  onPrimaryContainer: '#D7E2FF',
  secondary: '#BEC6DC',
  onSecondary: '#283041',
  secondaryContainer: '#3E4759',
  onSecondaryContainer: '#DAE2F9',
  tertiary: '#DDBCE0',
  onTertiary: '#3F2844',
  tertiaryContainer: '#573E5C',
  onTertiaryContainer: '#FAD8FD',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  background: '#111318',
  onBackground: '#E2E2E9',
  surface: '#111318',
  onSurface: '#E2E2E9',
  surfaceVariant: '#44474E',
  onSurfaceVariant: '#C4C6D0',
  outline: '#8E9099',
  outlineVariant: '#44474E',
  surfaceDisabled: 'rgba(226, 226, 233, 0.12)',
  onSurfaceDisabled: 'rgba(226, 226, 233, 0.38)',
  inverseSurface: '#E2E2E9',
  inverseOnSurface: '#2E3036',
  inversePrimary: '#415E91',
};

export interface WebViewThemePayload {
  isDark: boolean;
  isOled: boolean;
  background: string;
  surface: string;
  surfaceVariant: string;
  text: string;
  mutedText: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  outline: string;
  outlineVariant: string;
  error: string;
  errorContainer: string;
}

export function buildPaperTheme(
  scheme: Material3Scheme | undefined,
  mode: 'light' | 'dark' | 'oled',
): MD3Theme {
  if (mode === 'light') {
    return {
      ...MD3LightTheme,
      colors: {
        ...MD3LightTheme.colors,
        ...FALLBACK_LIGHT_SCHEME,
        ...scheme,
      },
    };
  }

  const baseDark: MD3Theme = {
    ...MD3DarkTheme,
    colors: {
      ...MD3DarkTheme.colors,
      ...FALLBACK_DARK_SCHEME,
      ...scheme,
    },
  };

  if (mode === 'dark') {
    return baseDark;
  }

  return {
    ...baseDark,
    colors: {
      ...baseDark.colors,
      background: '#000000',
      surface: '#000000',
      surfaceVariant: '#16181D',
      elevation: {
        level0: '#000000',
        level1: '#0A0B0E',
        level2: '#111317',
        level3: '#16181D',
        level4: '#1B1E24',
        level5: '#21242B',
      },
    },
  };
}

export function toWebViewTheme(
  theme: MD3Theme,
  mode: 'light' | 'dark' | 'oled',
): WebViewThemePayload {
  return {
    isDark: mode !== 'light',
    isOled: mode === 'oled',
    background: theme.colors.background,
    surface: mode === 'oled' ? '#0A0B0E' : theme.colors.elevation.level1,
    surfaceVariant: theme.colors.surfaceVariant,
    text: theme.colors.onSurface,
    mutedText: theme.colors.onSurfaceVariant,
    primary: theme.colors.primary,
    onPrimary: theme.colors.onPrimary,
    primaryContainer: theme.colors.primaryContainer,
    outline: theme.colors.outline,
    outlineVariant: theme.colors.outlineVariant,
    error: theme.colors.error,
    errorContainer: theme.colors.errorContainer,
  };
}
