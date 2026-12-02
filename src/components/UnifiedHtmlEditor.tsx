import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { UNIFIED_EDITOR_HTML } from '../editor/UnifiedEditorHtml';

interface UnifiedHtmlEditorProps {
  visible: boolean;
  onClose: () => void;
}

export default function UnifiedHtmlEditor({ visible, onClose }: UnifiedHtmlEditorProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <WebView
          source={{
            html: UNIFIED_EDITOR_HTML,
            baseUrl: 'https://appassets.androidplatform.net',
          }}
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
