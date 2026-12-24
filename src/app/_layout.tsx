import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { router, type Href } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useIncomingShare } from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UpdateDialog } from '@/components/common/update-dialog';
import { db } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import {
  checkForAppUpdate,
  intentsService,
  reconcileVaultOnStartup,
  type ReleaseUpdateInfo,
} from '@/services';
import { AppThemeProvider, spacing, useAppTheme } from '@/theme';

function IncomingShareListener() {
  const { resolvedSharedPayloads, isResolving, clearSharedPayloads } = useIncomingShare();

  useEffect(() => {
    if (isResolving || resolvedSharedPayloads.length === 0) {
      return;
    }

    const first = resolvedSharedPayloads[0];
    if (first.contentUri) {
      const uri = first.contentUri;
      const name = first.originalName ?? undefined;
      intentsService
        .readExternalUri(uri, name)
        .then((doc) => {
          intentsService.setPendingDocument(doc);
          clearSharedPayloads();
          router.push('/external' as Href);
        })
        .catch(() => {
          clearSharedPayloads();
        });
    } else if (first.value) {
      const doc = intentsService.fromSharedText(first.value, first.originalName ?? undefined);
      intentsService.setPendingDocument(doc);
      clearSharedPayloads();
      router.push('/external' as Href);
    } else {
      clearSharedPayloads();
    }
  }, [resolvedSharedPayloads, isResolving, clearSharedPayloads]);

  return null;
}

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

function AppUpdateChecker() {
  const [availableUpdate, setAvailableUpdate] = useState<ReleaseUpdateInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    checkForAppUpdate()
      .then((result) => {
        if (!cancelled && result.status === 'update-available') {
          setAvailableUpdate(result.release);
        }
      })
      .catch(() => {
        // Offline-first app: silently ignore background update check failures.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <UpdateDialog
      release={availableUpdate}
      onDismiss={() => setAvailableUpdate(null)}
    />
  );
}

function RootStack() {
  const theme = useTheme();
  return (
    <View style={[styles.rootContainer, { backgroundColor: theme.colors.background }]}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="note/[id]" />
        <Stack.Screen name="diagram" />
        <Stack.Screen name="search" />
        <Stack.Screen name="trash" />
        <Stack.Screen name="external" />
        <Stack.Screen name="settings" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <DbBootstrap>
          <IncomingShareListener />
          <AppUpdateChecker />
          <RootStack />
        </DbBootstrap>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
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
