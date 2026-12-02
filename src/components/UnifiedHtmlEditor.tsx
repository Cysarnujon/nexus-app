import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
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
        <View style={styles.header}>
          <Text style={styles.title}>Editor Unificado</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar editor unificado"
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>Fechar</Text>
          </Pressable>
        </View>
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
  header: {
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#18181B',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#3F3F46',
  },
  title: {
    color: '#FAFAFA',
    fontSize: 15,
    fontWeight: '700',
  },
  closeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#27272A',
  },
  closeText: {
    color: '#FAFAFA',
    fontSize: 13,
    fontWeight: '600',
  },
  webview: {
    flex: 1,
    backgroundColor: '#09090B',
  },
});
