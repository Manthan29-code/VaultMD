import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Surface, Text, TextInput, useTheme } from 'react-native-paper';
import { spacing } from '@/theme';

interface FindReplaceBarProps {
  visible: boolean;
  query: string;
  replaceText: string;
  matchCount: number;
  currentMatch: number;
  onChangeQuery: (value: string) => void;
  onChangeReplace: (value: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export function FindReplaceBar({
  visible,
  query,
  replaceText,
  matchCount,
  currentMatch,
  onChangeQuery,
  onChangeReplace,
  onPrev,
  onNext,
  onReplaceOne,
  onReplaceAll,
  onClose,
}: FindReplaceBarProps) {
  const theme = useTheme();

  if (!visible) {
    return null;
  }

  return (
    <Surface
      elevation={2}
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.elevation.level2,
          borderBottomColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.row}>
        <TextInput
          dense
          mode="outlined"
          placeholder="Find..."
          value={query}
          onChangeText={onChangeQuery}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Text variant="labelMedium" style={[styles.counter, { color: theme.colors.onSurfaceVariant }]}>
          {query ? `${currentMatch}/${matchCount}` : '0/0'}
        </Text>
        <IconButton
          icon="chevron-up"
          size={20}
          disabled={matchCount === 0}
          onPress={onPrev}
          accessibilityLabel="Previous match"
          style={styles.iconBtn}
        />
        <IconButton
          icon="chevron-down"
          size={20}
          disabled={matchCount === 0}
          onPress={onNext}
          accessibilityLabel="Next match"
          style={styles.iconBtn}
        />
        <IconButton
          icon="close"
          size={20}
          onPress={onClose}
          accessibilityLabel="Close find and replace"
          style={styles.iconBtn}
        />
      </View>

      <View style={styles.row}>
        <TextInput
          dense
          mode="outlined"
          placeholder="Replace with..."
          value={replaceText}
          onChangeText={onChangeReplace}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button
          compact
          mode="outlined"
          disabled={matchCount === 0}
          onPress={onReplaceOne}
        >
          Replace
        </Button>
        <Button
          compact
          mode="contained-tonal"
          disabled={matchCount === 0}
          onPress={onReplaceAll}
        >
          All
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    flex: 1,
    height: 38,
    fontSize: 14,
  },
  counter: {
    minWidth: 38,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  iconBtn: {
    margin: 0,
  },
});
