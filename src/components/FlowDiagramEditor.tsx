import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { WebView as NativeWebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';
import { getAppMeta, setAppMeta } from '../database/db';
import { mergeWorkspaces, normalizeDocument, normalizeRasterExport, normalizeWorkspace } from '../flow/flowDiagramModel';
import type { FlowDocument } from '../flow/flowDiagramModel';
import { FLOW_DIAGRAM_HTML } from './FlowDiagramDocument';

const STORAGE_KEY = 'flow_diagrams_v1';
const WebView: any = NativeWebView;

interface FlowWorkspace {
  schemaVersion: 1;
  activeDocumentId: string;
  documents: FlowDocument[];
}

function createWorkspace(): FlowWorkspace {
  const document = normalizeDocument({
    id: 'flow-' + Date.now(),
    title: 'Meu primeiro fluxograma',
    nodes: [],
    edges: [],
  });
  return { schemaVersion: 1, activeDocumentId: document.id, documents: [document] };
}

function readWorkspace(): FlowWorkspace {
  try {
    const raw = getAppMeta(STORAGE_KEY);
    if (!raw) return createWorkspace();
    const parsed = JSON.parse(raw) as Partial<FlowWorkspace>;
    const documents = Array.isArray(parsed.documents)
      ? parsed.documents.map((item) => normalizeDocument(item))
      : [];
    if (documents.length === 0) return createWorkspace();
    const activeDocumentId = documents.some((item) => item.id === parsed.activeDocumentId)
      ? String(parsed.activeDocumentId)
      : documents[0].id;
    return { schemaVersion: 1, activeDocumentId, documents };
  } catch {
    return createWorkspace();
  }
}

function safeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'fluxograma';
}

export default function FlowDiagramEditor() {
  const webRef = useRef<any>(null);
  const [workspace, setWorkspace] = useState<FlowWorkspace>(readWorkspace);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const workspaceJson = useMemo(() => JSON.stringify(workspace), [workspace]);

  const loadIntoEditor = useCallback(() => {
    const payload = JSON.stringify(workspaceJson);
    webRef.current?.injectJavaScript(
      'window.NexusFlow && window.NexusFlow.load(' + payload + '); true;'
    );
    setReady(true);
  }, [workspaceJson]);

  const persistWorkspace = useCallback((value: unknown) => {
    try {
      const candidate = value as Partial<FlowWorkspace>;
      const documents = Array.isArray(candidate?.documents)
        ? candidate.documents.map((item) => normalizeDocument(item))
        : [];
      if (documents.length === 0) return;
      const activeDocumentId = documents.some((item) => item.id === candidate.activeDocumentId)
        ? String(candidate.activeDocumentId)
        : documents[0].id;
      const next: FlowWorkspace = { schemaVersion: 1, activeDocumentId, documents };
      setWorkspace(next);
      setAppMeta(STORAGE_KEY, JSON.stringify(next));
      setSaving(false);
    } catch (error) {
      setSaving(false);
      Alert.alert('Falha ao salvar', String(error));
    }
  }, []);

  const shareFile = useCallback(async (name: string, content: string, mimeType: string) => {
    const base = FileSystem.cacheDirectory;
    if (!base) throw new Error('Armazenamento temporário indisponível');
    const uri = base + safeFileName(name) + (mimeType === 'application/pdf' ? '.pdf' : mimeType === 'image/svg+xml' ? '.svg' : '.json');
    await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      await Share.share({ message: uri });
      return;
    }
    await Sharing.shareAsync(uri, { mimeType, dialogTitle: 'Compartilhar ' + name });
  }, []);

  const shareRaster = useCallback(async (payload: unknown) => {
    const raster = normalizeRasterExport(payload);
    const base = FileSystem.cacheDirectory;
    if (!base) throw new Error('Armazenamento temporário indisponível');
    const uri = base + safeFileName(raster.title) + '.' + raster.extension;
    await FileSystem.writeAsStringAsync(uri, raster.base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      await Share.share({ message: uri });
      return;
    }
    await Sharing.shareAsync(uri, {
      mimeType: raster.mimeType,
      dialogTitle: 'Compartilhar ' + raster.title,
    });
  }, []);

  const importWorkspace = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;
    try {
      const raw = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const imported = normalizeWorkspace(raw);
      const next = mergeWorkspaces(workspace, imported);
      setWorkspace(next);
      setAppMeta(STORAGE_KEY, JSON.stringify(next));
      const payload = JSON.stringify(JSON.stringify(next));
      webRef.current?.injectJavaScript(
        'window.NexusFlow && window.NexusFlow.load(' + payload + '); true;'
      );
      Alert.alert(
        'Importação concluída',
        imported.documents.length + ' diagrama(s) adicionado(s). Seus diagramas atuais foram preservados.'
      );
    } catch (error) {
      Alert.alert(
        'Não foi possível importar',
        error instanceof Error ? error.message : String(error)
      );
    }
  }, [workspace]);

  const handleMessage = useCallback(async (event: WebViewMessageEvent) => {
    let message: { type?: string; payload?: any };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message.type === 'importJson') {
      await importWorkspace();
      return;
    }
    if (message.type === 'ready') {
      setReady(true);
      return;
    }
    if (message.type === 'save') {
      setSaving(true);
      persistWorkspace(message.payload);
      return;
    }
    const payload = message.payload || {};
    try {
      if (message.type === 'exportRaster') {
        await shareRaster(payload);
      } else if (message.type === 'exportSvg') {
        await shareFile(payload.title || 'fluxograma', String(payload.svg || ''), 'image/svg+xml');
      } else if (message.type === 'exportPdf') {
        const svg = String(payload.svg || '');
        const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:12px}svg{width:100%;height:auto;max-height:95vh}@page{size:A4 landscape;margin:10mm}</style></head><body>' + svg + '</body></html>';
        const result = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', dialogTitle: 'Compartilhar PDF' });
      } else if (message.type === 'exportJson') {
        await shareFile('nexus-flow-backup', JSON.stringify(payload, null, 2), 'application/json');
      } else if (message.type === 'error') {
        Alert.alert('Nexus Flow', String(payload.message || 'Ocorreu um erro no editor.'));
      }
    } catch (error) {
      Alert.alert('Não foi possível exportar', String(error));
    }
  }, [importWorkspace, persistWorkspace, shareFile, shareRaster]);

  return (
    <View style={styles.container}>
      {!ready && (
        <View style={styles.loading}>
          <ActivityIndicator color="#111827" />
          <Text style={styles.loadingText}>Abrindo editor de fluxogramas…</Text>
        </View>
      )}
      <WebView
        ref={webRef}
        source={{ html: FLOW_DIAGRAM_HTML, baseUrl: 'https://nexus.local/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        mixedContentMode="never"
        setSupportMultipleWindows={false}
        onLoadEnd={loadIntoEditor}
        onMessage={handleMessage}
        style={styles.webview}
        containerStyle={styles.webview}
      />
      {saving && (
        <View pointerEvents="none" style={styles.saving}>
          <Text style={styles.savingText}>Salvando…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  webview: { flex: 1, backgroundColor: '#FFFFFF' },
  loading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  loadingText: { color: '#374151', fontSize: 13 },
  saving: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  savingText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
});
