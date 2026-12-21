import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { reconcileVaultOnStartup } from '@/services';
import { AppThemeProvider, spacing, useAppTheme } from '@/theme';

function DbBootstrap({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const { resolvedMode } = useAppTheme();
  const { success, error } = useMigrations(db, migrations);
  const [reconciled, setReconciled] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);

  useEffect(() => {
    if (!success) {
      return;
    }
    let cancelled = false;

    reconcileVaultOnStartup()
      .then(() => {
        if (!cancelled) {
          setReconciled(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setReconcileError(err instanceof Error ? err.message : 'Startup reconciliation failed.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [success]);

  if (error || reconcileError) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <StatusBar style={resolvedMode === 'light' ? 'dark' : 'light'} />
        <Text variant="titleMedium" style={{ color: theme.colors.error }}>
          Database Initialization Error
        </Text>
        <Text variant="bodyMedium" selectable style={styles.errorText}>
          {error?.message ?? reconcileError}
        </Text>
      </View>
    );
  }

  if (!success || !reconciled) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <StatusBar style={resolvedMode === 'light' ? 'dark' : 'light'} />
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={resolvedMode === 'light' ? 'dark' : 'light'} />
      {children}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <DbBootstrap>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="note/[id]" />
            <Stack.Screen name="diagram" />
            <Stack.Screen name="search" />
            <Stack.Screen name="trash" />
            <Stack.Screen name="settings" />
          </Stack>
        </DbBootstrap>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  errorText: {
    textAlign: 'center',
  },
});
