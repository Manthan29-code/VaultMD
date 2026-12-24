import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';
import {
  createCspNonce,
  injectCspNonce,
  isStaleWebViewMessage,
  parseWebViewMessage,
  type AppToWebViewMessage,
  type WebViewToAppMessage,
} from '@/bridge';
import type { WebViewThemePayload } from '@/theme';

interface UseVaultWebViewOptions {
  htmlTemplate: string;
  noteId: string;
  content: string;
  revision: number;
  theme: WebViewThemePayload;
  assets?: Record<string, string>;
  allowRemoteImages?: boolean;
  onMessage?: (msg: WebViewToAppMessage) => void;
}

export function isAllowedWebViewUrl(url: string): boolean {
  return url === 'about:blank' || url.startsWith('data:');
}

export function useVaultWebView({
  htmlTemplate,
  noteId,
  content,
  revision,
  theme,
  assets,
  allowRemoteImages = false,
  onMessage,
}: UseVaultWebViewOptions) {
  const webViewRef = useRef<WebView<object> | null>(null);
  const [isReady, setIsReady] = useState(false);

  const html = useMemo(() => {
    const nonce = createCspNonce();
    return injectCspNonce(htmlTemplate, nonce);
  }, [htmlTemplate]);

  const postToWebView = useCallback((msg: AppToWebViewMessage) => {
    webViewRef.current?.postMessage(JSON.stringify(msg));
  }, []);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    postToWebView({
      type: 'load',
      noteId,
      revision,
      content,
      theme,
      assets,
      allowRemoteImages,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, noteId, revision]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    postToWebView({
      type: 'setAllowRemoteImages',
      noteId,
      revision,
      allowRemoteImages,
    });
  }, [isReady, noteId, revision, allowRemoteImages, postToWebView]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    postToWebView({
      type: 'setTheme',
      noteId,
      revision,
      theme,
    });
  }, [isReady, noteId, revision, theme, postToWebView]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const msg = parseWebViewMessage(event.nativeEvent.data);
      if (!msg) {
        return;
      }
      if (msg.type === 'ready') {
        setIsReady(true);
      } else if (isStaleWebViewMessage(msg, noteId, revision)) {
        return;
      }
      onMessage?.(msg);
    },
    [noteId, revision, onMessage],
  );

  return {
    webViewRef,
    html,
    isReady,
    postToWebView,
    handleMessage,
  };
}
