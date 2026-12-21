import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Icon, Searchbar, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { notesService } from '@/services';
import { radius, spacing } from '@/theme';

function HighlightedSnippet({ snippet }: { snippet: string }) {
  const theme = useTheme();
  const segments = useMemo(() => {
    const parts: { text: string; highlighted: boolean }[] = [];
    const regex = /\[\[HL\]\]([\s\S]*?)\[\[\/HL\]\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(snippet)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ text: snippet.slice(lastIndex, match.index), highlighted: false });
      }
      parts.push({ text: match[1], highlighted: true });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < snippet.length) {
      parts.push({ text: snippet.slice(lastIndex), highlighted: false });
    }
    return parts;
  }, [snippet]);

  if (!snippet) {
    return null;
  }

  return (
    <Text variant="bodySmall" numberOfLines={3} style={{ color: theme.colors.onSurfaceVariant }}>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <Text
            key={idx}
            style={{
              backgroundColor: theme.colors.primaryContainer,
              color: theme.colors.onPrimaryContainer,
              fontWeight: '700',
            }}
          >
            {seg.text}
          </Text>
        ) : (
          <Text key={idx}>{seg.text}</Text>
        ),
      )}
    </Text>
  );
}

export function SearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const results = useMemo(() => notesService.searchNotes(query), [query]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Search" />
      </Appbar.Header>

      <View style={styles.searchWrap}>
        <Searchbar
          placeholder="Search note titles and content..."
          value={query}
          onChangeText={setQuery}
          autoFocus
        />
      </View>

      {!query.trim() ? (
        <View style={styles.empty}>
          <Icon source="magnify" size={48} color={theme.colors.onSurfaceVariant} />
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            Type to search across your vault
          </Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.empty}>
          <Icon source="file-search-outline" size={48} color={theme.colors.onSurfaceVariant} />
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            No matching notes found
          </Text>
        </View>
      ) : (
        <View style={styles.listWrap}>
          <FlashList
            data={results}
            keyExtractor={(item) => item.note.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingBottom: insets.bottom + spacing.lg,
            }}
            renderItem={({ item }) => (
              <Surface
                elevation={1}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.colors.elevation.level1,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}
              >
                <TouchableRipple
                  style={styles.cardTap}
                  onPress={() => router.push(`/note/${item.note.id}`)}
                  borderless
                >
                  <View style={styles.cardBody}>
                    <Text variant="titleMedium" numberOfLines={1} style={styles.title}>
                      {item.note.title}
                    </Text>
                    <HighlightedSnippet snippet={item.snippet} />
                  </View>
                </TouchableRipple>
              </Surface>
            )}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  listWrap: {
    flex: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  card: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTap: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cardBody: {
    gap: 4,
  },
  title: {
    fontWeight: '600',
  },
});
