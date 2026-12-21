import { router } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Button, Menu, Snackbar, Text, useTheme } from 'react-native-paper';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  createCspNonce,
  injectCspNonce,
  parseWebViewMessage,
} from '@/bridge';
import { isAllowedWebViewUrl } from '@/components/common/use-vault-webview';
import { WebViewRevealContainer } from '@/components/common/webview-loading-skeleton';
import { DIAGRAM_HTML } from '@/generated/diagram-html';
import { diagramExportService, diagramSession } from '@/services';
import { spacing, useAppTheme } from '@/theme';

export function DiagramScreen() {
  const theme = useTheme();
  const { webViewTheme } = useAppTheme();
  const webViewRef = useRef<WebView<object> | null>(null);

  const [payload] = useState(() => diagramSession.get());
  const [isReady, setIsReady] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [exportMenuVisible, setExportMenuVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const html = useMemo(() => {
    const nonce = createCspNonce();
    return injectCspNonce(DIAGRAM_HTML, nonce);
  }, []);

  useEffect(() => {
    return () => {
      void ScreenOrientation.unlockAsync();
    };
  }, []);

  useEffect(() => {
    if (!isReady || !payload) return;
    webViewRef.current?.postMessage(
      JSON.stringify({
        type: 'loadDiagram',
        noteId: payload.noteId,
        revision: 1,
        kind: payload.kind,
        source: payload.source,
        svg: payload.svg,
        theme: webViewTheme,
      }),
    );
  }, [isReady, payload, webViewTheme]);

  const handleToggleOrientation = useCallback(async () => {
    try {
      if (isLandscape) {
        await ScreenOrientation.unlockAsync();
        setIsLandscape(false);
      } else {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        setIsLandscape(true);
      }
    } catch {
      setSnackbarMessage('Orientation lock is not supported on this device.');
    }
  }, [isLandscape]);

  const handleRequestExport = useCallback(
    (format: 'png' | 'svg') => {
      setExportMenuVisible(false);
      if (!payload) return;
      webViewRef.current?.postMessage(
        JSON.stringify({
          type: 'exportDiagram',
          noteId: payload.noteId,
          revision: 1,
          format,
        }),
      );
    },
    [payload],
  );

  const handleMessage = useCallback(
    async (event: WebViewMessageEvent) => {
      const msg = parseWebViewMessage(event.nativeEvent.data);
      if (!msg) return;
      if (msg.type === 'ready') {
        setIsReady(true);
      } else if (msg.type === 'diagramExportData' && payload) {
        try {
          await diagramExportService.shareDiagram(msg.format, msg.data, payload.noteTitle);
        } catch (err) {
          setSnackbarMessage(err instanceof Error ? err.message : 'Export failed.');
        }
      } else if (msg.type === 'error') {
        setSnackbarMessage(msg.message);
      }
    },
    [payload],
  );

  if (!payload) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Diagram Viewer" />
        </Appbar.Header>
        <View style={styles.empty}>
          <Text variant="bodyLarge">No diagram selected.</Text>
          <Button mode="contained" onPress={() => router.back()}>
            Back
          </Button>
        </View>
      </View>
    );
  }

  const kindTitle =
    payload.kind === 'graphviz'
      ? 'Graphviz Diagram'
      : payload.kind === 'svg'
        ? 'SVG Graphic'
        : 'Mermaid Diagram';

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction
          onPress={() => {
            void ScreenOrientation.unlockAsync();
            router.back();
          }}
        />
        <Appbar.Content title={kindTitle} subtitle={payload.noteTitle} />
        <Appbar.Action
          icon={isLandscape ? 'phone-rotate-portrait' : 'phone-rotate-landscape'}
          onPress={() => void handleToggleOrientation()}
          accessibilityLabel="Toggle landscape orientation"
        />
        <Menu
          visible={exportMenuVisible}
          onDismiss={() => setExportMenuVisible(false)}
          anchor={
            <Appbar.Action
              icon="export-variant"
              onPress={() => setExportMenuVisible(true)}
              accessibilityLabel="Export diagram"
            />
          }
        >
          <Menu.Item
            leadingIcon="file-image-outline"
            title="Export as PNG"
            onPress={() => handleRequestExport('png')}
          />
          <Menu.Item
            leadingIcon="xml"
            title="Export as SVG"
            onPress={() => handleRequestExport('svg')}
          />
        </Menu>
      </Appbar.Header>

      <WebViewRevealContainer ready={isReady}>
        <WebView<object>
          ref={webViewRef}
          source={{ html }}
          originWhitelist={['about:blank', 'data:*']}
          onShouldStartLoadWithRequest={(request) => isAllowedWebViewUrl(request.url)}
          onMessage={(e) => void handleMessage(e)}
          javaScriptEnabled
          domStorageEnabled={false}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          style={[styles.webview, { backgroundColor: theme.colors.background }]}
        />
      </WebViewRevealContainer>

      <Snackbar
        visible={snackbarMessage !== null}
        onDismiss={() => setSnackbarMessage(null)}
        duration={3000}
      >
        {snackbarMessage ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
});
