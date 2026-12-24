import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  type PanResponderInstance,
  StyleSheet,
  View,
} from 'react-native';
import { Button, IconButton, Surface, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/theme';

export interface ImageViewerPayload {
  src: string;
  alt: string;
}

interface ImageViewerModalProps {
  image: ImageViewerPayload | null;
  onDismiss: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getTouchDistance(
  touches: readonly { pageX: number; pageY: number }[],
): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

interface GestureController {
  scale: number;
  translateX: number;
  translateY: number;
  pinchStartDistance: number;
  pinchStartScale: number;
  panStartX: number;
  panStartY: number;
  isPinching: boolean;
  lastTapAt: number;
  applyTransform: (nextScale: number, nextX: number, nextY: number, animate?: boolean) => void;
}

function ImageViewerContent({
  image,
  onDismiss,
}: {
  image: ImageViewerPayload;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [zoomPercent, setZoomPercent] = useState(100);

  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [translateXAnim] = useState(() => new Animated.Value(0));
  const [translateYAnim] = useState(() => new Animated.Value(0));

  const controllerRef = useRef<GestureController>({
    scale: 1,
    translateX: 0,
    translateY: 0,
    pinchStartDistance: 0,
    pinchStartScale: 1,
    panStartX: 0,
    panStartY: 0,
    isPinching: false,
    lastTapAt: 0,
    applyTransform: () => {},
  });

  const applyTransform = useCallback(
    (nextScale: number, nextX: number, nextY: number, animate = false) => {
      const clampedScale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const { width, height } = Dimensions.get('window');
      const maxOffsetX = Math.max(0, ((clampedScale - 1) * width) / 2);
      const maxOffsetY = Math.max(0, ((clampedScale - 1) * height) / 2);
      const clampedX = clampedScale <= 1 ? 0 : clamp(nextX, -maxOffsetX, maxOffsetX);
      const clampedY = clampedScale <= 1 ? 0 : clamp(nextY, -maxOffsetY, maxOffsetY);

      controllerRef.current.scale = clampedScale;
      controllerRef.current.translateX = clampedX;
      controllerRef.current.translateY = clampedY;
      setZoomPercent(Math.round(clampedScale * 100));

      if (animate) {
        Animated.parallel([
          Animated.spring(scaleAnim, {
            toValue: clampedScale,
            useNativeDriver: true,
            friction: 7,
            tension: 80,
          }),
          Animated.spring(translateXAnim, {
            toValue: clampedX,
            useNativeDriver: true,
            friction: 7,
            tension: 80,
          }),
          Animated.spring(translateYAnim, {
            toValue: clampedY,
            useNativeDriver: true,
            friction: 7,
            tension: 80,
          }),
        ]).start();
      } else {
        scaleAnim.setValue(clampedScale);
        translateXAnim.setValue(clampedX);
        translateYAnim.setValue(clampedY);
      }
    },
    [scaleAnim, translateXAnim, translateYAnim],
  );

  const [panResponder, setPanResponder] = useState<PanResponderInstance | null>(null);

  useEffect(() => {
    const controller = controllerRef.current;
    controller.applyTransform = applyTransform;

    setPanResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            controller.isPinching = true;
            controller.pinchStartDistance = getTouchDistance(touches);
            controller.pinchStartScale = controller.scale;
          } else {
            controller.isPinching = false;
            controller.panStartX = controller.translateX;
            controller.panStartY = controller.translateY;
          }
        },
        onPanResponderMove: (evt, gestureState) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            const dist = getTouchDistance(touches);
            if (!controller.isPinching) {
              controller.isPinching = true;
              controller.pinchStartDistance = dist;
              controller.pinchStartScale = controller.scale;
              return;
            }
            if (controller.pinchStartDistance > 0) {
              const ratio = dist / controller.pinchStartDistance;
              controller.applyTransform(
                controller.pinchStartScale * ratio,
                controller.translateX,
                controller.translateY,
                false,
              );
            }
            return;
          }

          if (!controller.isPinching && controller.scale > 1) {
            controller.applyTransform(
              controller.scale,
              controller.panStartX + gestureState.dx,
              controller.panStartY + gestureState.dy,
              false,
            );
          }
        },
        onPanResponderRelease: (_evt, gestureState) => {
          const wasPinching = controller.isPinching;
          controller.isPinching = false;

          if (
            !wasPinching &&
            Math.abs(gestureState.dx) < 8 &&
            Math.abs(gestureState.dy) < 8
          ) {
            const now = Date.now();
            if (now - controller.lastTapAt < 280) {
              controller.lastTapAt = 0;
              if (controller.scale > 1.1) {
                controller.applyTransform(1, 0, 0, true);
              } else {
                controller.applyTransform(2.5, 0, 0, true);
              }
            } else {
              controller.lastTapAt = now;
            }
          }
        },
      }),
    );
  }, [applyTransform]);

  const handleZoomBy = useCallback(
    (delta: number) => {
      const controller = controllerRef.current;
      const next = clamp(controller.scale + delta, MIN_SCALE, MAX_SCALE);
      applyTransform(next, controller.translateX, controller.translateY, true);
    },
    [applyTransform],
  );

  const handleReset = useCallback(() => {
    applyTransform(1, 0, 0, true);
  }, [applyTransform]);

  return (
    <View style={[styles.container, { backgroundColor: '#000000' }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + spacing.xs,
          },
        ]}
      >
        <IconButton
          icon="close"
          iconColor="#ffffff"
          onPress={onDismiss}
          accessibilityLabel="Close image viewer"
        />
        <Text
          variant="titleMedium"
          numberOfLines={1}
          style={styles.title}
        >
          {image.alt || 'Image'}
        </Text>
        <View style={styles.topSpacer} />
      </View>

      <View style={styles.stage} {...(panResponder?.panHandlers ?? {})}>
        <Animated.View
          style={[
            styles.imageWrapper,
            {
              transform: [
                { translateX: translateXAnim },
                { translateY: translateYAnim },
                { scale: scaleAnim },
              ],
            },
          ]}
        >
          <Image
            source={{ uri: image.src }}
            resizeMode="contain"
            style={styles.image}
          />
        </Animated.View>
      </View>

      <Surface
        elevation={3}
        style={[
          styles.controls,
          {
            bottom: insets.bottom + spacing.md,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <IconButton
          icon="minus"
          size={20}
          disabled={zoomPercent <= 100}
          onPress={() => handleZoomBy(-0.5)}
          accessibilityLabel="Zoom out"
        />
        <Text
          variant="labelLarge"
          style={[styles.zoomBadge, { color: theme.colors.onSurface }]}
        >
          {zoomPercent}%
        </Text>
        <IconButton
          icon="plus"
          size={20}
          disabled={zoomPercent >= 500}
          onPress={() => handleZoomBy(0.5)}
          accessibilityLabel="Zoom in"
        />
        <Button compact onPress={handleReset} disabled={zoomPercent === 100}>
          Reset
        </Button>
      </Surface>
    </View>
  );
}

export function ImageViewerModal({ image, onDismiss }: ImageViewerModalProps) {
  return (
    <Modal
      visible={image !== null}
      animationType="fade"
      onRequestClose={onDismiss}
      statusBarTranslucent
    >
      {image ? (
        <ImageViewerContent
          key={image.src}
          image={image}
          onDismiss={onDismiss}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  title: {
    flex: 1,
    color: '#ffffff',
    textAlign: 'center',
  },
  topSpacer: {
    width: 48,
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  imageWrapper: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  controls: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    paddingHorizontal: spacing.xs,
  },
  zoomBadge: {
    minWidth: 48,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
