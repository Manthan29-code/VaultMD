import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewToAppMessage } from '@/bridge';
import { isAllowedWebViewUrl, useVaultWebView } from '@/components/common/use-vault-webview';
import { EDITOR_HTML } from '@/generated/editor-html';
import { useAppTheme } from '@/theme';

interface MarkdownEditorWebViewProps {
  noteId: string;
  content: string;
  loadRevision: number;
  onContentChange: (content: string) => void;
  onError?: (message: string) => void;
}

export function MarkdownEditorWebView({
  noteId,
  content,
  loadRevision,
  onContentChange,
  onError,
}: MarkdownEditorWebViewProps) {
  const { webViewTheme, paperTheme } = useAppTheme();

  const handleBridgeMessage = useCallback(
    (msg: WebViewToAppMessage) => {
      if (msg.type === 'changed') {
        onContentChange(msg.content);
      } else if (msg.type === 'error') {
        onError?.(msg.message);
      }
    },
    [onContentChange, onError],
  );

  const { webViewRef, html, handleMessage } = useVaultWebView({
    htmlTemplate: EDITOR_HTML,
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
        keyboardDisplayRequiresUserAction={false}
        style={[styles.webview, { backgroundColor: paperTheme.colors.background }]}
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
