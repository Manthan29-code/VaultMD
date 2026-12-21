import 'expo-sqlite/localStorage/install';
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { useMaterial3Theme } from '@pchmn/expo-material3-theme';
import { PaperProvider, type MD3Theme } from 'react-native-paper';
import {
  buildPaperTheme,
  FALLBACK_SOURCE_COLOR,
  toWebViewTheme,
  type ThemePreference,
  type WebViewThemePayload,
} from './themes';

const THEME_STORAGE_KEY = 'vaultmd.themePreference';

function readStoredPreference(): ThemePreference {
  try {
    const raw = globalThis.localStorage?.getItem(THEME_STORAGE_KEY);
    if (raw === 'system' || raw === 'light' || raw === 'dark' || raw === 'oled') {
      return raw;
    }
  } catch {
    // Fallback to system when storage is unavailable
  }
  return 'system';
}

function writeStoredPreference(pref: ThemePreference): void {
  try {
    globalThis.localStorage?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore persistence failure in restricted contexts
  }
}

interface AppThemeContextValue {
  preference: ThemePreference;
  resolvedMode: 'light' | 'dark' | 'oled';
  paperTheme: MD3Theme;
  webViewTheme: WebViewThemePayload;
  setPreference: (pref: ThemePreference) => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference);

  const { theme: dynamicTheme } = useMaterial3Theme({
    fallbackSourceColor: FALLBACK_SOURCE_COLOR,
  });

  const resolvedMode: 'light' | 'dark' | 'oled' = useMemo(() => {
    if (preference === 'system') {
      return systemScheme === 'dark' ? 'dark' : 'light';
    }
    return preference;
  }, [preference, systemScheme]);

  const paperTheme = useMemo(() => {
    const scheme = resolvedMode === 'light' ? dynamicTheme.light : dynamicTheme.dark;
    return buildPaperTheme(scheme, resolvedMode);
  }, [dynamicTheme, resolvedMode]);

  const webViewTheme = useMemo(
    () => toWebViewTheme(paperTheme, resolvedMode),
    [paperTheme, resolvedMode],
  );

  const setPreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref);
    writeStoredPreference(pref);
  }, []);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      preference,
      resolvedMode,
      paperTheme,
      webViewTheme,
      setPreference,
    }),
    [preference, resolvedMode, paperTheme, webViewTheme, setPreference],
  );

  return (
    <AppThemeContext.Provider value={value}>
      <PaperProvider theme={paperTheme}>{children}</PaperProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return ctx;
}
