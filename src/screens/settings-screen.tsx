import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Divider, List, RadioButton, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useAppTheme, type ThemePreference } from '@/theme';

const THEME_OPTIONS: { value: ThemePreference; title: string; description: string }[] = [
  {
    value: 'system',
    title: 'System Default',
    description: 'Follows device appearance and Android dynamic color',
  },
  {
    value: 'light',
    title: 'Light',
    description: 'Material 3 light surface palette',
  },
  {
    value: 'dark',
    title: 'Dark',
    description: 'Material 3 dark surface palette',
  },
  {
    value: 'oled',
    title: 'OLED Black',
    description: 'Pure #000000 background for OLED displays',
  },
];

export function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { preference, resolvedMode, setPreference } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Settings" />
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <List.Section>
          <List.Subheader>Appearance</List.Subheader>
          <RadioButton.Group
            value={preference}
            onValueChange={(value) => setPreference(value as ThemePreference)}
          >
            {THEME_OPTIONS.map((option) => (
              <List.Item
                key={option.value}
                title={option.title}
                description={option.description}
                onPress={() => setPreference(option.value)}
                right={() => <RadioButton value={option.value} />}
              />
            ))}
          </RadioButton.Group>
        </List.Section>

        <Divider />

        <List.Section>
          <List.Subheader>Vault Storage & Privacy</List.Subheader>
          <List.Item
            title="Active Theme Mode"
            description={resolvedMode.toUpperCase()}
            left={(props) => <List.Icon {...props} icon="palette-outline" />}
          />
          <List.Item
            title="Local-First Storage"
            description="Notes are stored as .md files in app documents with SQLite index in vault.db."
            left={(props) => <List.Icon {...props} icon="database-lock-outline" />}
          />
          <List.Item
            title="WebView Isolation"
            description="Strict Content Security Policy active. No network requests from note content."
            left={(props) => <List.Icon {...props} icon="shield-check-outline" />}
          />
        </List.Section>

        <Text
          variant="bodySmall"
          style={[styles.footerNote, { color: theme.colors.onSurfaceVariant }]}
        >
          VaultMD • Foundation Release (Part 1)
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: spacing.xs,
  },
  footerNote: {
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
