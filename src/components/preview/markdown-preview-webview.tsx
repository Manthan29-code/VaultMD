import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { DiagramKind, WebViewToAppMessage } from '@/bridge';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import {
  ImageViewerModal,
  type ImageViewerPayload,
} from '@/components/common/image-viewer-modal';
import { isAllowedWebViewUrl, useVaultWebView } from '@/components/common/use-vault-webview';
import { WebViewRevealContainer } from '@/components/common/webview-loading-skeleton';
import { PREVIEW_HTML } from '@/generated/preview-html';
import { useAllowRemoteImages } from '@/services';
import { useAppTheme, type WebViewThemePayload } from '@/theme';

export interface MarkdownPreviewHandle {
  scrollToHeading: (line: number) => void;
  prepareExport: () => void;
}

interface MarkdownPreviewWebViewProps {
  noteId: string;
  content: string;
  loadRevision: number;
  assets?: Record<string, string>;
  themeOverride?: WebViewThemePayload;
  onToggleTask?: (line: number, checked: boolean) => void;
  onOpenNoteHref?: (href: string) => void;
  onCopyCode?: (code: string) => void;
  onOpenDiagram?: (payload: { kind: DiagramKind; source: string; svg?: string }) => void;
  onRenderDone?: () => void;
  onExportHtml?: (html: string) => void;
  onError?: (message: string) => void;
}

export const MarkdownPreviewWebView = forwardRef<
  MarkdownPreviewHandle,
  MarkdownPreviewWebViewProps
>(function MarkdownPreviewWebView(
  {
    noteId,
    content,
    loadRevision,
    assets,
    themeOverride,
    onToggleTask,
    onOpenNoteHref,
    onCopyCode,
    onOpenDiagram,
    onRenderDone,
    onExportHtml,
    onError,
  },
  ref,
) {
  const { webViewTheme, paperTheme } = useAppTheme();
  const [allowRemoteImages] = useAllowRemoteImages();
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);
  const [expandedImage, setExpandedImage] = useState<ImageViewerPayload | null>(null);
  const [hasRendered, setHasRendered] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setHasRendered(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const handleBridgeMessage = useCallback(
    (msg: WebViewToAppMessage) => {
      if (msg.type === 'toggleTask') {
        onToggleTask?.(msg.line, msg.checked);
      } else if (msg.type === 'copyCode') {
        onCopyCode?.(msg.code);
      } else if (msg.type === 'openDiagram') {
        const kind: DiagramKind =
          msg.kind === 'graphviz' || msg.kind === 'svg' ? msg.kind : 'mermaid';
        onOpenDiagram?.({ kind, source: msg.source, svg: msg.svg });
      } else if (msg.type === 'openImage') {
        setExpandedImage({ src: msg.src, alt: msg.alt });
      } else if (msg.type === 'renderDone') {
        setHasRendered(true);
        onRenderDone?.();
      } else if (msg.type === 'exportHtml') {
        onExportHtml?.(msg.html);
      } else if (msg.type === 'openLink') {
        if (/^(note:|note-title:)/i.test(msg.href)) {
          onOpenNoteHref?.(msg.href);
        } else if (/^(https?:|mailto:)/i.test(msg.href)) {
          setPendingExternalUrl(msg.href);
        }
      } else if (msg.type === 'error') {
        onError?.(msg.message);
      }
    },
    [onToggleTask, onCopyCode, onOpenDiagram, onRenderDone, onExportHtml, onOpenNoteHref, onError],
  );

  const { webViewRef, html, postToWebView, handleMessage } = useVaultWebView({
    htmlTemplate: PREVIEW_HTML,
    noteId,
    content,
    revision: loadRevision,
    theme: themeOverride ?? webViewTheme,
    assets,
    allowRemoteImages,
    onMessage: handleBridgeMessage,
  });

  useImperativeHandle(
    ref,
    () => ({
      scrollToHeading(line) {
        postToWebView({
          type: 'scrollToHeading',
          noteId,
          revision: loadRevision,
          line,
        });
      },
      prepareExport() {
        postToWebView({
          type: 'prepareExport',
          noteId,
          revision: loadRevision,
        });
      },
    }),
    [noteId, loadRevision, postToWebView],
  );

  return (
    <View style={[styles.container, { backgroundColor: paperTheme.colors.background }]}>
      <WebViewRevealContainer ready={hasRendered}>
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
      </WebViewRevealContainer>
      <ImageViewerModal
        image={expandedImage}
        onDismiss={() => setExpandedImage(null)}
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
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
});
