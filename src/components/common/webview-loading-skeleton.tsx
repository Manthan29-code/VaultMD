import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { spacing } from '@/theme';

interface WebViewRevealContainerProps {
  ready: boolean;
  children: React.ReactNode;
}

const SKELETON_ROWS = [
  { width: '62%' as const, height: 24, marginBottom: spacing.md },
  { width: '94%' as const, height: 14, marginBottom: spacing.xs },
  { width: '88%' as const, height: 14, marginBottom: spacing.xs },
  { width: '76%' as const, height: 14, marginBottom: spacing.lg },
  { width: '48%' as const, height: 18, marginBottom: spacing.sm },
  { width: '92%' as const, height: 14, marginBottom: spacing.xs },
  { width: '84%' as const, height: 14, marginBottom: spacing.xs },
  { width: '68%' as const, height: 14, marginBottom: 0 },
];

/**
 * Hides a booting WebView behind a themed pulsing skeleton and reveals it
 * with a clean native-driver cross-fade + subtle slide once ready.
 */
export function WebViewRevealContainer({ ready, children }: WebViewRevealContainerProps) {
  const theme = useTheme();
  const [contentOpacity] = useState(() => new Animated.Value(0));
  const [contentTranslateY] = useState(() => new Animated.Value(8));
  const [skeletonOpacity] = useState(() => new Animated.Value(1));
  const [pulseAnim] = useState(() => new Animated.Value(0.45));
  const [skeletonVisible, setSkeletonVisible] = useState(true);

  useEffect(() => {
    if (ready) {
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [ready, pulseAnim]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(skeletonOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setSkeletonVisible(false);
      }
    });
  }, [ready, contentOpacity, contentTranslateY, skeletonOpacity]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity: contentOpacity,
            transform: [{ translateY: contentTranslateY }],
          },
        ]}
      >
        {children}
      </Animated.View>

      {skeletonVisible ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.skeletonOverlay,
            {
              backgroundColor: theme.colors.background,
              opacity: skeletonOpacity,
            },
          ]}
        >
          {SKELETON_ROWS.map((row, index) => (
            <Animated.View
              key={index}
              style={[
                styles.skeletonBar,
                {
                  width: row.width,
                  height: row.height,
                  marginBottom: row.marginBottom,
                  backgroundColor: theme.colors.surfaceVariant,
                  opacity: pulseAnim,
                },
              ]}
            />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  skeletonOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  skeletonBar: {
    borderRadius: 8,
  },
});
