import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import WebView, { WebViewMessageEvent } from 'react-native-webview';
import { UNIFIED_EDITOR_HTML } from '../editor/UnifiedEditorHtml';
import { getUnifiedEditorVault, saveUnifiedEditorVault } from '../database/db';

interface UnifiedHtmlEditorProps {
  visible: boolean;
  onClose: () => void;
}

export default function UnifiedHtmlEditor({ visible, onClose }: UnifiedHtmlEditorProps) {
  const webViewRef = React.useRef<React.ElementRef<typeof WebView> | null>(null);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        payload?: string;
      };

      if (message.type === 'NEXUS_EDITOR_READY') {
        const storedVault = getUnifiedEditorVault();
        if (storedVault) {
          webViewRef.current?.injectJavaScript(
            `window.__NEXUS_EDITOR_IMPORT_VAULT__(${JSON.stringify(storedVault)}); true;`
          );
        } else if (typeof message.payload === 'string') {
          // First launch migration: preserve the existing WebView localStorage vault.
          saveUnifiedEditorVault(message.payload);
        }
        return;
      }

      if (
        message.type === 'NEXUS_EDITOR_VAULT_SAVE' &&
        typeof message.payload === 'string'
      ) {
        saveUnifiedEditorVault(message.payload);
      }
    } catch (error) {
      console.warn('Não foi possível sincronizar o cofre do Editor Unificado:', error);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          source={{
            html: UNIFIED_EDITOR_HTML,
            baseUrl: 'https://appassets.androidplatform.net',
          }}
          onMessage={handleMessage}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          allowUniversalAccessFromFileURLs
          mixedContentMode="always"
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
          keyboardDisplayRequiresUserAction={false}
          style={styles.webview}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  webview: {
    flex: 1,
    backgroundColor: '#09090B',
  },
});
