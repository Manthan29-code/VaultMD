import React, { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewToAppMessage } from '@/bridge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { isAllowedWebViewUrl, useVaultWebView } from '@/components/common/use-vault-webview';
import { PREVIEW_HTML } from '@/generated/preview-html';
import { useAppTheme } from '@/theme';

interface MarkdownPreviewWebViewProps {
  noteId: string;
  content: string;
  loadRevision: number;
  onError?: (message: string) => void;
}

export function MarkdownPreviewWebView({
  noteId,
  content,
  loadRevision,
  onError,
}: MarkdownPreviewWebViewProps) {
  const { webViewTheme, paperTheme } = useAppTheme();
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);

  const handleBridgeMessage = useCallback(
    (msg: WebViewToAppMessage) => {
      if (msg.type === 'openLink') {
        if (/^(https?:|mailto:)/i.test(msg.href)) {
          setPendingExternalUrl(msg.href);
        }
      } else if (msg.type === 'error') {
        onError?.(msg.message);
      }
    },
    [onError],
  );

  const { webViewRef, html, handleMessage } = useVaultWebView({
    htmlTemplate: PREVIEW_HTML,
    noteId,
    content,
    revision: loadRevision,
    theme: webViewTheme,
    onMessage: handleBridgeMessage,
  });

  return (
    <View style={[styles.container, { backgroundColor: paperTheme.colors.background }]}>
      <WebView<object>
        ref={webViewRef}
        source={{ html }}
        originWhitelist={['about:blank', 'data:*']}
        onShouldStartLoadWithRequest={(request) => isAllowedWebViewUrl(request.url)}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        style={[styles.webview, { backgroundColor: paperTheme.colors.background }]}
      />
      <ConfirmDialog
        visible={pendingExternalUrl !== null}
        title="Open external link?"
        message={`Do you want to open this link in your browser?\n\n${pendingExternalUrl ?? ''}`}
        confirmLabel="Open"
        onDismiss={() => setPendingExternalUrl(null)}
        onConfirm={async () => {
          if (pendingExternalUrl) {
            await Linking.openURL(pendingExternalUrl);
          }
        }}
      />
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
});
