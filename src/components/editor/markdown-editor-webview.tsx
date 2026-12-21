import React, { forwardRef, useCallback, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { AppToWebViewMessage, WebViewToAppMessage } from '@/bridge';
import { isAllowedWebViewUrl, useVaultWebView } from '@/components/common/use-vault-webview';
import { WebViewRevealContainer } from '@/components/common/webview-loading-skeleton';
import { EDITOR_HTML } from '@/generated/editor-html';
import { useAppTheme } from '@/theme';

export type InsertPayload = Omit<Extract<AppToWebViewMessage, { type: 'insert' }>, 'type' | 'noteId' | 'revision'>;
export type FindPayload = Omit<Extract<AppToWebViewMessage, { type: 'find' }>, 'type' | 'noteId' | 'revision'>;

export interface MarkdownEditorHandle {
  insert: (payload: InsertPayload) => void;
  undo: () => void;
  redo: () => void;
  find: (payload: FindPayload) => void;
  scrollToHeading: (line: number) => void;
}

interface MarkdownEditorWebViewProps {
  noteId: string;
  content: string;
  loadRevision: number;
  onContentChange: (content: string) => void;
  onFindResults?: (count: number, current: number) => void;
  onWikilinkSuggest?: (query: string | null, from: number, to: number) => void;
  onError?: (message: string) => void;
}

export const MarkdownEditorWebView = forwardRef<MarkdownEditorHandle, MarkdownEditorWebViewProps>(
  function MarkdownEditorWebView(
    {
      noteId,
      content,
      loadRevision,
      onContentChange,
      onFindResults,
      onWikilinkSuggest,
      onError,
    },
    ref,
  ) {
    const { webViewTheme, paperTheme } = useAppTheme();

    const handleBridgeMessage = useCallback(
      (msg: WebViewToAppMessage) => {
        if (msg.type === 'changed') {
          onContentChange(msg.content);
        } else if (msg.type === 'findResults') {
          onFindResults?.(msg.count, msg.current);
        } else if (msg.type === 'wikilinkSuggest') {
          onWikilinkSuggest?.(msg.query, msg.from, msg.to);
        } else if (msg.type === 'error') {
          onError?.(msg.message);
        }
      },
      [onContentChange, onFindResults, onWikilinkSuggest, onError],
    );

    const { webViewRef, html, isReady, postToWebView, handleMessage } = useVaultWebView({
      htmlTemplate: EDITOR_HTML,
      noteId,
      content,
      revision: loadRevision,
      theme: webViewTheme,
      onMessage: handleBridgeMessage,
    });

    useImperativeHandle(
      ref,
      () => ({
        insert(payload) {
          postToWebView({
            type: 'insert',
            noteId,
            revision: loadRevision,
            ...payload,
          });
        },
        undo() {
          postToWebView({ type: 'undo', noteId, revision: loadRevision });
        },
        redo() {
          postToWebView({ type: 'redo', noteId, revision: loadRevision });
        },
        find(payload) {
          postToWebView({
            type: 'find',
            noteId,
            revision: loadRevision,
            ...payload,
          });
        },
        scrollToHeading(line) {
          postToWebView({
            type: 'scrollToHeading',
            noteId,
            revision: loadRevision,
            line,
          });
        },
      }),
      [noteId, loadRevision, postToWebView],
    );

    return (
      <View style={[styles.container, { backgroundColor: paperTheme.colors.background }]}>
        <WebViewRevealContainer ready={isReady}>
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
        </WebViewRevealContainer>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
});
