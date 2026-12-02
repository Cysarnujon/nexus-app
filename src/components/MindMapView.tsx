import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { VideoView, useVideoPlayer } from 'expo-video';
import { getAppMeta, setAppMeta } from '../database/db';
import {
  EditorBlock,
  EditorTheme,
  createBlock,
  makeId,
  serializeBlocks,
} from '../editor/blocks';
import { persistMediaFile, shareLocalFile } from '../utils/media';
import {
  COLOR_SWATCHES,
  EMOJI_PRESETS,
  LAYOUT_MODES,
  LINE_STYLES,
  MAP_THEMES,
  MINDMAP_SHELL_HTML,
  MapThemeKey,
  MindMapConnection,
  MindMapDoc,
  MindMapNode,
  MindMapNodeGroup,
  MindMapZone,
  NODE_SHAPES,
  canReparentMindMapNode,
  computeAutoLayout,
  optimizeMindMapLayout,
  createTemplateDoc,
  getDescendantNodeIds,
  getVisibleNodeIds,
  toggleMindMapGroupCollapsed,
} from './mindmapEngine';

interface MindMapViewProps {
  theme: EditorTheme;
  geminiApiKey: string;
  onOpenInBrowser?: (url: string, title: string) => void;
  onExportToSpaces: (title: string, serializedContent: string) => void;
}

const STORAGE_KEY = 'prod_mindmaps_v1';
const CUSTOM_TEMPLATES_KEY = 'prod_mindmap_custom_templates_v1';
type SavedMindMapTemplate = { id: string; name: string; doc: MindMapDoc; savedAt: number };

function cloneSavedTemplate(template: SavedMindMapTemplate): MindMapDoc {
  const idMap = new Map(template.doc.nodes.map((node) => [node.id, makeId('mm')]));
  const nodes = template.doc.nodes.map((node) => ({
    ...node,
    id: idMap.get(node.id)!,
    parentId: node.parentId ? (idMap.get(node.parentId) ?? null) : null,
    todos: node.todos?.map((todo) => ({ ...todo, id: makeId('todo') })),
  }));
  const connections = (template.doc.connections ?? []).map((connection) => ({
    ...connection,
    id: makeId('conn'),
    sourceNodeId: idMap.get(connection.sourceNodeId) ?? '',
    targetNodeId: idMap.get(connection.targetNodeId) ?? '',
  })).filter((connection) => connection.sourceNodeId && connection.targetNodeId);
  const zones = (template.doc.zones ?? []).map((zone) => ({ ...zone, id: makeId('zone') }));
  return { ...template.doc, id: makeId('doc'), title: template.name, nodes, connections, zones, updatedAt: Date.now() };
}

function NodeAudioPlayer({ uri, theme }: { uri: string; theme: EditorTheme }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  const toggle = async () => {
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      if (status.playing) {
        player.pause();
      } else {
        if (
          status.didJustFinish ||
          (status.duration > 0 && status.currentTime >= status.duration - 0.1)
        ) {
          player.seekTo(0);
        }
        player.play();
      }
    } catch (err) {
      Alert.alert('Erro no áudio', String(err));
    }
  };

  return (
    <TouchableOpacity
      onPress={toggle}
      style={[
        styles.audioChip,
        { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
      ]}
    >
      <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 13 }}>
        {status.playing ? '⏸ Pausar Voz' : '▶ Ouvir Nota de Voz'}
      </Text>
    </TouchableOpacity>
  );
}

function NodeVideoPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
  });
  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: 190, borderRadius: 10, backgroundColor: '#000', marginBottom: 10 }}
      nativeControls
      contentFit="contain"
    />
  );
}

function renderMindMapNote(text: string, theme: EditorTheme) {
  const inline = (value: string, keyPrefix: string) => {
    const parts = value.split(/(\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|`[^`]+`|~~[^~]+~~)/g).filter(Boolean);
    return parts.map((part, index) => {
      let style: any = {};
      let content = part;
      if (part.startsWith('**') && part.endsWith('**')) { style.fontWeight = '800'; content = part.slice(2, -2); }
      else if (part.startsWith('*') && part.endsWith('*')) { style.fontStyle = 'italic'; content = part.slice(1, -1); }
      else if (part.startsWith('__') && part.endsWith('__')) { style.textDecorationLine = 'underline'; content = part.slice(2, -2); }
      else if (part.startsWith('`') && part.endsWith('`')) { style.fontFamily = 'monospace'; style.backgroundColor = theme.surfaceAlt; content = part.slice(1, -1); }
      else if (part.startsWith('~~') && part.endsWith('~~')) { style.textDecorationLine = 'line-through'; content = part.slice(2, -2); }
      return <Text key={keyPrefix + '-' + index} style={style}>{content}</Text>;
    });
  };
  return text.split(/\r?\n/).map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return <Text key={'blank-' + index}>{' '}</Text>;
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) return <Text key={'heading-' + index} style={{ color: theme.text, fontWeight: '900', fontSize: heading[1].length === 1 ? 18 : heading[1].length === 2 ? 16 : 14, marginBottom: 4 }}>{inline(heading[2], 'h' + index)}</Text>;
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bullet) return <Text key={'bullet-' + index} style={{ color: theme.text, fontSize: 14, lineHeight: 21, marginLeft: 6 }}>• {inline(bullet[1], 'b' + index)}</Text>;
    const numbered = /^(\d+)[.)]\s+(.+)$/.exec(trimmed);
    if (numbered) return <Text key={'number-' + index} style={{ color: theme.text, fontSize: 14, lineHeight: 21, marginLeft: 6 }}>{numbered[1]}. {inline(numbered[2], 'n' + index)}</Text>;
    return <Text key={'line-' + index} style={{ color: theme.text, fontSize: 14, lineHeight: 21 }}>{inline(line, 'l' + index)}</Text>;
  });
}

export default function MindMapView({
  theme,
  geminiApiKey,
  onOpenInBrowser,
  onExportToSpaces,
}: MindMapViewProps) {
  const webViewRef = useRef<any>(null);

  const [docs, setDocs] = useState<MindMapDoc[]>(() => {
    try {
      const raw = getAppMeta(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MindMapDoc[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return [createTemplateDoc('blank', 'paper')];
  });

  const [activeDocId, setActiveDocId] = useState<string>(() => docs[0].id);
  const [customTemplates, setCustomTemplates] = useState<SavedMindMapTemplate[]>(() => {
    try { const raw = getAppMeta(CUSTOM_TEMPLATES_KEY); const parsed = raw ? JSON.parse(raw) : []; return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  });
  const [templateSaveVisible, setTemplateSaveVisible] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [undoHistory, setUndoHistory] = useState<Record<string, MindMapDoc[]>>({});
  const [redoHistory, setRedoHistory] = useState<Record<string, MindMapDoc[]>>({});
  const undoStack = undoHistory[activeDocId] ?? [];
  const redoStack = redoHistory[activeDocId] ?? [];

  const [selectedIds, setSelectedIds] = useState<string[]>(() => docs[0].nodes[0]?.id ? [docs[0].nodes[0].id] : []);
  const [selectedNodeAnchor, setSelectedNodeAnchor] = useState<{ x: number; y: number } | null>(null);
  const [mapViewport, setMapViewport] = useState({ width: 0, height: 0 });
  const [contextToolbarVisible, setContextToolbarVisible] = useState(false);
  const [contextMoreVisible, setContextMoreVisible] = useState(false);
  const [addNodeMenuVisible, setAddNodeMenuVisible] = useState(false);
  const [bottomDockVisible, setBottomDockVisible] = useState(true);
  const [connectionMode, setConnectionMode] = useState(false);
  const [pendingDockTool, setPendingDockTool] = useState<{ title: string; shape?: MindMapNode['shape'] } | null>(null);
  const pendingDockToolRef = useRef<{ title: string; shape?: MindMapNode['shape'] } | null>(null);
  const [nodeStylePanelMode, setNodeStylePanelMode] = useState<'color' | 'shape' | null>(null);
  const [styleApplyToBranch, setStyleApplyToBranch] = useState(false);
  const [customNodeColor, setCustomNodeColor] = useState('#4F46E5');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | 'outline'>('map');
  const [presentationIndex, setPresentationIndex] = useState<number | null>(null);
  const [presentationRootId, setPresentationRootId] = useState<string | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [nodeVisitHistory, setNodeVisitHistory] = useState<Record<string, string[]>>({});

  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'favorites' | 'notes' | 'tasks' | 'attachments' | 'links' | 'media' | 'groups'>('all');
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const [mapsModalVisible, setMapsModalVisible] = useState(false);
  const [layoutModalVisible, setLayoutModalVisible] = useState(false);
  const [arrangeModalVisible, setArrangeModalVisible] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [renameGroupId, setRenameGroupId] = useState<string | null>(null);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [lineModalVisible, setLineModalVisible] = useState(false);
  const [editNodeModalVisible, setEditNodeModalVisible] = useState(false);
  const [reattachModalVisible, setReattachModalVisible] = useState(false);
  const [aiImportModalVisible, setAiImportModalVisible] = useState(false);
  const [exportModalVisible, setExportModalVisible] = useState(false);

  const [draftNode, setDraftNode] = useState<MindMapNode | null>(null);
  const [nodeClipboard, setNodeClipboard] = useState<{ nodes: MindMapNode[]; connections: MindMapConnection[] } | null>(null);
  const [draftConnection, setDraftConnection] = useState<MindMapConnection | null>(null);
  const [connectionModalVisible, setConnectionModalVisible] = useState(false);
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
  const [newTodoText, setNewTodoText] = useState('');
  const [aiTopicInput, setAiTopicInput] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiProgressText, setAiProgressText] = useState('');
  const aiAbortControllerRef = useRef<AbortController | null>(null);
  const [importMarkdownText, setImportMarkdownText] = useState('');

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? docs[0],
    [docs, activeDocId]
  );
  const previewNode = previewNodeId ? activeDoc.nodes.find((node) => node.id === previewNodeId) ?? null : null;

  const primaryNodeId = selectedIds[0] ?? activeDoc.nodes[0]?.id ?? '';
  const selectedNode = useMemo(
    () => activeDoc.nodes.find((n) => n.id === primaryNodeId) ?? null,
    [activeDoc.nodes, primaryNodeId]
  );

  useEffect(() => {
    if (!selectedNode?.id) return;
    setNodeVisitHistory((current) => {
      const history = current[activeDoc.id] ?? [];
      if (history[history.length - 1] === selectedNode.id) return current;
      return { ...current, [activeDoc.id]: [...history, selectedNode.id].slice(-60) };
    });
  }, [activeDoc.id, selectedNode?.id]);

  const goToPreviousTopic = () => {
    const history = nodeVisitHistory[activeDoc.id] ?? [];
    if (history.length < 2) return;
    const previousId = history[history.length - 2];
    setNodeVisitHistory((current) => ({ ...current, [activeDoc.id]: history.slice(0, -1) }));
    setSelectedIds([previousId]);
    setHighlightId(previousId);
    webViewRef.current?.injectJavaScript('if (window.focusNode) { window.focusNode(' + JSON.stringify(previousId) + '); } true;');
  };

  const toggleNodeFavorite = (nodeId: string) => {
    const favorites = activeDoc.nodeFavorites ?? [];
    const next = favorites.includes(nodeId) ? favorites.filter((id) => id !== nodeId) : [...favorites, nodeId];
    commitActiveDoc({ ...activeDoc, nodeFavorites: next }, true);
  };


  const moveSelectedNodesBy = (dx: number, dy: number) => {
    const chosen = activeDoc.nodes.filter((node) => selectedIds.includes(node.id));
    if (!chosen.length) {
      Alert.alert('Selecione tópicos', 'Escolha um ou mais tópicos para mover.');
      return;
    }
    // Move each selected topic with its complete descendant branch. A Set
    // prevents double movement when both an ancestor and child are selected.
    const affectedIds = new Set<string>();
    chosen.forEach((node) => {
      affectedIds.add(node.id);
      getDescendantNodeIds(activeDoc.nodes, node.id).forEach((id) => affectedIds.add(id));
    });
    const nodes = activeDoc.nodes.map((node) =>
      affectedIds.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node
    );
    commitActiveDoc({ ...activeDoc, nodes }, true);
  };

  const arrangeSelectedNodes = (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY') => {
    const chosen = activeDoc.nodes.filter((node) => selectedIds.includes(node.id));
    if (chosen.length < 2) {
      Alert.alert('Selecione tópicos', 'Ative a seleção múltipla e escolha pelo menos dois tópicos.');
      return;
    }
    const xs = chosen.map((node) => node.x), ys = chosen.map((node) => node.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
    let ordered = [...chosen];
    if (mode === 'distributeX') ordered.sort((a, b) => a.x - b.x);
    if (mode === 'distributeY') ordered.sort((a, b) => a.y - b.y);
    const first = ordered[0], last = ordered[ordered.length - 1];
    const nextNodes = activeDoc.nodes.map((node) => {
      if (!selectedIds.includes(node.id)) return node;
      if (mode === 'left') return { ...node, x: minX };
      if (mode === 'centerX') return { ...node, x: centerX };
      if (mode === 'right') return { ...node, x: maxX };
      if (mode === 'top') return { ...node, y: minY };
      if (mode === 'centerY') return { ...node, y: centerY };
      if (mode === 'bottom') return { ...node, y: maxY };
      const index = ordered.findIndex((item) => item.id === node.id);
      if (mode === 'distributeX') return { ...node, x: first.x + (last.x - first.x) * index / (ordered.length - 1) };
      return { ...node, y: first.y + (last.y - first.y) * index / (ordered.length - 1) };
    });
    commitActiveDoc({ ...activeDoc, nodes: nextNodes }, true);
  };

  const createZoneFromSelection = () => {
    const chosen = activeDoc.nodes.filter((node) => selectedIds.includes(node.id));
    if (chosen.length === 0) {
      Alert.alert('Selecione tópicos', 'Selecione pelo menos um tópico para criar uma área independente.');
      return;
    }
    const minX = Math.min(...chosen.map((node) => node.x));
    const maxX = Math.max(...chosen.map((node) => node.x));
    const minY = Math.min(...chosen.map((node) => node.y));
    const maxY = Math.max(...chosen.map((node) => node.y));
    const zones = activeDoc.zones ?? [];
    const zone: MindMapZone = {
      id: makeId('zone'),
      title: 'Área ' + (zones.length + 1),
      x: minX - 170,
      y: minY - 100,
      width: Math.max(340, maxX - minX + 340),
      height: Math.max(200, maxY - minY + 200),
      color: COLOR_SWATCHES[zones.length % COLOR_SWATCHES.length],
    };
    commitActiveDoc({ ...activeDoc, zones: [...zones, zone] }, true);
    Alert.alert('Área criada', 'A área foi adicionada atrás dos tópicos. Ela é independente e não altera a hierarquia.');
  };

  const deleteMindMapZone = (zoneId: string) => {
    commitActiveDoc({ ...activeDoc, zones: (activeDoc.zones ?? []).filter((zone) => zone.id !== zoneId) }, true);
  };

  const applyStyleToSelection = () => {
    const source = activeDoc.nodes.find((node) => node.id === primaryNodeId);
    if (!source || selectedIds.length < 2) return;
    const nextNodes = activeDoc.nodes.map((node) => selectedIds.includes(node.id)
      ? { ...node, shape: source.shape, fillColor: source.fillColor, textColor: source.textColor, fontSize: source.fontSize, bold: source.bold, italic: source.italic }
      : node);
    commitActiveDoc({ ...activeDoc, nodes: nextNodes }, true);
  };


  const createNodeGroup = () => {
    if (selectedIds.length < 2) { Alert.alert('Selecione tópicos', 'Ative Multi e selecione pelo menos dois tópicos para criar um grupo.'); return; }
    const name = groupNameDraft.trim() || `Grupo ${(activeDoc.nodeGroups ?? []).length + 1}`;
    const group: MindMapNodeGroup = { id: makeId('grp'), name, color: COLOR_SWATCHES[(activeDoc.nodeGroups ?? []).length % COLOR_SWATCHES.length] };
    const selected = new Set(selectedIds);
    const nodes = activeDoc.nodes.map((node) => selected.has(node.id) ? { ...node, groupId: group.id } as MindMapNode & { groupId: string } : node);
    const populatedGroupIds = new Set(nodes
      .map((node) => (node as MindMapNode & { groupId?: string }).groupId)
      .filter((groupId): groupId is string => !!groupId));
    const nodeGroups = [...(activeDoc.nodeGroups ?? []).filter((existing) => populatedGroupIds.has(existing.id)), group];
    commitActiveDoc({ ...activeDoc, nodes, nodeGroups }, true);
    setGroupNameDraft('');
  };
  const selectNodeGroup = (groupId: string) => {
    const ids = activeDoc.nodes.filter((node) => (node as MindMapNode & { groupId?: string }).groupId === groupId).map((node) => node.id);
    if (!ids.length) return;
    setSelectedIds(ids); setMultiSelectMode(true); setArrangeModalVisible(false);
  };
  const renameNodeGroup = (groupId: string) => {
    const name = groupNameDraft.trim();
    if (!name) { Alert.alert('Nome necessário', 'Digite um nome para o grupo.'); return; }
    const nodeGroups = (activeDoc.nodeGroups ?? []).map((group) => group.id === groupId ? { ...group, name } : group);
    commitActiveDoc({ ...activeDoc, nodeGroups }, true);
    setRenameGroupId(null); setGroupNameDraft('');
  };
  const recolorNodeGroup = (groupId: string, color: string) => {
    const nodeGroups = (activeDoc.nodeGroups ?? []).map((group) => group.id === groupId ? { ...group, color } : group);
    const nodes = activeDoc.nodes.map((node) => (node as MindMapNode & { groupId?: string }).groupId === groupId ? { ...node, fillColor: color } : node);
    commitActiveDoc({ ...activeDoc, nodes, nodeGroups }, true);
  };
  const toggleNodeGroupCollapsed = (groupId: string) => {
    const groups = activeDoc.nodeGroups ?? [];
    const result = toggleMindMapGroupCollapsed(activeDoc.nodes, groups, groupId);
    if (result.nodes === activeDoc.nodes && result.groups === groups) return;
    commitActiveDoc({ ...activeDoc, nodes: result.nodes, nodeGroups: result.groups }, true);
  };
  const moveNodeGroup = (groupId: string, dx: number, dy: number) => {
    const groupRoots = activeDoc.nodes.filter((node) => (node as MindMapNode & { groupId?: string }).groupId === groupId);
    if (!groupRoots.length) return;
    // Move group members and their complete descendant branches together.
    // This prevents children from being visually detached when a parent group moves.
    const affectedIds = new Set<string>();
    groupRoots.forEach((node) => {
      affectedIds.add(node.id);
      getDescendantNodeIds(activeDoc.nodes, node.id).forEach((id) => affectedIds.add(id));
    });
    const nodes = activeDoc.nodes.map((node) =>
      affectedIds.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node
    );
    commitActiveDoc({ ...activeDoc, nodes }, true);
  };
  const dissolveNodeGroup = (groupId: string) => {
    const nodes = activeDoc.nodes.map((node) => {
      if ((node as MindMapNode & { groupId?: string }).groupId !== groupId) return node;
      const { groupId: _groupId, ...rest } = node as MindMapNode & { groupId?: string };
      return rest as MindMapNode;
    });
    commitActiveDoc({ ...activeDoc, nodes, nodeGroups: (activeDoc.nodeGroups ?? []).filter((group) => group.id !== groupId) }, true);
  };

  const persistCustomTemplates = (nextTemplates: SavedMindMapTemplate[]) => {
    setCustomTemplates(nextTemplates);
    setAppMeta(CUSTOM_TEMPLATES_KEY, JSON.stringify(nextTemplates));
  };

  const saveActiveAsTemplate = () => {
    const name = templateName.trim();
    if (!name) { Alert.alert('Nome necessário', 'Digite um nome para o modelo.'); return; }
    const saved: SavedMindMapTemplate = { id: makeId('tpl'), name, doc: JSON.parse(JSON.stringify(activeDoc)), savedAt: Date.now() };
    persistCustomTemplates([saved, ...customTemplates]);
    setTemplateName('');
    setTemplateSaveVisible(false);
    Alert.alert('Modelo salvo', 'Seu mapa foi adicionado à biblioteca de modelos personalizados.');
  };

  const createMapFromSavedTemplate = (template: SavedMindMapTemplate) => {
    const newDoc = cloneSavedTemplate(template);
    persistDocs([newDoc, ...docs]);
    setActiveDocId(newDoc.id);
    setSelectedIds(newDoc.nodes[0]?.id ? [newDoc.nodes[0].id] : []);
    setMapsModalVisible(false);
  };

  const persistDocs = (nextDocs: MindMapDoc[]) => {
    setDocs(nextDocs);
    setAppMeta(STORAGE_KEY, JSON.stringify(nextDocs));
  };

  const commitActiveDoc = (nextDoc: MindMapDoc, pushHistory = true) => {
    if (pushHistory) {
      setUndoHistory((prev) => ({ ...prev, [activeDoc.id]: [...(prev[activeDoc.id] ?? []).slice(-20), activeDoc] }));
      setRedoHistory((prev) => ({ ...prev, [activeDoc.id]: [] }));
    }
    const updated = { ...nextDoc, updatedAt: Date.now() };    persistDocs(docs.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevDoc = undoStack[undoStack.length - 1];
    setRedoHistory((r) => ({
      ...r,
      [activeDoc.id]: [...(r[activeDoc.id] ?? []).slice(-20), activeDoc],
    }));
    setUndoHistory((u) => ({ ...u, [activeDoc.id]: (u[activeDoc.id] ?? []).slice(0, -1) }));
    persistDocs(docs.map((d) => (d.id === prevDoc.id ? prevDoc : d)));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextDoc = redoStack[redoStack.length - 1];
    setUndoHistory((u) => ({ ...u, [activeDoc.id]: [...(u[activeDoc.id] ?? []).slice(-20), activeDoc] }));
    setRedoHistory((r) => ({ ...r, [activeDoc.id]: (r[activeDoc.id] ?? []).slice(0, -1) }));
    persistDocs(docs.map((d) => (d.id === nextDoc.id ? nextDoc : d)));
  };

  const pushToWebView = () => {
    if (viewMode !== 'map') return;
    const visibleSet = getVisibleNodeIds(activeDoc.nodes);
    const groupHidden = new Set<string>();
    for (const group of activeDoc.nodeGroups ?? []) {
      if (!group.collapsed) continue;
      const members = activeDoc.nodes.filter((node) => (node as MindMapNode & { groupId?: string }).groupId === group.id);
      for (const member of members.slice(1)) {
        groupHidden.add(member.id);
        for (const descendantId of getDescendantNodeIds(activeDoc.nodes, member.id)) groupHidden.add(descendantId);
      }
    }
    const hiddenCounts: Record<string, number> = {};
    for (const n of activeDoc.nodes) {
      if (n.collapsed) hiddenCounts[n.id] = getDescendantNodeIds(activeDoc.nodes, n.id).size;
    }

    let focusAllowed: Set<string> | null = null;
    if (focusNodeId) {
      focusAllowed = new Set([focusNodeId, ...getDescendantNodeIds(activeDoc.nodes, focusNodeId)]);
      let cursor = activeDoc.nodes.find((node) => node.id === focusNodeId);
      const visitedParents = new Set<string>();
      while (cursor?.parentId && !visitedParents.has(cursor.parentId)) {
        visitedParents.add(cursor.parentId);
        focusAllowed.add(cursor.parentId);
        cursor = activeDoc.nodes.find((node) => node.id === cursor?.parentId);
      }
    }
    const visibleNodes = activeDoc.nodes
      .filter((n) => visibleSet.has(n.id) && !groupHidden.has(n.id) && (!focusAllowed || focusAllowed.has(n.id)))
      .map((n) => ({ ...n, hiddenCount: hiddenCounts[n.id] ?? 0 }));

    const payload = {
      theme: MAP_THEMES[activeDoc.theme],
      lineStyle: activeDoc.lineStyle,
      selectedIds,
      highlightId,
      zones: activeDoc.zones ?? [],
      nodes: visibleNodes.map((node) => ({ ...node, groupId: (node as MindMapNode & { groupId?: string }).groupId ?? null })),
      connections: (activeDoc.connections ?? []).filter((connection) => visibleSet.has(connection.sourceNodeId) && visibleSet.has(connection.targetNodeId)),
    };

    webViewRef.current?.injectJavaScript(
      `if (window.renderMap) { window.renderMap(${JSON.stringify(payload)}); } true;`
    );
  };

  useEffect(() => {
    pushToWebView();
  }, [activeDoc, selectedIds, highlightId, viewMode, focusNodeId]);

  const handleWebMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as {
        type?: string;
        id?: string;
        x?: number;
        y?: number;
        positions?: { id: string; x: number; y: number }[];
        screenX?: number;
        screenY?: number;
      };
      if (msg.type === 'PREVIEW_NODE' && msg.id) {
        setPreviewNodeId(msg.id);
      } else if (msg.type === 'EDIT_NODE' && msg.id) {
        const target = activeDoc.nodes.find((node) => node.id === msg.id);
        if (target) { setSelectedIds([target.id]); openEditModal(target); }
      } else if (msg.type === 'CANVAS_TAP' && pendingDockToolRef.current && typeof msg.x === 'number' && typeof msg.y === 'number') {
        const tool = pendingDockToolRef.current;
        pendingDockToolRef.current = null;
        setPendingDockTool(null);
        addDockToolNode(tool, { x: msg.x, y: msg.y });
      } else if (msg.type === 'SELECT_NODE' && msg.id) {
        if (connectionMode && selectedIds.length === 1 && selectedIds[0] !== msg.id) {
          const sourceNodeId = selectedIds[0];
          const targetNodeId = msg.id;
          const existing = (activeDoc.connections ?? []).some((item) =>
            (item.sourceNodeId === sourceNodeId && item.targetNodeId === targetNodeId) ||
            (item.sourceNodeId === targetNodeId && item.targetNodeId === sourceNodeId)
          );
          if (existing) {
            Alert.alert('Ligação existente', 'Esses dois nós já estão conectados.');
            setConnectionMode(false);
            setMultiSelectMode(false);
            return;
          }
          const connection: MindMapConnection = {
            id: makeId('link'), sourceNodeId, targetNodeId, label: 'Relação',
            color: MAP_THEMES[activeDoc.theme].lineColor, style: 'dashed', route: 'curved', width: 2,
          };
          commitActiveDoc({ ...activeDoc, connections: [...(activeDoc.connections ?? []), connection] }, true);
          setSelectedIds([sourceNodeId, targetNodeId]);
          setConnectionMode(false);
          setMultiSelectMode(false);
          setDraftConnection(connection);
          setConnectionModalVisible(true);
          return;
        }
        if (typeof msg.screenX === 'number' && Number.isFinite(msg.screenX) && typeof msg.screenY === 'number' && Number.isFinite(msg.screenY)) {
          setSelectedNodeAnchor({ x: msg.screenX!, y: msg.screenY! });
        }
        setContextToolbarVisible(true);
        setContextMoreVisible(false);
        if (multiSelectMode) {
          setSelectedIds((prev) =>
            prev.includes(msg.id!)
              ? prev.length > 1
                ? prev.filter((x) => x !== msg.id)
                : prev
              : [...prev, msg.id!]
          );
        } else {
          setSelectedIds([msg.id]);
        }
      } else if (msg.type === 'DESELECT_NODE') {
        setContextToolbarVisible(false);
        setContextMoreVisible(false);
      } else if (msg.type === 'MOVE_GROUP' && Array.isArray(msg.positions)) {
        const positionMap = new Map(
          msg.positions
            .filter((item) => item && typeof item.id === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y))
            .map((item) => [item.id, { x: item.x, y: item.y }])
        );
        if (positionMap.size > 1) {
          const nextNodes = activeDoc.nodes.map((node) => {
            const position = positionMap.get(node.id);
            return position ? { ...node, x: position.x, y: position.y } : node;
          });
          commitActiveDoc({ ...activeDoc, layout: 'manual', nodes: nextNodes }, true);
        }
      } else if (
        msg.type === 'MOVE_NODE' &&
        msg.id &&
        typeof msg.x === 'number' &&
        typeof msg.y === 'number'
      ) {
        const nextNodes = activeDoc.nodes.map((n) =>
          n.id === msg.id ? { ...n, x: msg.x!, y: msg.y! } : n
        );
        commitActiveDoc(
          { ...activeDoc, layout: 'manual', nodes: nextNodes },
          true
        );
      }
    } catch {
      // ignore
    }
  };

  const addRootNode = (title = 'Ideia principal') => {
    if (activeDoc.nodes.length) return;
    const root: MindMapNode = {
      id: makeId('mm'), parentId: null, title, shape: 'rounded',
      fillColor: MAP_THEMES[activeDoc.theme].rootFill, textColor: '#FFFFFF',
      bold: true, fontSize: 15, x: 0, y: 0,
    };
    commitActiveDoc({ ...activeDoc, nodes: [root], layout: activeDoc.layout === 'manual' ? 'radial' : activeDoc.layout }, true);
    setSelectedIds([root.id]);
    setContextToolbarVisible(true);
  };

  const addDockToolNode = (tool: { title: string; shape?: MindMapNode['shape'] }, position?: { x: number; y: number }) => {
    if (!activeDoc.nodes.length) {
      addRootNode(tool.title);
      return;
    }
    const parent = selectedNode ?? activeDoc.nodes.find((node) => node.parentId === null) ?? activeDoc.nodes[0];
    const siblings = activeDoc.nodes.filter((node) => node.parentId === parent.id).length;
    const node: MindMapNode = {
      id: makeId('mm'), parentId: parent.id, title: tool.title,
      shape: tool.shape ?? 'rounded', fillColor: MAP_THEMES[activeDoc.theme].branchColors[siblings % MAP_THEMES[activeDoc.theme].branchColors.length],
      textColor: '#FFFFFF', x: position?.x ?? parent.x + 190, y: position?.y ?? parent.y + siblings * 76,
    };
    const nodes = position ? [...activeDoc.nodes, node] : computeAutoLayout([...activeDoc.nodes, node], activeDoc.layout);
    commitActiveDoc({ ...activeDoc, nodes }, true);
    setSelectedIds([node.id]);
    setContextToolbarVisible(true);
  };

  const addChildNode = (parentId: string) => {
    const parent = activeDoc.nodes.find((n) => n.id === parentId);
    const mapTheme = MAP_THEMES[activeDoc.theme];
    const siblingsCount = activeDoc.nodes.filter(
      (n) => n.parentId === parentId
    ).length;
    const color =
      parent && parent.parentId !== null
        ? parent.fillColor
        : mapTheme.branchColors[siblingsCount % mapTheme.branchColors.length];

    const newNode: MindMapNode = {
      id: makeId('mm'),
      parentId,
      title: 'Nova Ideia',
      shape: 'rounded',
      fillColor: color,
      textColor: '#FFFFFF',
      x: (parent?.x ?? 0) + 180,
      y: (parent?.y ?? 0) + siblingsCount * 65,
    };

    const uncollapsed = activeDoc.nodes
      .map((n) => (n.id === parentId ? { ...n, collapsed: false } : n))
      .concat(newNode);

    const laidOut = computeAutoLayout(uncollapsed, activeDoc.layout);
    commitActiveDoc({ ...activeDoc, nodes: laidOut }, true);
    setSelectedIds([newNode.id]);
  };

  const addSiblingNode = () => {
    if (!selectedNode) return;
    if (!selectedNode.parentId) {
      addChildNode(selectedNode!.id);
      return;
    }
    addChildNode(selectedNode.parentId);
  };

  const deleteSelectedNodes = () => {
    const toRemove = new Set<string>();
    for (const id of selectedIds) {
      const target = activeDoc.nodes.find((n) => n.id === id);
      if (!target || target.parentId === null) continue;
      const queue = [id];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        toRemove.add(cur);
        activeDoc.nodes
          .filter((n) => n.parentId === cur)
          .forEach((c) => queue.push(c.id));
      }
    }
    if (toRemove.size === 0) {
      Alert.alert('Aviso', 'O nó central principal não pode ser excluído.');
      return;
    }
    const remaining = activeDoc.nodes.filter((n) => !toRemove.has(n.id));
    const laidOut = computeAutoLayout(remaining, activeDoc.layout);
    const connections = (activeDoc.connections ?? []).filter((connection) => !toRemove.has(connection.sourceNodeId) && !toRemove.has(connection.targetNodeId));
    // Remove group records that no longer own any surviving nodes.
    const remainingGroupIds = new Set(laidOut
      .map((node) => (node as MindMapNode & { groupId?: string }).groupId)
      .filter((groupId): groupId is string => !!groupId));
    const nodeGroups = (activeDoc.nodeGroups ?? []).filter((group) => remainingGroupIds.has(group.id));
    commitActiveDoc({ ...activeDoc, nodes: laidOut, connections, nodeGroups }, true);
    setSelectedIds([laidOut[0]?.id ?? '']);
    setMultiSelectMode(false);
    setContextToolbarVisible(false);
    setContextMoreVisible(false);
  };

  const duplicateSelectedNode = () => {
    const chosen = new Set(selectedIds.length ? selectedIds : selectedNode ? [selectedNode.id] : []);
    const roots = activeDoc.nodes.filter((node) => {
      if (!chosen.has(node.id) || node.parentId === null) return false;
      let parentId: string | null = node.parentId;
      while (parentId) {
        if (chosen.has(parentId)) return false;
        parentId = activeDoc.nodes.find((candidate) => candidate.id === parentId)?.parentId ?? null;
      }
      return true;
    });
    if (!roots.length) {
      Alert.alert('Não é possível duplicar', 'Selecione um ou mais tópicos que não sejam o centro do mapa.');
      return;
    }
    const sourceIds = new Set<string>();
    roots.forEach((root) => {
      sourceIds.add(root.id);
      getDescendantNodeIds(activeDoc.nodes, root.id).forEach((id) => sourceIds.add(id));
    });
    const sourceNodes = activeDoc.nodes.filter((node) => sourceIds.has(node.id));
    const idMap = new Map(sourceNodes.map((node) => [node.id, makeId('mm')]));
    const rootIds = new Set(roots.map((node) => node.id));
    const duplicatedNodes = sourceNodes.map((node) => ({
      ...node,
      id: idMap.get(node.id)!,
      parentId: rootIds.has(node.id) ? node.parentId : (node.parentId ? idMap.get(node.parentId) ?? node.parentId : null),
      title: rootIds.has(node.id) ? `${node.title} (Cópia)` : node.title,
      x: node.x + 34,
      y: node.y + 48,
      todos: node.todos?.map((todo) => ({ ...todo, id: makeId('td') })),
      tags: node.tags ? [...node.tags] : undefined,
    }));
    const duplicatedConnections = (activeDoc.connections ?? [])
      .filter((connection) => sourceIds.has(connection.sourceNodeId) && sourceIds.has(connection.targetNodeId))
      .map((connection) => ({
        ...connection,
        id: makeId('conn'),
        sourceNodeId: idMap.get(connection.sourceNodeId)!,
        targetNodeId: idMap.get(connection.targetNodeId)!,
      }));
    const nextNodes = computeAutoLayout([...activeDoc.nodes, ...duplicatedNodes], activeDoc.layout);
    commitActiveDoc({ ...activeDoc, nodes: nextNodes, connections: [...(activeDoc.connections ?? []), ...duplicatedConnections] }, true);
    setSelectedIds(roots.map((root) => idMap.get(root.id)!));
    Alert.alert('Duplicação concluída', `${roots.length} ramo(s), ${duplicatedNodes.length} tópicos e ${duplicatedConnections.length} conexões duplicados.`);
  };
  const copySelectedBranch = () => {
    if (!selectedNode) return;
    const ids = new Set([selectedNode.id, ...getDescendantNodeIds(activeDoc.nodes, selectedNode.id)]);
    const copiedNodes = activeDoc.nodes.filter((node) => ids.has(node.id)).map((node) => ({ ...node, todos: node.todos?.map((todo) => ({ ...todo })) }));
    const copiedConnections = (activeDoc.connections ?? []).filter((connection) => ids.has(connection.sourceNodeId) && ids.has(connection.targetNodeId)).map((connection) => ({ ...connection }));
    setNodeClipboard({ nodes: copiedNodes, connections: copiedConnections });
    Alert.alert('Ramo copiado', `${copiedNodes.length} tópicos copiados. Selecione o destino e use “Colar ramo”.`);
  };
  const pasteCopiedBranch = () => {
    if (!nodeClipboard || !selectedNode || nodeClipboard.nodes.length === 0) return;
    const idMap = new Map(nodeClipboard.nodes.map((node) => [node.id, makeId('mm')]));
    const sourceRoot = nodeClipboard.nodes.find((node) => node.parentId === null || !idMap.has(node.parentId)) ?? nodeClipboard.nodes[0];
    if (!sourceRoot) return;
    const pastedNodes = nodeClipboard.nodes.map((node) => {
      const cloned = { ...node } as MindMapNode & { groupId?: string };
      delete cloned.groupId;
      return {
        ...cloned,
        id: idMap.get(node.id)!,
        parentId: node.id === sourceRoot.id ? selectedNode.id : (node.parentId ? (idMap.get(node.parentId) ?? selectedNode.id) : selectedNode.id),
        x: node.x + 42,
        y: node.y + 48,
        todos: node.todos?.map((todo) => ({ ...todo, id: makeId('td') })),
      };
    });
    const pastedConnections = nodeClipboard.connections.map((connection) => ({
      ...connection, id: makeId('conn'),
      sourceNodeId: idMap.get(connection.sourceNodeId) ?? '',
      targetNodeId: idMap.get(connection.targetNodeId) ?? '',
    })).filter((connection) => connection.sourceNodeId && connection.targetNodeId);
    const baseNodes = activeDoc.nodes.map((node) => node.id === selectedNode.id ? { ...node, collapsed: false } : node);
    const nextNodes = computeAutoLayout([...baseNodes, ...pastedNodes], activeDoc.layout);
    commitActiveDoc({ ...activeDoc, nodes: nextNodes, connections: [...(activeDoc.connections ?? []), ...pastedConnections] }, true);
    setSelectedIds([idMap.get(sourceRoot.id)!]);
    Alert.alert('Ramo colado', `${pastedNodes.length} tópicos adicionados ao mapa.`);
  };
  const createBranchSummary = () => {
    if (!selectedNode) return;
    const descendants = getDescendantNodeIds(activeDoc.nodes, selectedNode.id);
    const childTitles = activeDoc.nodes.filter((node) => descendants.has(node.id)).map((node) => node.title);
    const summary = childTitles.length ? `Este ramo contém ${childTitles.length} tópicos descendentes: ${childTitles.join('; ')}.` : 'Este tópico ainda não possui subtópicos.';
    const nextNodes = activeDoc.nodes.map((node) => node.id === selectedNode.id ? { ...node, summary } : node);
    commitActiveDoc({ ...activeDoc, nodes: nextNodes }, true);
    Alert.alert('Síntese estrutural criada', summary);
  };
  const openLinkedMap = (mapId?: string) => {
    if (!mapId || mapId === activeDoc.id) return;
    const target = docs.find((doc) => doc.id === mapId);
    if (!target) { Alert.alert('Mapa não encontrado', 'O mapa vinculado pode ter sido excluído.'); return; }
    setPreviewNodeId(null); setFocusNodeId(null); setPresentationIndex(null);
    setActiveDocId(target.id); setSelectedIds([target.nodes[0]?.id ?? '']);
  };

  const createFreeConnection = () => {
    if (selectedIds.length !== 2 || selectedIds[0] === selectedIds[1]) return;
    const [sourceNodeId, targetNodeId] = selectedIds;
    const exists = (activeDoc.connections ?? []).some((connection) => (connection.sourceNodeId === sourceNodeId && connection.targetNodeId === targetNodeId) || (connection.sourceNodeId === targetNodeId && connection.targetNodeId === sourceNodeId));
    if (exists) { Alert.alert('Ligação existente', 'Esses dois tópicos já possuem uma ligação livre.'); return; }
    const connection: MindMapConnection = { id: makeId('link'), sourceNodeId, targetNodeId, label: 'Relação', color: MAP_THEMES[activeDoc.theme].lineColor, style: 'dashed' };
    commitActiveDoc({ ...activeDoc, connections: [...(activeDoc.connections ?? []), connection] }, true);
  };

  const openConnectionEditor = () => {
    if (selectedIds.length !== 2) return;
    const [a, b] = selectedIds;
    const connection = (activeDoc.connections ?? []).find((item) =>
      (item.sourceNodeId === a && item.targetNodeId === b) ||
      (item.sourceNodeId === b && item.targetNodeId === a)
    );
    if (!connection) return;
    setDraftConnection({ ...connection });
    setConnectionModalVisible(true);
  };

  const saveConnection = () => {
    if (!draftConnection) return;
    const connections = (activeDoc.connections ?? []).map((item) =>
      item.id === draftConnection.id ? draftConnection : item
    );
    commitActiveDoc({ ...activeDoc, connections }, true);
    setConnectionModalVisible(false);
    setDraftConnection(null);
  };

  const removeFreeConnection = () => {
    if (selectedIds.length !== 2) return;
    const [a, b] = selectedIds;
    const connections = (activeDoc.connections ?? []).filter((connection) => !((connection.sourceNodeId === a && connection.targetNodeId === b) || (connection.sourceNodeId === b && connection.targetNodeId === a)));
    if (connections.length !== (activeDoc.connections ?? []).length) commitActiveDoc({ ...activeDoc, connections }, true);
  };

  const focusSelectedNode = () => {
    if (!primaryNodeId) return;
    webViewRef.current?.injectJavaScript(
      `if (window.focusNode) { window.focusNode(${JSON.stringify(primaryNodeId)}); } true;`
    );
  };

  const batchStyleSelected = (patch: Partial<MindMapNode>) => {
    const selSet = new Set(selectedIds);
    const nextNodes = activeDoc.nodes.map((n) =>
      selSet.has(n.id) ? { ...n, ...patch } : n
    );
    commitActiveDoc({ ...activeDoc, nodes: nextNodes }, true);
  };
  const applySelectedNodeStyle = (patch: Partial<MindMapNode>) => {
    if (!selectedNode) return;
    const affected = new Set([selectedNode.id]);
    if (styleApplyToBranch) getDescendantNodeIds(activeDoc.nodes, selectedNode.id).forEach((id) => affected.add(id));
    const nodes = activeDoc.nodes.map((node) => affected.has(node.id) ? { ...node, ...patch } : node);
    commitActiveDoc({ ...activeDoc, nodes }, true);
  };

  const openEditModal = (node: MindMapNode) => {
    setDraftNode({
      ...node,
      todos: node.todos ? node.todos.map((t) => ({ ...t })) : [],    });
    setNewTodoText('');
    setEditNodeModalVisible(true);
  };

  const pickNodeDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const saved = await persistMediaFile(asset.uri, asset.name || 'mindmap_document');
      setDraftNode((current) => current ? { ...current, attachmentUri: saved, attachmentName: asset.name, attachmentMimeType: asset.mimeType } : null);
    } catch (err) {
      Alert.alert('Erro ao anexar arquivo', String(err));
    }
  };

  const openNodeDocument = async () => {
    if (!draftNode?.attachmentUri) return;
    try {
      await shareLocalFile(draftNode.attachmentUri, draftNode.attachmentMimeType);
    } catch (err) {
      Alert.alert('Não foi possível abrir o arquivo', String(err));
    }
  };

  const pickNodeImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (!res.canceled && res.assets.length > 0) {
        const saved = await persistMediaFile(
          res.assets[0].uri,
          res.assets[0].fileName ?? 'mindmap_img.jpg'
        );
        setDraftNode((d) => (d ? { ...d, imageUri: saved } : null));
      }
    } catch (err) {
      Alert.alert('Erro', String(err));
    }
  };

  const pickNodeVideo = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        videoMaxDuration: 600,
        quality: 1,
      });
      if (result.canceled || !result.assets.length) return;
      const asset = result.assets[0];
      const saved = await persistMediaFile(asset.uri, asset.fileName ?? 'mindmap_video.mp4');
      setDraftNode((current) => current ? { ...current, videoUri: saved } : null);
    } catch (err) {
      Alert.alert('Erro ao anexar vídeo', String(err));
    }
  };

  const toggleRecordNodeAudio = async () => {
    try {
      if (recorderState.isRecording) {
        await audioRecorder.stop();
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
        if (audioRecorder.uri) {
          const saved = await persistMediaFile(audioRecorder.uri, 'no_voz.m4a');
          setDraftNode((d) => (d ? { ...d, audioUri: saved } : null));
        }
      } else {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permissão', 'Autorize o microfone.');
          return;
        }
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
      }
    } catch (err) {
      Alert.alert('Erro no áudio', String(err));
    }
  };

  const orderedPresentationNodes = useMemo(() => {
    const visible = getVisibleNodeIds(activeDoc.nodes);
    const list: MindMapNode[] = [];
    const visited = new Set<string>();
    const visit = (pid: string | null) => {
      activeDoc.nodes
        .filter((n) => n.parentId === pid && visible.has(n.id))
        .forEach((n) => {
          if (visited.has(n.id)) return;
          visited.add(n.id); list.push(n); visit(n.id);
        });
    };
    visit(null);
    if (!presentationRootId) return list;
    const allowed = new Set([presentationRootId, ...getDescendantNodeIds(activeDoc.nodes, presentationRootId)]);
    return list.filter((node) => allowed.has(node.id));
  }, [activeDoc.nodes, presentationRootId]);

  const startPresentation = (rootId: string | null) => {
    setViewMode('map');
    setPresentationRootId(rootId);
    setPresentationIndex(0);
    if (rootId) {
      setSelectedIds([rootId]);
      webViewRef.current?.injectJavaScript(`if (window.focusNode) { window.focusNode(${JSON.stringify(rootId)}); } true;`);
    }
  };

  const jumpPresentation = (nextIdx: number) => {
    if (orderedPresentationNodes.length === 0) return;
    const bounded =
      (nextIdx + orderedPresentationNodes.length) %
      orderedPresentationNodes.length;
    setPresentationIndex(bounded);
    const target = orderedPresentationNodes[bounded];
    setSelectedIds([target.id]);
    webViewRef.current?.injectJavaScript(
      `if (window.focusNode) { window.focusNode(${JSON.stringify(target.id)}); } true;`
    );
  };

  const generateSmartMapFromTopic = async (mode: 'new' | 'expand' = 'new') => {
    const topic = aiTopicInput.trim();
    if (mode === 'new' && !topic) return;
    if (!geminiApiKey.trim()) {
      Alert.alert('Configure o Gemini', 'Adicione sua chave de API em Configurações > IA para gerar mapas com inteligência artificial.');
      return;
    }
    if (mode === 'expand' && !selectedNode) {
      Alert.alert('Selecione um tópico', 'Escolha primeiro o tópico que deseja expandir.');
      return;
    }

    const targetNode = mode === 'expand' ? selectedNode! : null;
    const targetTopic = targetNode ? targetNode.title : topic;
    const th = MAP_THEMES[activeDoc.theme];
    const generatedNodes: MindMapNode[] = [];
    const idsByKey = new Map<string, string>();
    const seenKeys = new Set<string>();
    let mapTitle = targetTopic;
    let continuation = 'INÍCIO';
    let completed = false;
    let batchNumber = 0;
    let totalAdded = 0;

    if (targetNode) {
      idsByKey.set('root', targetNode.id);
      seenKeys.add('root');
    }
    const abortController = new AbortController();
    aiAbortControllerRef.current = abortController;
    setAiGenerating(true);
    setAiProgressText('Preparando o conteúdo...');
    try {
      while (!completed) {
        batchNumber += 1;
        setAiProgressText(`Desenvolvendo conteúdo • etapa ${batchNumber} • ${totalAdded} tópicos`);
        const knownKeys = Array.from(idsByKey.entries()).map(([key, id]) => {
          const knownNode = generatedNodes.find((node) => node.id === id) ?? targetNode;
          return knownNode ? `${key}: ${knownNode.title}` : key;
        }).join('\n');
        const taskPrompt = mode === 'new'
          ? `Desenvolva um mapa mental realmente completo sobre: "${targetTopic}". Não faça um resumo superficial. Cubra os fundamentos, definições, contexto, história quando relevante, conceitos, componentes, métodos, processos, etapas, técnicas, ferramentas, exemplos práticos, aplicações, vantagens, limitações, riscos, erros comuns, boas práticas, comparações, tendências, perguntas frequentes e caminhos de aprofundamento, selecionando o que fizer sentido para o assunto. Explore os subtemas até que não haja mais conteúdo relevante a acrescentar. Esta é a etapa ${batchNumber}. Continuação: ${continuation}. Tópicos e chaves já desenvolvidos (não repetir nem reformular como duplicatas):\n${knownKeys || 'nenhum'}.`
          : `Aprofunde completamente o tópico "${targetTopic}" dentro do mapa "${activeDoc.title}". Contexto atual: ${buildOutlineMarkdown()}. Não repita os filhos existentes. Desenvolva conceitos, explicações, exemplos, aplicações, técnicas, ferramentas, riscos, erros comuns e subníveis pertinentes. Esta é a etapa ${batchNumber}. Continuação: ${continuation}. Chaves já utilizadas (não repetir): ${knownKeys || 'nenhuma'}.`;
        const instruction = `Você é um pesquisador, professor e arquiteto de conhecimento. Entregue conteúdo substancial, correto, didático e organizado. Não resuma só para caber em uma resposta: divida o trabalho em etapas e continue nas próximas chamadas até concluir todo o assunto. Cada nó deve ter um título claro e uma explicação desenvolvida em notes. Inclua definição, contexto, como funciona, exemplo prático e aplicação sempre que forem pertinentes; não deixe conceitos importantes apenas como palavras soltas. Crie quantos níveis hierárquicos forem necessários; não imponha quantidade máxima de tópicos nem profundidade máxima. Responda exclusivamente em JSON válido no formato {"title":"Título geral","complete":false,"continuation":"instrução objetiva para a próxima etapa","nodes":[{"key":"chave-unica","parentKey":"root","title":"Tópico","emoji":"📚","notes":"Explicação desenvolvida"}]}. Use chaves únicas. parentKey deve apontar para "root" ou para uma chave existente ou criada nesta etapa. Não repita chaves já utilizadas. Na criação de mapa, a primeira etapa deve começar com um nó raiz usando parentKey null; nas etapas seguintes, envie apenas nós novos. Na expansão, não crie novamente o tópico selecionado: use parentKey "root" para seus novos filhos. Marque complete true somente quando todo o conteúdo relevante tiver sido desenvolvido; caso contrário, complete false e informe precisamente onde continuar em continuation. ${taskPrompt}`;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey.trim())}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: instruction }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.35, maxOutputTokens: 8192 },
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result?.error?.message || `Falha na API Gemini (HTTP ${response.status}).`);
        const rawText = result?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? '').join('').trim() ?? '';
        if (!rawText) throw new Error('O Gemini não retornou conteúdo. Tente novamente.');
        const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
        const parsed = JSON.parse(cleaned) as { title?: unknown; complete?: unknown; continuation?: unknown; nodes?: unknown };
        if (!Array.isArray(parsed.nodes)) throw new Error('A resposta da IA não contém uma lista de tópicos válida.');
        const batchItems = parsed.nodes as { key?: unknown; parentKey?: unknown; title?: unknown; emoji?: unknown; notes?: unknown }[];
        if (mode === 'new' && batchNumber === 1 && typeof parsed.title === 'string' && parsed.title.trim()) mapTitle = parsed.title.trim();
        let addedThisBatch = 0;
        const pendingItems = batchItems.filter((item): item is { key?: unknown; parentKey?: unknown; title: string; emoji?: unknown; notes?: unknown } => !!item && typeof item.title === 'string' && item.title.trim().length > 0);
        while (pendingItems.length > 0) {
          let madeProgress = false;
          for (let index = pendingItems.length - 1; index >= 0; index -= 1) {
            const item = pendingItems[index];
            const key = typeof item.key === 'string' && item.key.trim() ? item.key.trim() : `stage-${batchNumber}-node-${index}`;
            if (seenKeys.has(key)) {
              pendingItems.splice(index, 1);
              continue;
            }
            const parentKey = item.parentKey === null && mode === 'new' && batchNumber === 1
              ? null
              : typeof item.parentKey === 'string' ? item.parentKey : 'root';
            let parentId: string | null = null;
            if (parentKey === null) {
              if (mode !== 'new' || batchNumber !== 1 || generatedNodes.length > 0) {
                throw new Error('A IA tentou criar uma segunda raiz no mesmo mapa.');
              }
            } else {
              parentId = idsByKey.get(parentKey) ?? null;
              if (!parentId) continue;
            }
            const id = makeId('mm');
            idsByKey.set(key, id);
            seenKeys.add(key);
            const parentNode = parentId ? generatedNodes.find((node) => node.id === parentId) ?? targetNode : null;
            const siblingIndex = parentId ? [...(targetNode ? activeDoc.nodes : []), ...generatedNodes].filter((node) => node.parentId === parentId).length : 0;
            const isRoot = parentId === null;
            const node: MindMapNode = {
              id,
              parentId,
              title: item.title.trim(),
              emoji: typeof item.emoji === 'string' ? item.emoji : (isRoot ? '🧠' : undefined),
              shape: isRoot ? 'ellipse' : parentId === (targetNode?.id ?? generatedNodes[0]?.id) ? 'rounded' : 'underline',
              fillColor: isRoot ? th.rootFill : parentNode?.fillColor || th.branchColors[addedThisBatch % th.branchColors.length],
              textColor: isRoot ? '#FFF' : parentNode?.textColor || '#FFF',
              bold: isRoot ? true : undefined,
              fontSize: isRoot ? 15 : undefined,
              x: isRoot ? 0 : (parentNode?.x ?? 0) + 180,
              y: isRoot ? 0 : (parentNode?.y ?? 0) + siblingIndex * 100,
              notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : undefined,
            };
            generatedNodes.push(node);
            addedThisBatch += 1;
            pendingItems.splice(index, 1);
            madeProgress = true;
          }
          if (!madeProgress) {
            const unresolved = pendingItems.map((item) => String(item.key ?? item.title)).join(', ');
            throw new Error(`A IA retornou tópicos sem uma ligação válida com o tópico pai: ${unresolved}`);
          }
        }
        if (addedThisBatch === 0 && parsed.complete !== true) {
          throw new Error('A IA não trouxe novos tópicos nesta etapa. A geração foi interrompida para evitar repetição infinita; tente continuar a partir do último tópico criado.');
        }
        totalAdded += addedThisBatch;
        continuation = typeof parsed.continuation === 'string' ? parsed.continuation : '';
        completed = parsed.complete === true;
        if (!completed && !continuation.trim()) {
          throw new Error('A IA não informou como continuar o desenvolvimento do conteúdo.');
        }
      }

      if (generatedNodes.length === 0) throw new Error('Nenhum tópico válido foi gerado.');
      if (mode === 'new') {
        const newDoc: MindMapDoc = {
          id: makeId('doc'),
          title: mapTitle,
          theme: activeDoc.theme,
          layout: 'radial',
          lineStyle: 'curved',
          nodes: optimizeMindMapLayout(generatedNodes, 'radial'),
          updatedAt: Date.now(),
        };
        persistDocs([newDoc, ...docs]);
        setActiveDocId(newDoc.id);
        setSelectedIds([generatedNodes[0].id]);
        setTimeout(() => webViewRef.current?.injectJavaScript('window.resetView && window.resetView(); true;'), 120);
      } else {
        const updatedDoc = { ...activeDoc, nodes: [...activeDoc.nodes, ...generatedNodes], updatedAt: Date.now() };
        commitActiveDoc(updatedDoc, true);
        setSelectedIds([targetNode!.id]);
      }
      setAiTopicInput('');
      setAiImportModalVisible(false);
      Alert.alert('Conteúdo concluído', `A IA desenvolveu ${totalAdded} tópicos em ${batchNumber} etapas.`);
    } catch (error) {
      if (generatedNodes.length > 0) {
        if (mode === 'new' && generatedNodes.some((node) => node.parentId === null)) {
          const partialDoc: MindMapDoc = { id: makeId('doc'), title: mapTitle, theme: activeDoc.theme, layout: 'radial', lineStyle: 'curved', nodes: optimizeMindMapLayout(generatedNodes, 'radial'), updatedAt: Date.now() };
          persistDocs([partialDoc, ...docs]);
          setActiveDocId(partialDoc.id);
          setSelectedIds([generatedNodes[0].id]);
        } else if (mode === 'expand' && targetNode) {
          commitActiveDoc({ ...activeDoc, nodes: [...activeDoc.nodes, ...generatedNodes], updatedAt: Date.now() }, true);
          setSelectedIds([targetNode.id]);
        }
        setAiImportModalVisible(false);
        const reason = error instanceof Error && error.name === 'AbortError' ? 'A geração foi pausada.' : 'A geração foi interrompida antes de concluir.';
        Alert.alert(reason, `Salvei o progresso parcial: ${totalAdded} tópicos em ${batchNumber} etapas. Você pode continuar expandindo os tópicos restantes.`);
      } else {
        Alert.alert('Não foi possível concluir a geração', error instanceof Error ? error.message : String(error));
      }
    } finally {
      setAiGenerating(false);
      setAiProgressText('');
      aiAbortControllerRef.current = null;
    }
  };
  const importFromIndentedMarkdown = () => {
    const lines = importMarkdownText
      .split('\n')
      .map((l) => l.replace(/\t/g, '  '))
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;

    const th = MAP_THEMES[activeDoc.theme];
    const parsedNodes: MindMapNode[] = [];
    const stack: { indent: number; id: string }[] = [];

    lines.forEach((rawLine, idx) => {
      const indentMatch = rawLine.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1].length : 0;
      const cleanTitle = rawLine.trim().replace(/^[-*•#]+\s*/, '');

      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      const parentId =
        idx === 0
          ? null
          : stack[stack.length - 1]?.id ?? parsedNodes[0]?.id ?? null;

      const nodeId = makeId('mm');
      const color =
        parentId === null
          ? th.rootFill
          : th.branchColors[idx % th.branchColors.length];

      parsedNodes.push({
        id: nodeId,
        parentId,
        title: cleanTitle || 'Tópico',
        shape: parentId === null ? 'ellipse' : 'rounded',
        fillColor: color,
        textColor: '#FFFFFF',
        bold: parentId === null,
        x: 0,
        y: 0,
      });
      stack.push({ indent, id: nodeId });
    });

    const newDoc: MindMapDoc = {
      id: makeId('doc'),
      title: parsedNodes[0]?.title ?? 'Mapa Importado',
      theme: activeDoc.theme,
      layout: 'balanced',
      lineStyle: 'curved',
      nodes: computeAutoLayout(parsedNodes, 'balanced'),
      updatedAt: Date.now(),
    };    persistDocs([newDoc, ...docs]);
    setActiveDocId(newDoc.id);
    setSelectedIds([parsedNodes[0].id]);
    setImportMarkdownText('');
    setAiImportModalVisible(false);  };

  const buildOutlineMarkdown = (): string => {
    const lines: string[] = [];
    const visited = new Set<string>();
    const walk = (pid: string | null, depth: number) => {
      activeDoc.nodes
        .filter((n) => n.parentId === pid)
        .forEach((n) => {
          if (visited.has(n.id)) return;
          visited.add(n.id);
          const prefix = depth === 0 ? '# ' : `${'  '.repeat(depth - 1)}- `;
          lines.push(`${prefix}${n.emoji ? `${n.emoji} ` : ''}${n.title}`);
          if (n.notes) lines.push(`${'  '.repeat(depth)}  > ${n.notes}`);
          walk(n.id, depth + 1);
        });
    };
    walk(null, 0);
    return lines.join('\n');
  };

  const handleExportJsonFile = async () => {
    try {
      const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      if (!baseDir) throw new Error('Armazenamento de arquivos indisponível.');
      const safeName = activeDoc.title.replace(/[^a-z0-9-_]/gi, '_').slice(0, 48) || 'mapa';
      const uri = baseDir + safeName + '-' + Date.now() + '.json';
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(activeDoc, null, 2), { encoding: FileSystem.EncodingType.UTF8 });
      if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhamento indisponível neste dispositivo.');
      await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Exportar ' + activeDoc.title });
    } catch (err) { Alert.alert('Erro ao exportar JSON', String(err)); }
  };

  const importMindMapJson = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/json', 'public.json'], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.length) return;
      const raw = await FileSystem.readAsStringAsync(result.assets[0].uri, { encoding: FileSystem.EncodingType.UTF8 });
      const parsed = JSON.parse(raw) as Partial<MindMapDoc>;
      if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.nodes) || parsed.nodes.length === 0) throw new Error('O arquivo não contém um mapa mental válido.');
      const sourceNodes = parsed.nodes.filter((node): node is MindMapNode => !!node && typeof node.id === 'string' && typeof node.title === 'string');
      if (sourceNodes.length !== parsed.nodes.length) throw new Error('O arquivo contém tópicos inválidos.');
      if (new Set(sourceNodes.map((node) => node.id)).size !== sourceNodes.length) throw new Error('O arquivo contém IDs de tópicos duplicados.');
      const idMap = new Map(sourceNodes.map((node) => [node.id, makeId('mm')]));
      const importedNodes = sourceNodes.map((node) => ({ ...node, id: idMap.get(node.id)!, parentId: node.parentId ? (idMap.get(node.parentId) ?? null) : null, todos: node.todos?.map((todo) => ({ ...todo, id: makeId('todo') })) }));
      const importedConnections = (Array.isArray(parsed.connections) ? parsed.connections : []).filter((connection) => connection && idMap.has(connection.sourceNodeId) && idMap.has(connection.targetNodeId)).map((connection) => ({ ...connection, id: makeId('conn'), sourceNodeId: idMap.get(connection.sourceNodeId)!, targetNodeId: idMap.get(connection.targetNodeId)! }));
      const importedZones: MindMapZone[] = (Array.isArray(parsed.zones) ? parsed.zones : [])
        .filter((zone: any) => zone && typeof zone === 'object'
          && Number.isFinite(zone.x) && Number.isFinite(zone.y)
          && Number.isFinite(zone.width) && Number.isFinite(zone.height)
          && zone.width > 0 && zone.height > 0
          && zone.width <= 100000 && zone.height <= 100000)
        .map((zone: any) => ({
          id: makeId('zone'),
          title: typeof zone.title === 'string' ? zone.title : 'Área',
          x: zone.x,
          y: zone.y,
          width: zone.width,
          height: zone.height,
          color: typeof zone.color === 'string' ? zone.color : '#64748B',
        }));
      const importedTheme = parsed.theme && Object.prototype.hasOwnProperty.call(MAP_THEMES, parsed.theme) ? parsed.theme : activeDoc.theme;
      const importedDoc: MindMapDoc = { ...(parsed as MindMapDoc), id: makeId('doc'), title: parsed.title.trim() || 'Mapa importado', theme: importedTheme, nodes: importedNodes, connections: importedConnections, nodeFavorites: (Array.isArray(parsed.nodeFavorites) ? parsed.nodeFavorites : []).map((id) => idMap.get(id)).filter((id): id is string => !!id), nodeGroups: Array.isArray(parsed.nodeGroups) ? parsed.nodeGroups : [], zones: importedZones, updatedAt: Date.now() };
      persistDocs([importedDoc, ...docs]);
      setActiveDocId(importedDoc.id);
      setSelectedIds([importedDoc.nodes.find((node) => !node.parentId)?.id ?? importedDoc.nodes[0].id]);
      setExportModalVisible(false);
      Alert.alert('Mapa importado', importedDoc.title + ' foi adicionado aos seus mapas.');
    } catch (err) { Alert.alert('Não foi possível importar', String(err)); }
  };

  const handleExportPdf = async () => {
    try {
      const mdLines = buildOutlineMarkdown()
        .split('\n')
        .map(
          (l) =>
            `<div style="margin:4px 0;white-space:pre-wrap;">${l.replace(/</g, '&lt;')}</div>`
        )
        .join('');
      const html = `<html><body style="font-family:sans-serif;padding:28px;"><h1>🧠 ${activeDoc.title}</h1>${mdLines}</body></html>`;
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
    } catch (err) {
      Alert.alert('Erro PDF', String(err));
    }
  };

  const handleExportSpaces = () => {
    const blocks: EditorBlock[] = [
      createBlock(
        'callout',
        `Exportado do Mapa Mental (miMind): ${activeDoc.title}`
      ),
    ];
    const visited = new Set<string>();
    const walk = (pid: string | null, depth: number) => {
      activeDoc.nodes
        .filter((n) => n.parentId === pid)
        .forEach((n) => {
          if (visited.has(n.id)) return;
          visited.add(n.id);
          const label = `${n.emoji ? `${n.emoji} ` : ''}${n.title}`;
          if (depth === 0) blocks.push(createBlock('h1', label));
          else if (depth === 1) blocks.push(createBlock('h2', label));
          else
            blocks.push(
              createBlock('bullet', label, { indent: Math.min(3, depth - 2) })
            );
          if (n.notes) blocks.push(createBlock('paragraph', n.notes));
          (n.todos ?? []).forEach((t) =>
            blocks.push(createBlock('todo', t.text, { checked: t.done }))
          );
          if (n.url) blocks.push(createBlock('bookmark', n.title, { url: n.url }));
          walk(n.id, depth + 1);
        });
    };
    walk(null, 0);
    blocks.push(createBlock('paragraph', '#mapamental #mimind'));
    onExportToSpaces(activeDoc.title, serializeBlocks(blocks));
    setExportModalVisible(false);
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    const favorites = new Set(activeDoc.nodeFavorites ?? []);
    return activeDoc.nodes.filter((node) => {
      const groupId = (node as MindMapNode & { groupId?: string }).groupId;
      const groupName = activeDoc.nodeGroups?.find((group) => group.id === groupId)?.name ?? '';
      const taskText = (node.todos ?? []).map((todo) => todo.text).join(' ');
      const tableText = (node.tableData ?? []).flat().join(' ');
      const chartText = (node.chartData ?? []).map((item) => item.label).join(' ');
      const searchable = [
        node.title, node.notes, node.summary, (node.tags ?? []).join(' '), node.url, node.attachmentName,
        taskText, tableText, chartText, groupName,
      ].filter(Boolean).join(' ').toLocaleLowerCase();
      if (q && !searchable.includes(q)) return false;
      if (searchFilter === 'favorites') return favorites.has(node.id);
      if (searchFilter === 'notes') return !!node.notes?.trim();
      if (searchFilter === 'tasks') return !!node.todos?.length;
      if (searchFilter === 'attachments') return !!node.attachmentUri;
      if (searchFilter === 'links') return !!node.url;
      if (searchFilter === 'media') return !!(node.imageUri || node.audioUri);
      if (searchFilter === 'groups') return !!groupId;
      return true;
    });
  }, [activeDoc, searchQuery, searchFilter]);

  const renderOutline = (pid: string | null = null, depth = 0): React.ReactNode => {
    const list = activeDoc.nodes.filter((n) => n.parentId === pid);
    return list.map((n) => {
      const hasChildren = activeDoc.nodes.some((c) => c.parentId === n.id);
      const isSel = selectedIds.includes(n.id);
      return (
        <View key={n.id}>
          <View
            style={[
              styles.outlineRow,
              {
                paddingLeft: 12 + depth * 18,
                backgroundColor: isSel
                  ? theme.isDark
                    ? 'rgba(0,0,0,0.08)'
                    : '#F3F4F6'
                  : 'transparent',
                borderBottomColor: theme.border,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => {
                const nextNodes = activeDoc.nodes.map((x) =>
                  x.id === n.id ? { ...x, collapsed: !x.collapsed } : x
                );
                commitActiveDoc({ ...activeDoc, nodes: nextNodes }, false);
              }}
              style={{ width: 24 }}
            >
              <Text style={{ color: theme.textDim, fontSize: 14 }}>
                {hasChildren ? (n.collapsed ? '▸' : '▾') : '•'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => setSelectedIds([n.id])}
              onLongPress={() => openEditModal(n)}
            >
              <Text
                style={{
                  color: theme.text,
                  fontSize: 14,
                  fontWeight: n.parentId === null ? '800' : '600',
                }}
              >
                {n.emoji ? `${n.emoji} ` : ''}
                {n.title}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => addChildNode(n.id)}
              style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.accent, fontWeight: '800' }}>+</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => openEditModal(n)}
              style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ fontSize: 12 }}>✏️</Text>
            </TouchableOpacity>
          </View>
          {!n.collapsed && hasChildren && renderOutline(n.id, depth + 1)}
        </View>
      );
    });
  };

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.topBar,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <TouchableOpacity
          onPress={() => setMapsModalVisible(true)}
          style={[styles.mapPickerPill, { backgroundColor: theme.surfaceAlt }]}
        >
          <Text
            style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}
            numberOfLines={1}
          >
            🧠 {activeDoc.title} ▾
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          <TouchableOpacity
            onPress={handleUndo}
            disabled={undoStack.length === 0}            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: undoStack.length ? 1 : 0.4,
              },
            ]}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>↶</Text>
          </TouchableOpacity>          <TouchableOpacity
            onPress={handleRedo}
            disabled={redoStack.length === 0}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: redoStack.length ? 1 : 0.4,
              },
            ]}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>↷</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              setViewMode((v) => (v === 'map' ? 'outline' : 'map'))
            }
            style={[
              styles.pillTag,
              {
                backgroundColor:
                  viewMode === 'outline' ? theme.accent : theme.surfaceAlt,
              },
            ]}
          >
            <Text
              style={{
                color: viewMode === 'outline' ? '#FFF' : theme.text,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              {viewMode === 'map' ? '☰ Outline' : '🕸 Mapa'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={goToPreviousTopic} disabled={(nodeVisitHistory[activeDoc.id] ?? []).length < 2} style={[styles.pillTag, { backgroundColor: theme.surfaceAlt, opacity: (nodeVisitHistory[activeDoc.id] ?? []).length > 1 ? 1 : 0.4 }]}>
            <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>↶ Voltar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { if (focusNodeId) { setFocusNodeId(null); } else if (selectedNode) { setFocusNodeId(selectedNode.id); setViewMode('map'); } }} style={[styles.pillTag, { backgroundColor: focusNodeId ? '#0D9488' : theme.surfaceAlt }] }>
            <Text style={{ color: focusNodeId ? '#FFF' : theme.text, fontSize: 11, fontWeight: '700' }}>{focusNodeId ? '✕ Foco' : '◎ Foco'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => startPresentation(selectedNode?.id ?? null)} style={[styles.pillTag, { backgroundColor: theme.surfaceAlt }]}>
            <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>▶ Ramo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              if (presentationIndex !== null) {
                setPresentationIndex(null);
                setPresentationRootId(null);
              } else {
                startPresentation(null);
              }
            }}
            style={[
              styles.pillTag,
              {
                backgroundColor:
                  presentationIndex !== null ? '#10B981' : theme.surfaceAlt,
              },
            ]}
          >
            <Text
              style={{
                color: presentationIndex !== null ? '#FFF' : theme.text,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              {presentationIndex !== null ? '■ Sair' : '▶'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {presentationIndex === null && !focusNodeId && (
        <View
          style={[
            styles.subBar,
            { backgroundColor: theme.bg, borderBottomColor: theme.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, alignItems: 'center' }}
          >
            <TouchableOpacity
              onPress={() => setArrangeModalVisible(true)}
              style={[styles.subChip, { backgroundColor: selectedIds.length > 1 ? theme.accent : theme.surfaceAlt }]}
            >
              <Text style={{ color: selectedIds.length > 1 ? '#FFF' : theme.text, fontSize: 11, fontWeight: '700' }}>▦ Organizar ({selectedIds.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setLayoutModalVisible(true)}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                📐 {LAYOUT_MODES.find((l) => l.key === activeDoc.layout)?.label}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setThemeModalVisible(true)}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                🎨 {MAP_THEMES[activeDoc.theme].label}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setLineModalVisible(true)}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                〰 Linha
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={focusSelectedNode}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
              disabled={!selectedNode}
            >
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                ⌖ Centralizar
              </Text>
            </TouchableOpacity>
            {selectedIds.length === 2 && (
              <>
                <TouchableOpacity onPress={createFreeConnection} style={[styles.subChip, { backgroundColor: '#0F766E' }]}>
                  <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>↗ Ligar tópicos</Text>
                </TouchableOpacity>
                {(activeDoc.connections ?? []).some((connection) => (connection.sourceNodeId === selectedIds[0] && connection.targetNodeId === selectedIds[1]) || (connection.sourceNodeId === selectedIds[1] && connection.targetNodeId === selectedIds[0])) && (
                  <>
                    <TouchableOpacity onPress={openConnectionEditor} style={[styles.subChip, { backgroundColor: '#1D4ED8' }]}>
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>✎ Personalizar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={removeFreeConnection} style={[styles.subChip, { backgroundColor: '#7F1D1D' }]}>
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Remover ligação</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
            <TouchableOpacity
              onPress={() => {
                setMultiSelectMode((m) => !m);
                if (multiSelectMode && selectedIds.length > 1) {
                  setSelectedIds([selectedIds[0]]);
                }
              }}
              style={[
                styles.subChip,
                {
                  backgroundColor: multiSelectMode
                    ? '#000000'
                    : theme.surfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: multiSelectMode ? '#FFF' : theme.text,
                  fontSize: 11,
                  fontWeight: '700',
                }}
              >
                ☑ Multi ({selectedIds.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setSearchVisible((s) => !s);
                setSearchQuery('');
                setHighlightId(null);
              }}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                🔍 Buscar
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAiImportModalVisible(true)}
              style={[styles.subChip, { backgroundColor: '#000000' }]}
            >
              <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>
                ✨ IA / Importar
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setExportModalVisible(true)}
              style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: '#000000', fontSize: 11, fontWeight: '700' }}>
                📤 Exportar
              </Text>
            </TouchableOpacity>
          </ScrollView>
            {(activeDoc.nodeFavorites ?? []).length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 }}>
                <Text style={{ color: theme.textDim, fontSize: 10, fontWeight: '800' }}>★</Text>
                {(activeDoc.nodeFavorites ?? []).map((id) => {
                  const node = activeDoc.nodes.find((item) => item.id === id);
                  if (!node) return null;
                  return <TouchableOpacity key={id} onPress={() => { setSelectedIds([id]); setHighlightId(id); webViewRef.current?.injectJavaScript('if (window.focusNode) { window.focusNode(' + JSON.stringify(id) + '); } true;'); }} style={[styles.subChip, { backgroundColor: theme.surfaceAlt }]}><Text numberOfLines={1} style={{ color: theme.text, fontSize: 10 }}>★ {node.title}</Text></TouchableOpacity>;
                })}
              </View>
            )}
        </View>
      )}

      {searchVisible && (
        <View
          style={[
            styles.searchStrip,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <TextInput
            style={[
              styles.searchInput,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar em títulos, notas, tarefas, anexos..."
            placeholderTextColor={theme.textDim}
            autoFocus
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 7 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([
                ['all', 'Tudo'], ['favorites', '★ Favoritos'], ['notes', '📝 Notas'],
                ['tasks', '☑ Tarefas'], ['attachments', '📎 Arquivos'], ['links', '🔗 Links'],
                ['media', '🖼 Mídia'], ['groups', '▦ Grupos'],
              ] as const).map(([key, label]) => (
                <TouchableOpacity key={key} onPress={() => setSearchFilter(key)}
                  style={[styles.subChip, { backgroundColor: searchFilter === key ? theme.accent : theme.surfaceAlt }]}>
                  <Text style={{ color: searchFilter === key ? '#FFF' : theme.text, fontSize: 10, fontWeight: '700' }}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
          <Text style={{ color: theme.textDim, fontSize: 10, marginTop: 6 }}>
            {searchMatches.length} tópico(s) encontrado(s)
          </Text>
          {searchMatches.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                {searchMatches.map((m) => (
                  <TouchableOpacity key={m.id}
                    onPress={() => {
                      setFocusNodeId(null);
                      setPresentationIndex(null);
                      setPresentationRootId(null);
                      setHighlightId(m.id);
                      setSelectedIds([m.id]);
                      webViewRef.current?.injectJavaScript('if (window.focusNode) { window.focusNode(' + JSON.stringify(m.id) + '); } true;');
                    }}
                    style={[styles.subChip, { backgroundColor: theme.accent }]}>
                    <Text numberOfLines={1} style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{m.title}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      )}

      {viewMode === 'map' ? (
        <View style={{ flex: 1 }} onLayout={(event) => setMapViewport({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
          <WebView
            ref={webViewRef}
            source={{ html: MINDMAP_SHELL_HTML }}
            style={{ flex: 1 }}
            javaScriptEnabled
            originWhitelist={['*']}
            onLoadEnd={pushToWebView}
            onMessage={handleWebMessage}
          />

          {contextToolbarVisible && selectedNode && !focusNodeId && presentationIndex === null && mapViewport.width > 0 && (
            <View style={{
              position: 'absolute',
              left: Math.max(8, Math.min(mapViewport.width - Math.min(344, mapViewport.width - 16) - 8, (selectedNodeAnchor?.x ?? mapViewport.width / 2) - Math.min(344, mapViewport.width - 16) / 2)),
              top: Math.max(8, Math.min(mapViewport.height - 218, (selectedNodeAnchor?.y ?? 110) - 228)),
              width: Math.min(344, mapViewport.width - 16),
              borderRadius: 15, borderWidth: 1, borderColor: theme.border,
              backgroundColor: theme.surface, padding: 7, elevation: 14,
              shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10,
              zIndex: 35,
            }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 }}>
                {[
                  { label: '+', icon: '＋', action: () => setAddNodeMenuVisible(true) },
                  { label: 'Texto', icon: 'T', action: () => openEditModal(selectedNode) },
                  { label: 'Imagem', icon: '▧', action: () => openEditModal(selectedNode) },
                  { label: 'Conectar', icon: '↗', action: () => { setConnectionMode(true); setMultiSelectMode(true); Alert.alert('Conectar nós', 'Agora toque no segundo nó. A ligação será criada e aberta para personalização.'); } },
                  { label: 'Notas', icon: '▤', action: () => openEditModal(selectedNode) },
                  { label: 'More', icon: '＋', action: () => setContextMoreVisible(true) },
                  { label: 'Copiar', icon: '⧉', action: copySelectedBranch },
                  { label: 'Cortar', icon: '✂', action: () => { copySelectedBranch(); deleteSelectedNodes(); } },
                  { label: 'Colar', icon: '▣', action: pasteCopiedBranch },
                  { label: 'Excluir', icon: '⌫', action: deleteSelectedNodes },
                  { label: 'Filho', icon: '+', action: () => addChildNode(selectedNode!.id) },
                  { label: 'Irmão', icon: '＋', action: addSiblingNode },
                  { label: 'Direção', icon: '↔', action: () => setLayoutModalVisible(true) },
                  { label: 'Match', icon: '✓', action: applyStyleToSelection },
                  { label: 'Tamanho', icon: '↕', action: () => openEditModal(selectedNode) },
                  { label: 'Grupo', icon: '▦', action: () => setArrangeModalVisible(true) },
                  { label: 'Cor', icon: '◉', action: () => { setStyleApplyToBranch(false); setNodeStylePanelMode('color'); } },
                  { label: 'Forma', icon: '◇', action: () => { setStyleApplyToBranch(false); setNodeStylePanelMode('shape'); } },
                  { label: 'Esquema', icon: '⌘', action: () => setLayoutModalVisible(true) },
                ].map((item) => (
                  <TouchableOpacity key={item.label} onPress={item.action} style={{ width: '18.5%', minHeight: 43, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: item.label === 'More' ? (contextMoreVisible ? theme.accent : theme.surfaceAlt) : theme.surfaceAlt, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: item.label === 'More' && contextMoreVisible ? '#FFF' : theme.text, fontWeight: '800', fontSize: 16 }}>{item.icon}</Text>
                    <Text numberOfLines={1} style={{ color: item.label === 'More' && contextMoreVisible ? '#FFF' : theme.text, fontSize: 9, fontWeight: '700' }}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <Modal visible={addNodeMenuVisible && !!selectedNode} transparent animationType="fade" onRequestClose={() => setAddNodeMenuVisible(false)}>
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>＋ Adicionar ao mapa</Text>
                {[
                  { label: 'Nó filho', action: () => addChildNode(selectedNode!.id) },
                  { label: 'Nó irmão', action: addSiblingNode },
                  { label: 'Nó flutuante', action: () => addDockToolNode({ title: 'Nó flutuante', shape: 'rounded' }, { x: selectedNode!.x + 230, y: selectedNode!.y + 130 }) },
                  { label: 'Conteúdo e mídia (More)', action: () => setContextMoreVisible(true) },
                ].map((item) => (
                  <TouchableOpacity key={item.label} onPress={() => { setAddNodeMenuVisible(false); item.action(); }} style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity onPress={() => setAddNodeMenuVisible(false)} style={{ alignItems: 'center', padding: 8 }}><Text style={{ color: theme.textDim }}>Fechar</Text></TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={contextMoreVisible && !!selectedNode} transparent animationType="slide" onRequestClose={() => setContextMoreVisible(false)}>
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '88%' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[styles.modalTitle, { color: theme.text }]}>＋ More — adicionar ao nó</Text>
                  <TouchableOpacity onPress={() => setContextMoreVisible(false)}><Text style={{ color: theme.text, fontWeight: '800', padding: 8 }}>✕</Text></TouchableOpacity>
                </View>
                <ScrollView>
                  {[
                    { title: 'Básico', items: ['Texto', 'Imagem', 'Hiperlink', 'Caixa de verificação', 'Botão de rádio', 'Caixa de grupo', 'Lista'] },
                    { title: 'Avançado', items: ['Áudio', 'Gravar áudio', 'Vídeo', 'Evento de calendário', 'Tabela', 'Anexo', 'Desenho à mão', 'Gráfico de pizza', 'Gráfico de barras', 'Gráfico de linhas', 'Localização', 'Mapa de links'] },
                    { title: 'Outros', items: ['Sequenciamento'] },
                  ].map((group) => (
                    <View key={group.title} style={{ marginBottom: 14 }}>
                      <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 8 }]}>{group.title.toUpperCase()}</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                        {group.items.map((item) => (
                          <TouchableOpacity key={item} onPress={() => {
                            setContextMoreVisible(false);
                            if (item === 'Localização') {
                              Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(selectedNode!.title)).catch(() => Alert.alert('Localização', 'Não foi possível abrir o aplicativo de mapas.'));
                            } else if (item === 'Sequenciamento') {
                              setLayoutModalVisible(true);
                            } else if (item === 'Caixa de grupo') {
                              setArrangeModalVisible(true);
                            } else {
                              openEditModal(selectedNode!);
                            }
                          }} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border }]}>
                            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>{item}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {activeDoc.nodes.length === 0 && (
            <View pointerEvents="box-none" style={{ position: 'absolute', left: 18, right: 18, top: '42%', alignItems: 'center' }}>
              <Text style={{ color: '#334155', fontSize: 17, fontWeight: '800', marginBottom: 8 }}>Seu mapa está em branco</Text>
              <Text style={{ color: '#64748B', fontSize: 12, marginBottom: 14 }}>Adicione o primeiro tópico para começar a construir.</Text>
              <TouchableOpacity onPress={() => addRootNode()} style={{ backgroundColor: '#2563EB', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 }}><Text style={{ color: '#FFFFFF', fontWeight: '800' }}>＋ Criar primeiro nó</Text></TouchableOpacity>
            </View>
          )}
          {pendingDockTool && (
            <View style={{ position: 'absolute', top: 10, left: 12, right: 12, padding: 10, borderRadius: 10, backgroundColor: theme.accent, zIndex: 45 }}>
              <Text style={{ color: '#FFFFFF', textAlign: 'center', fontWeight: '800' }}>Toque no mapa para posicionar: {pendingDockTool.title}</Text>
            </View>
          )}
          <View style={styles.zoomFloat}>
            <TouchableOpacity
              onPress={() =>
                webViewRef.current?.injectJavaScript('window.zoomBy(1.2); true;')
              }
              style={styles.zoomCircle}
            >
              <Text style={styles.zoomTxt}>+</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                webViewRef.current?.injectJavaScript('window.resetView(); true;')
              }
              style={styles.zoomCircle}
            >
              <Text style={styles.zoomTxt}>⌖</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                webViewRef.current?.injectJavaScript('window.zoomBy(0.82); true;')
              }
              style={styles.zoomCircle}
            >
              <Text style={styles.zoomTxt}>−</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView style={{ flex: 1, backgroundColor: theme.bg }}>
          {renderOutline(null, 0)}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {focusNodeId ? (
        <View style={{ paddingHorizontal: 14, paddingVertical: 9, backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border }}>
          <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 11 }}>MODO FOCO</Text>
          <Text style={{ color: theme.text, fontWeight: '700' }}>{activeDoc.nodes.find((node) => node.id === focusNodeId)?.title ?? 'Tópico'}</Text>
          <Text style={{ color: theme.textDim, fontSize: 11 }}>Exibindo este tópico, seus descendentes e o caminho até a raiz. O conteúdo original permanece salvo.</Text>
        </View>
      ) : presentationIndex !== null ? (
        <View
          style={[
            styles.presentBar,
            { backgroundColor: theme.surface, borderTopColor: theme.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800' }}>
              {presentationRootId ? 'APRESENTAÇÃO DO RAMO' : 'APRESENTAÇÃO COMPLETA'} • {presentationIndex + 1} / {orderedPresentationNodes.length}
            </Text>
            <View style={{ height: 4, backgroundColor: theme.surfaceAlt, borderRadius: 4, overflow: 'hidden', marginTop: 5, marginBottom: 5 }}>
              <View style={{ height: 4, width: `${orderedPresentationNodes.length ? ((presentationIndex + 1) / orderedPresentationNodes.length) * 100 : 0}%`, backgroundColor: theme.accent, borderRadius: 4 }} />
            </View>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800' }}>
              {selectedNode?.emoji ? `${selectedNode.emoji} ` : ''}
              {selectedNode?.title}
            </Text>
            {selectedNode?.notes ? (
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                {selectedNode.notes}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => jumpPresentation(presentationIndex - 1)}
              style={[styles.presentBtn, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontWeight: '800' }}>◀</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => jumpPresentation(presentationIndex + 1)}
              style={[styles.presentBtn, { backgroundColor: theme.accent }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '800' }}>▶</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setPresentationIndex(null); setPresentationRootId(null); }} style={[styles.presentBtn, { backgroundColor: theme.surfaceAlt }]}>
              <Text style={{ color: theme.text, fontWeight: '800' }}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
      {!focusNodeId && presentationIndex === null && viewMode === 'map' && (
        <View style={{ backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, justifyContent: 'space-between' }}>
            <Text style={{ color: theme.text, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>FERRAMENTAS DO MAPA</Text>
            <TouchableOpacity onPress={() => setBottomDockVisible((visible) => !visible)} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: theme.surfaceAlt }}>
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>{bottomDockVisible ? 'Ocultar ▾' : 'Mostrar ▴'}</Text>
            </TouchableOpacity>
          </View>
          {bottomDockVisible && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 8, gap: 7, alignItems: 'center' }}>
              {[
                { title: 'Tópico', shape: 'rounded' as const, icon: '＋' },
                { title: 'Texto', shape: 'underline' as const, icon: 'T' },
                { title: 'Retângulo', shape: 'rectangle' as const, icon: '▭' },
                { title: 'Elipse', shape: 'ellipse' as const, icon: '⬭' },
                { title: 'Losango', shape: 'diamond' as const, icon: '◆' },
                { title: 'Nuvem', shape: 'cloud' as const, icon: '☁' },
                { title: 'Checklist', shape: 'rounded' as const, icon: '☑' },
                { title: 'Grupo', shape: 'rounded' as const, icon: '▦' },
                { title: 'Conexão', shape: 'rounded' as const, icon: '↗' },
                { title: 'Imagem', shape: 'rounded' as const, icon: '▧' },
                { title: 'Mídia', shape: 'rounded' as const, icon: '▶' },
              ].map((tool) => (
                <TouchableOpacity key={tool.title} delayLongPress={350} onLongPress={() => { pendingDockToolRef.current = { title: tool.title, shape: tool.shape }; setPendingDockTool({ title: tool.title, shape: tool.shape }); }} onPress={() => {
                  if (pendingDockToolRef.current) return;
                  if (tool.title === 'Conexão' && selectedIds.length === 2) { createFreeConnection(); return; }
                  if ((tool.title === 'Imagem' || tool.title === 'Mídia' || tool.title === 'Checklist') && selectedNode) { openEditModal(selectedNode); return; }
                  addDockToolNode({ title: tool.title, shape: tool.shape });
                }} style={{ width: 62, height: 55, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>{tool.icon}</Text>
                  <Text numberOfLines={1} style={{ color: theme.text, fontSize: 9, fontWeight: '700' }}>{tool.title}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* MODAL: Estilo rápido do tópico e do ramo */}
      <Modal visible={nodeStylePanelMode !== null && !!selectedNode} transparent animationType="fade" onRequestClose={() => setNodeStylePanelMode(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '82%' }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>{nodeStylePanelMode === 'color' ? '🎨 Cores do tópico' : '◇ Formato do tópico'}</Text>
            <Text style={{ color: theme.textDim, fontSize: 12, marginBottom: 12 }}>Escolha se a alteração afeta apenas este tópico ou todo o ramo abaixo dele.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              <TouchableOpacity onPress={() => setStyleApplyToBranch(false)} style={[styles.actBtn, { backgroundColor: !styleApplyToBranch ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: !styleApplyToBranch ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>Só este tópico</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => setStyleApplyToBranch(true)} style={[styles.actBtn, { backgroundColor: styleApplyToBranch ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: styleApplyToBranch ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>Este tópico + ramo</Text></TouchableOpacity>
            </View>
            {nodeStylePanelMode === 'color' ? (
              <ScrollView>
                <Text style={[styles.fieldLbl, { color: theme.textDim }]}>COR DE FUNDO</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
                  {COLOR_SWATCHES.concat(['#0F172A', '#64748B', '#F8FAFC', '#FDE68A', '#FCA5A5', '#A7F3D0', '#BFDBFE', '#E9D5FF']).map((hex) => (
                    <TouchableOpacity key={'fill-' + hex} accessibilityLabel={'Aplicar fundo ' + hex} onPress={() => applySelectedNodeStyle({ fillColor: hex })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, borderWidth: selectedNode?.fillColor === hex ? 3 : 1, borderColor: selectedNode?.fillColor === hex ? theme.accent : theme.border }} />
                  ))}
                </View>
                <Text style={[styles.fieldLbl, { color: theme.textDim }]}>COR PERSONALIZADA (HEX)</Text>
                <TextInput value={customNodeColor} onChangeText={setCustomNodeColor} autoCapitalize="characters" maxLength={7} placeholder="#4F46E5" placeholderTextColor={theme.textDim} style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                  <TouchableOpacity onPress={() => /^#[0-9A-Fa-f]{6}$/.test(customNodeColor) ? applySelectedNodeStyle({ fillColor: customNodeColor.toUpperCase() }) : Alert.alert('Cor inválida', 'Digite uma cor no formato #RRGGBB.')} style={[styles.actBtn, { backgroundColor: theme.accent }]}><Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>Aplicar ao fundo</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => /^#[0-9A-Fa-f]{6}$/.test(customNodeColor) ? applySelectedNodeStyle({ textColor: customNodeColor.toUpperCase() }) : Alert.alert('Cor inválida', 'Digite uma cor no formato #RRGGBB.')} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>Aplicar ao texto</Text></TouchableOpacity>
                </View>
                <Text style={[styles.fieldLbl, { color: theme.textDim }]}>COR DO TEXTO</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
                  {['#FFFFFF', '#111827', '#F8FAFC', '#FDE68A', '#FCA5A5', '#A7F3D0', '#BFDBFE', '#E9D5FF'].map((hex) => (
                    <TouchableOpacity key={'text-' + hex} accessibilityLabel={'Aplicar texto ' + hex} onPress={() => applySelectedNodeStyle({ textColor: hex })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, borderWidth: selectedNode?.textColor === hex ? 3 : 1, borderColor: selectedNode?.textColor === hex ? theme.accent : theme.border }} />
                  ))}
                </View>
              </ScrollView>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NODE_SHAPES.map((shape) => (
                  <TouchableOpacity key={shape.key} onPress={() => applySelectedNodeStyle({ shape: shape.key })} style={[styles.shapePill, { backgroundColor: selectedNode?.shape === shape.key ? theme.accent : theme.surfaceAlt, borderWidth: 1, borderColor: selectedNode?.shape === shape.key ? theme.accent : theme.border }]}>
                    <Text style={{ color: selectedNode?.shape === shape.key ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{shape.icon} {shape.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 }}>
              <TouchableOpacity onPress={() => setNodeStylePanelMode(null)} style={[styles.saveBtn, { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text, fontWeight: '700' }}>Fechar</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Personalizar Ligação Livre */}
      <Modal
        visible={connectionModalVisible && !!draftConnection}
        transparent
        animationType="fade"
        onRequestClose={() => setConnectionModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Personalizar ligação</Text>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>TRAÇADO</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
              {([{ key: 'curved', label: 'Curva' }, { key: 'straight', label: 'Reta' }, { key: 'angular', label: 'Angular' }] as const).map((option) => <TouchableOpacity key={option.key} onPress={() => setDraftConnection((current) => current ? { ...current, route: option.key } : null)} style={[styles.actBtn, { backgroundColor: (draftConnection?.route ?? 'curved') === option.key ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: (draftConnection?.route ?? 'curved') === option.key ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{option.label}</Text></TouchableOpacity>)}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>ESPESSURA</Text>
            <View style={{ flexDirection: 'row', gap: 7, marginBottom: 12 }}>
              {[1, 2, 3, 4, 5].map((width) => <TouchableOpacity key={width} onPress={() => setDraftConnection((current) => current ? { ...current, width } : null)} style={[styles.actBtn, { backgroundColor: (draftConnection?.width ?? 2) === width ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: (draftConnection?.width ?? 2) === width ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{width}px</Text></TouchableOpacity>)}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>RÓTULO</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
              value={draftConnection?.label ?? ''}
              onChangeText={(label) => setDraftConnection((current) => current ? { ...current, label } : null)}
              placeholder="Ex.: depende de, relacionado a..."
              placeholderTextColor={theme.textDim}
            />
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>COR DA LINHA</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 14 }}>
              {COLOR_SWATCHES.map((hex) => (
                <TouchableOpacity key={hex} onPress={() => setDraftConnection((current) => current ? { ...current, color: hex } : null)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: hex, borderWidth: draftConnection?.color === hex ? 3 : 1, borderColor: draftConnection?.color === hex ? theme.accent : theme.border }} />
              ))}
            </View>
            <TouchableOpacity onPress={() => setDraftConnection((current) => current ? { ...current, arrow: !current.arrow } : null)} style={[styles.actBtn, { alignSelf: 'flex-start', marginBottom: 12, backgroundColor: draftConnection?.arrow ? theme.accent : theme.surfaceAlt }]}>
              <Text style={{ color: draftConnection?.arrow ? '#FFF' : theme.text, fontWeight: '700', fontSize: 12 }}>{draftConnection?.arrow ? '✓ Com seta' : '＋ Adicionar seta'}</Text>
            </TouchableOpacity>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>ESTILO</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {([{ key: 'solid', label: 'Linha contínua' }, { key: 'dashed', label: 'Tracejada' }] as const).map((option) => (
                <TouchableOpacity key={option.key} onPress={() => setDraftConnection((current) => current ? { ...current, style: option.key } : null)} style={[styles.actBtn, { backgroundColor: draftConnection?.style === option.key ? theme.accent : theme.surfaceAlt }]}>
                  <Text style={{ color: draftConnection?.style === option.key ? '#FFF' : theme.text, fontWeight: '700', fontSize: 12 }}>{option.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
              <TouchableOpacity onPress={() => setConnectionModalVisible(false)} style={{ padding: 8 }}><Text style={{ color: theme.textDim }}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity onPress={saveConnection} style={[styles.saveBtn, { backgroundColor: theme.accent }]}><Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Editar Nó Rico */}
      <Modal
        visible={editNodeModalVisible && !!draftNode}
        transparent
        animationType="fade"
        onRequestClose={() => setEditNodeModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              {
                maxHeight: '88%',
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              ✏️ Editar Nó{' '}
              {selectedIds.length > 1 ? `(${selectedIds.length} selecionados)` : ''}
            </Text>

            <ScrollView keyboardShouldPersistTaps="handled">
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                value={draftNode?.title ?? ''}
                onChangeText={(t) =>
                  setDraftNode((d) => (d ? { ...d, title: t } : null))
                }
                placeholder="Texto do nó..."
                placeholderTextColor={theme.textDim}
              />

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>ETIQUETAS (SEPARADAS POR VÍRGULA)</Text>
              <TextInput value={(draftNode?.tags ?? []).join(', ')} onChangeText={(raw) => setDraftNode((node) => node ? { ...node, tags: raw.split(',').map((tag) => tag.trim()).filter(Boolean) } : null)} placeholder="Ex.: estudo, urgente, ideia" placeholderTextColor={theme.textDim} style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>MARCADOR</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {([{ key: undefined, label: 'Nenhum' }, { key: 'star', label: '★ Destaque' }, { key: 'important', label: '⚑ Importante' }, { key: 'warning', label: '⚠ Atenção' }, { key: 'done', label: '✓ Concluído' }] as const).map((option) => <TouchableOpacity key={option.key ?? 'none'} onPress={() => setDraftNode((node) => node ? { ...node, marker: option.key } : null)} style={[styles.emojiChip, { backgroundColor: draftNode?.marker === option.key ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: draftNode?.marker === option.key ? '#FFF' : theme.text, fontSize: 11, fontWeight: '700' }}>{option.label}</Text></TouchableOpacity>)}
              </View>
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>SÍNTESE DO TÓPICO</Text>
              <TextInput value={draftNode?.summary ?? ''} onChangeText={(summary) => setDraftNode((node) => node ? { ...node, summary } : null)} placeholder="Resumo curto do conteúdo deste tópico..." placeholderTextColor={theme.textDim} multiline style={[styles.input, { minHeight: 62, textAlignVertical: 'top', backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>VINCULAR A OUTRO MAPA</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                <TouchableOpacity onPress={() => setDraftNode((node) => node ? { ...node, linkedMapId: undefined } : null)} style={[styles.emojiChip, { backgroundColor: !draftNode?.linkedMapId ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: !draftNode?.linkedMapId ? '#FFF' : theme.text, fontSize: 11 }}>Sem vínculo</Text></TouchableOpacity>
                {docs.filter((doc) => doc.id !== activeDoc.id).map((doc) => <TouchableOpacity key={doc.id} onPress={() => setDraftNode((node) => node ? { ...node, linkedMapId: doc.id } : null)} style={[styles.emojiChip, { backgroundColor: draftNode?.linkedMapId === doc.id ? theme.accent : theme.surfaceAlt }]}><Text numberOfLines={1} style={{ color: draftNode?.linkedMapId === doc.id ? '#FFF' : theme.text, fontSize: 11 }}>{doc.title}</Text></TouchableOpacity>)}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, marginBottom: 10 }}
              >
                <TouchableOpacity
                  onPress={() =>
                    setDraftNode((d) => (d ? { ...d, emoji: undefined } : null))
                  }
                  style={[styles.emojiChip, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={{ color: theme.textDim, fontSize: 11 }}>
                    Sem emoji
                  </Text>
                </TouchableOpacity>
                {EMOJI_PRESETS.map((em) => (
                  <TouchableOpacity
                    key={em}
                    onPress={() =>
                      setDraftNode((d) => (d ? { ...d, emoji: em } : null))
                    }
                    style={[
                      styles.emojiChip,
                      {
                        backgroundColor:
                          draftNode?.emoji === em ? theme.accent : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 16 }}>{em}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                FORMATO DO NÓ
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, marginBottom: 10 }}
              >
                {NODE_SHAPES.map((sh) => {
                  const active = draftNode?.shape === sh.key;
                  return (
                    <TouchableOpacity
                      key={sh.key}
                      onPress={() =>
                        setDraftNode((d) => (d ? { ...d, shape: sh.key } : null))
                      }
                      style={[
                        styles.shapePill,
                        {
                          backgroundColor: active ? theme.accent : theme.surfaceAlt,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFF' : theme.text,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {sh.icon} {sh.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  flexWrap: 'wrap',
                }}
              >
                {COLOR_SWATCHES.map((hex) => (
                  <TouchableOpacity
                    key={hex}
                    onPress={() =>
                      setDraftNode((d) => (d ? { ...d, fillColor: hex } : null))
                    }
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: hex,
                      borderWidth: draftNode?.fillColor === hex ? 2.5 : 0,
                      borderColor: '#FFF',
                    }}
                  />
                ))}
                <TouchableOpacity
                  onPress={() =>
                    setDraftNode((d) => (d ? { ...d, bold: !d.bold } : null))
                  }
                  style={[
                    styles.miniSquare,
                    {
                      backgroundColor: draftNode?.bold
                        ? theme.accent
                        : theme.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>B</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    setDraftNode((d) => (d ? { ...d, italic: !d.italic } : null))
                  }
                  style={[                    styles.miniSquare,
                    {
                      backgroundColor: draftNode?.italic
                        ? theme.accent
                        : theme.surfaceAlt,
                    },
                  ]}                >
                  <Text style={{ color: '#FFF', fontStyle: 'italic', fontWeight: '700' }}>
                    I
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                COR DO TEXTO
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                {COLOR_SWATCHES.map((hex) => (
                  <TouchableOpacity
                    key={`text-${hex}`}
                    onPress={() => setDraftNode((d) => (d ? { ...d, textColor: hex } : null))}
                    style={{
                      width: 25, height: 25, borderRadius: 13, backgroundColor: hex,
                      borderWidth: draftNode?.textColor === hex ? 3 : 1,
                      borderColor: draftNode?.textColor === hex ? theme.accent : theme.border,
                    }}
                  />
                ))}
              </View>
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                TAMANHO DA FONTE
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <TouchableOpacity
                  onPress={() => setDraftNode((d) => d ? { ...d, fontSize: Math.max(9, (d.fontSize ?? 13) - 1) } : null)}
                  style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '800' }}>A−</Text>
                </TouchableOpacity>
                <Text style={{ color: theme.text, fontWeight: '800', minWidth: 32, textAlign: 'center' }}>
                  {draftNode?.fontSize ?? 13}
                </Text>
                <TouchableOpacity
                  onPress={() => setDraftNode((d) => d ? { ...d, fontSize: Math.min(24, (d.fontSize ?? 13) + 1) } : null)}
                  style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '800' }}>A+</Text>
                </TouchableOpacity>
                <Text style={{ color: theme.textDim, fontSize: 11 }}>9–24 pt</Text>
              </View>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                value={draftNode?.connLabel ?? ''}
                onChangeText={(cl) =>
                  setDraftNode((d) => (d ? { ...d, connLabel: cl } : null))
                }
                placeholder="Rótulo na linha de conexão (opcional)..."
                placeholderTextColor={theme.textDim}
              />

              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      marginBottom: 0,
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                      color: '#000000',
                    },
                  ]}
                  value={draftNode?.url ?? ''}
                  onChangeText={(u) =>
                    setDraftNode((d) => (d ? { ...d, url: u } : null))
                  }
                  placeholder="Link URL (https://...)..."
                  placeholderTextColor={theme.textDim}
                  autoCapitalize="none"
                />
                {!!draftNode?.url && (
                  <TouchableOpacity
                    onPress={() => {
                      const raw = draftNode.url!.trim();
                      const url = /^https?:\/\//i.test(raw)
                        ? raw
                        : `https://${raw}`;
                      setEditNodeModalVisible(false);
                      if (onOpenInBrowser) {
                        onOpenInBrowser(url, draftNode.title);
                      } else {
                        Linking.openURL(url);
                      }
                    }}
                    style={[
                      styles.actBtn,
                      { backgroundColor: '#000000', justifyContent: 'center' },
                    ]}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                      Abrir
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TouchableOpacity
                  onPress={pickNodeImage}
                  style={[
                    styles.actBtn,
                    {
                      flex: 1,
                      backgroundColor: theme.surfaceAlt,
                      alignItems: 'center',
                    },
                  ]}
                >
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                    {draftNode?.imageUri ? '🖼️ Trocar Foto' : '🖼️ Anexar Foto'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={toggleRecordNodeAudio}
                  style={[
                    styles.actBtn,
                    {
                      flex: 1,
                      backgroundColor: recorderState.isRecording
                        ? '#DC2626'
                        : theme.surfaceAlt,
                      alignItems: 'center',
                    },
                  ]}
                >
                  <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                    {recorderState.isRecording ? '■ Parar Voz' : '🎙 Gravar Voz'}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={pickNodeDocument}
                style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, alignSelf: 'stretch', alignItems: 'center', marginBottom: 8 }]}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                  {draftNode?.attachmentName ? '📎 Trocar arquivo anexado' : '📎 Anexar documento ou arquivo'}
                </Text>
              </TouchableOpacity>
              {!!draftNode?.attachmentUri && (
                <TouchableOpacity onPress={openNodeDocument} style={[styles.audioChip, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, marginBottom: 10 }]}>
                  <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>📄 {draftNode.attachmentName || 'Arquivo anexado'} · Abrir/compartilhar</Text>
                </TouchableOpacity>
              )}

              {draftNode?.imageUri && (
                <Image
                  source={{ uri: draftNode.imageUri }}
                  style={{
                    width: '100%',
                    height: 130,
                    borderRadius: 10,
                    marginBottom: 10,
                  }}
                  resizeMode="cover"
                />
              )}

              {draftNode?.audioUri && (
                <NodeAudioPlayer uri={draftNode.audioUri} theme={theme} />
              )}
              <TouchableOpacity
                onPress={pickNodeVideo}
                style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, alignSelf: 'stretch', alignItems: 'center', marginBottom: 8 }]}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                  {draftNode?.videoUri ? '🎬 Trocar vídeo' : '🎬 Anexar vídeo'}
                </Text>
              </TouchableOpacity>
              {!!draftNode?.videoUri && <NodeVideoPlayer uri={draftNode.videoUri} />}

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                LISTA DE TAREFAS DO NÓ
              </Text>
              {(draftNode?.todos ?? []).map((td, idx) => (
                <View
                  key={td.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <TouchableOpacity
                    onPress={() =>
                      setDraftNode((d) =>
                        d
                          ? {
                              ...d,
                              todos: (d.todos ?? []).map((t, i) =>
                                i === idx ? { ...t, done: !t.done } : t
                              ),
                            }
                          : null
                      )
                    }
                  >
                    <Text
                      style={{
                        fontSize: 16,
                        color: td.done ? '#10B981' : theme.textDim,
                      }}
                    >
                      {td.done ? '☑' : '☐'}
                    </Text>
                  </TouchableOpacity>
                  <Text style={{ flex: 1, color: theme.text, fontSize: 13 }}>
                    {td.text}
                  </Text>
                  <TouchableOpacity
                    onPress={() =>
                      setDraftNode((d) =>
                        d
                          ? {
                              ...d,
                              todos: (d.todos ?? []).filter((_, i) => i !== idx),
                            }
                          : null
                      )
                    }
                  >
                    <Text style={{ color: '#F87171', fontSize: 12 }}>✕</Text>                  </TouchableOpacity>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                <TextInput
                  style={[                    styles.input,
                    {
                      flex: 1,
                      marginBottom: 0,
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  value={newTodoText}
                  onChangeText={setNewTodoText}
                  placeholder="+ Adicionar tarefa ao nó..."
                  placeholderTextColor={theme.textDim}
                />
                <TouchableOpacity
                  onPress={() => {
                    if (!newTodoText.trim()) return;
                    setDraftNode((d) =>
                      d
                        ? {
                            ...d,
                            todos: [
                              ...(d.todos ?? []),
                              {
                                id: makeId('td'),
                                text: newTodoText.trim(),
                                done: false,
                              },
                            ],
                          }
                        : null
                    );
                    setNewTodoText('');
                  }}
                  style={[
                    styles.actBtn,
                    { backgroundColor: theme.accent, justifyContent: 'center' },
                  ]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>+</Text>
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={[styles.fieldLbl, { color: theme.textDim, marginBottom: 0 }]}>TABELA / MATRIZ COMPARATIVA</Text>
                <TouchableOpacity onPress={() => Alert.alert(draftNode?.tableData?.length ? 'Substituir tabela por matriz?' : 'Criar matriz', draftNode?.tableData?.length ? 'A tabela atual deste tópico será substituída pelo modelo de comparação. Deseja continuar?' : 'A matriz terá uma coluna de critérios e duas opções para comparar.', [{ text: 'Cancelar', style: 'cancel' }, { text: draftNode?.tableData?.length ? 'Substituir' : 'Criar matriz', style: draftNode?.tableData?.length ? 'destructive' : 'default', onPress: () => setDraftNode((d) => d ? { ...d, tableData: [['Critério', 'Opção A', 'Opção B'], ['Custo', '', ''], ['Benefícios', '', ''], ['Limitações', '', ''], ['Resultado', '', '']] } : null) }])} style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.accent }}>
                  <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>＋ Matriz</Text>
                </TouchableOpacity>
              </View>
              {(draftNode?.tableData ?? []).map((row, rowIndex) => (
                <View key={`table-row-${rowIndex}`} style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
                  {row.map((cell, colIndex) => (
                    <TextInput key={`table-cell-${rowIndex}-${colIndex}`} value={cell}
                      onChangeText={(value) => setDraftNode((d) => {
                        if (!d) return null;
                        const data = (d.tableData ?? [['Coluna 1', 'Coluna 2'], ['', '']]).map((r) => [...r]);
                        data[rowIndex][colIndex] = value;
                        return { ...d, tableData: data };
                      })}
                      placeholder={rowIndex === 0 ? `Coluna ${colIndex + 1}` : 'Valor'}
                      placeholderTextColor={theme.textDim}
                      style={[styles.input, { flex: 1, minWidth: 0, marginBottom: 0, backgroundColor: theme.bg, borderColor: theme.border, color: theme.text, paddingHorizontal: 8 }]} />
                  ))}
                  {rowIndex > 0 && <TouchableOpacity onPress={() => setDraftNode((d) => d ? { ...d, tableData: (d.tableData ?? []).filter((_, i) => i !== rowIndex) } : null)} style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text }}>−</Text></TouchableOpacity>}
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TouchableOpacity onPress={() => setDraftNode((d) => { if (!d) return null; const current = d.tableData ?? [['Coluna 1', 'Coluna 2'], ['', '']]; return { ...d, tableData: [...current, Array(Math.max(1, current[0]?.length ?? 2)).fill('')] }; })} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, flex: 1, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>＋ Linha</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setDraftNode((d) => { if (!d) return null; const current = d.tableData ?? [['Coluna 1', 'Coluna 2'], ['', '']]; return { ...d, tableData: current.map((r, i) => [...r, i === 0 ? `Coluna ${r.length + 1}` : '']) }; })} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, flex: 1, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>＋ Coluna</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setDraftNode((d) => d ? { ...d, tableData: undefined } : null)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Limpar</Text></TouchableOpacity>
              </View>
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>DADOS PARA GRÁFICO</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                {([['bar', 'Barras'], ['progress', 'Progresso'], ['list', 'Lista']] as const).map(([chartType, label]) => (
                  <TouchableOpacity key={chartType} onPress={() => setDraftNode((d) => d ? { ...d, chartType } : null)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: (draftNode?.chartType ?? 'bar') === chartType ? theme.accent : theme.surfaceAlt }}>
                    <Text style={{ color: (draftNode?.chartType ?? 'bar') === chartType ? '#FFF' : theme.text, fontSize: 11, fontWeight: '700' }}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(draftNode?.chartData ?? []).map((item, index) => (
                <View key={item.id} style={{ flexDirection: 'row', gap: 6, marginBottom: 6, alignItems: 'center' }}>
                  <TextInput value={item.label} onChangeText={(label) => setDraftNode((d) => d ? { ...d, chartData: (d.chartData ?? []).map((entry, i) => i === index ? { ...entry, label } : entry) } : null)} placeholder="Categoria" placeholderTextColor={theme.textDim} style={[styles.input, { flex: 1, marginBottom: 0, backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
                  <TextInput value={String(item.value)} onChangeText={(raw) => setDraftNode((d) => d ? { ...d, chartData: (d.chartData ?? []).map((entry, i) => i === index ? { ...entry, value: Number(raw.replace(',', '.')) || 0 } : entry) } : null)} keyboardType="numeric" placeholder="Valor" placeholderTextColor={theme.textDim} style={[styles.input, { width: 82, marginBottom: 0, backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
                  <TouchableOpacity onPress={() => setDraftNode((d) => d ? { ...d, chartData: (d.chartData ?? []).filter((_, i) => i !== index) } : null)} style={[styles.miniSquare, { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text }}>−</Text></TouchableOpacity>
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TouchableOpacity onPress={() => setDraftNode((d) => d ? { ...d, chartData: [...(d.chartData ?? []), { id: makeId('chart'), label: `Item ${(d.chartData ?? []).length + 1}`, value: 0 }] } : null)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, flex: 1, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>＋ Adicionar dado</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setDraftNode((d) => d ? { ...d, chartData: undefined } : null)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Limpar</Text></TouchableOpacity>
              </View>

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                ANOTAÇÕES COM FORMATAÇÃO
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {[
                  { label: 'B', token: '**texto**' },
                  { label: 'I', token: '*texto*' },
                  { label: 'U', token: '__texto__' },
                  { label: 'H1', token: '# Título' },
                  { label: 'Lista', token: '- Item' },
                  { label: '1.', token: '1. Item' },
                  { label: 'Código', token: '`código`' },
                ].map((item) => (
                  <TouchableOpacity key={item.label} onPress={() => setDraftNode((d) => {
                    if (!d) return null;
                    const current = d.notes ?? '';
                    const next = current ? current + (current.endsWith('\n') ? '' : '\n') + item.token : item.token;
                    return { ...d, notes: next };
                  })} style={{ minWidth: 38, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 7, backgroundColor: theme.surfaceAlt, alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontWeight: '800', fontSize: 11 }}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={{ color: theme.textDim, fontSize: 10, marginBottom: 6 }}>Insira títulos, listas, negrito, itálico, sublinhado e código. A prévia interpreta a formatação.</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.text,
                    minHeight: 74,
                    textAlignVertical: 'top',
                  },
                ]}
                value={draftNode?.notes ?? ''}
                onChangeText={(nt) =>
                  setDraftNode((d) => (d ? { ...d, notes: nt } : null))
                }
                multiline
                placeholder="Notas longas sobre este tópico..."
                placeholderTextColor={theme.textDim}
              />
            </ScrollView>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                gap: 12,
                marginTop: 8,
              }}
            >
              <TouchableOpacity
                onPress={() => setEditNodeModalVisible(false)}
                style={{ padding: 8 }}
              >
                <Text style={{ color: theme.textDim, fontWeight: '600' }}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (!draftNode) return;
                  if (selectedIds.length > 1) {
                    batchStyleSelected({
                      shape: draftNode.shape,
                      fillColor: draftNode.fillColor,
                      textColor: draftNode.textColor,
                      fontSize: draftNode.fontSize,
                      bold: draftNode.bold,
                      italic: draftNode.italic,
                    });
                  } else {
                    const nextNodes = activeDoc.nodes.map((n) =>
                      n.id === draftNode.id ? draftNode : n
                    );
                    commitActiveDoc({ ...activeDoc, nodes: nextNodes }, true);
                  }
                  setEditNodeModalVisible(false);
                }}
                style={[styles.saveBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={templateSaveVisible} transparent animationType="fade" onRequestClose={() => setTemplateSaveVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Salvar como modelo</Text>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>NOME DO MODELO</Text>
            <TextInput value={templateName} onChangeText={setTemplateName} placeholder="Ex.: Meu modelo de planejamento" placeholderTextColor={theme.textDim} style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => setTemplateSaveVisible(false)} style={[styles.actBtn, { flex: 1, alignItems: 'center', backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text, fontWeight: '700' }}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity onPress={saveActiveAsTemplate} style={[styles.saveBtn, { flex: 1, backgroundColor: theme.accent }]}><Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar modelo</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Meus Mapas & Modelos */}
      <Modal
        visible={mapsModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMapsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              {
                maxHeight: '84%',
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              🧠 Meus Mapas Mentais ({docs.length})
            </Text>
            <ScrollView>
              {docs.map((d) => (
                <View
                  key={d.id}
                  style={[
                    styles.mapRow,
                    {
                      backgroundColor:
                        d.id === activeDoc.id ? theme.accent : theme.surfaceAlt,
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => {
                      setActiveDocId(d.id);
                      setSelectedIds([d.nodes[0]?.id ?? '']);
                      setMapsModalVisible(false);
                      setTimeout(
                        () =>
                          webViewRef.current?.injectJavaScript(
                            'window.resetView && window.resetView(); true;'
                          ),
                        100
                      );
                    }}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>
                      {d.title}
                    </Text>
                    <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>
                      {d.nodes.length} nós • {MAP_THEMES[d.theme].label}
                    </Text>
                  </TouchableOpacity>
                  {docs.length > 1 && (
                    <TouchableOpacity
                      onPress={() => {
                        const filtered = docs.filter((x) => x.id !== d.id);
                        persistDocs(filtered);
                        if (activeDocId === d.id) {
                          setActiveDocId(filtered[0].id);
                        }                      }}
                    >
                      <Text style={{ color: '#FCA5A5', fontSize: 14 }}>🗑</Text>
                    </TouchableOpacity>
                  )}                </View>
              ))}

              <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 12 }]}>MINHA BIBLIOTECA DE MODELOS</Text>
              <TouchableOpacity onPress={() => { setTemplateName(activeDoc.title); setTemplateSaveVisible(true); }} style={[styles.menuBtn, { backgroundColor: theme.accent }]}>
                <Text style={{ color: '#FFF', fontWeight: '800' }}>＋ Salvar mapa atual como modelo</Text>
              </TouchableOpacity>
              {customTemplates.length === 0 ? (
                <Text style={{ color: theme.textDim, fontSize: 12, padding: 8 }}>Seus modelos personalizados aparecerão aqui.</Text>
              ) : customTemplates.map((tpl) => (
                <View key={tpl.id} style={[styles.mapRow, { backgroundColor: theme.surfaceAlt }]}>
                  <TouchableOpacity style={{ flex: 1 }} onPress={() => createMapFromSavedTemplate(tpl)}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{tpl.name}</Text>
                    <Text style={{ color: theme.textDim, fontSize: 11 }}>{tpl.doc.nodes.length} nós • Toque para criar uma cópia</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => Alert.alert('Excluir modelo?', `O modelo "${tpl.name}" será removido. Os mapas criados a partir dele não serão afetados.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Excluir', style: 'destructive', onPress: () => persistCustomTemplates(customTemplates.filter((item) => item.id !== tpl.id)) }])}>
                    <Text style={{ color: '#FCA5A5', fontSize: 14, padding: 8 }}>🗑</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 12 }]}>
                CRIAR NOVO MAPA COM MODELO:
              </Text>
              {(
                [
                  { k: 'blank', l: '📄 Mapa em Branco' },
                  { k: 'brainstorm', l: '🧠 Brainstorming Radial' },
                  { k: 'study', l: '📚 Plano de Estudos Balanceado' },
                  { k: 'project', l: '🚀 Plano de Projeto (Árvore)' },
                  { k: 'org', l: '👑 Organograma' },
                  { k: 'business', l: '🏢 Plano de Negócio' },
                  { k: 'personal', l: '🌱 Planejamento Pessoal' },
                  { k: 'course', l: '🎓 Estrutura de Curso' },
                  { k: 'decision', l: '⚖️ Análise de Decisão' },
                ] as const
              ).map((tpl) => (
                <TouchableOpacity
                  key={tpl.k}
                  onPress={() => {
                    const newDoc = createTemplateDoc(tpl.k, tpl.k === 'blank' ? 'paper' : activeDoc.theme);
                    persistDocs([newDoc, ...docs]);
                    setActiveDocId(newDoc.id);
                    setSelectedIds(newDoc.nodes[0]?.id ? [newDoc.nodes[0].id] : []);
                    setMapsModalVisible(false);
                  }}
                  style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {tpl.l}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setMapsModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={arrangeModalVisible} transparent animationType="fade" onRequestClose={() => setArrangeModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '82%' }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>▦ Edição avançada em lote</Text>
            <Text style={{ color: theme.textDim, fontSize: 12, marginBottom: 12 }}>Selecione dois ou mais tópicos usando o botão Multi. Alinhamento e distribuição alteram apenas as posições.</Text>
            <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>MOVER SELEÇÃO</Text>
            <Text style={{ color: theme.textDim, fontSize: 11, marginBottom: 8 }}>Desloca os tópicos selecionados junto com todos os seus descendentes, sem separar os ramos.</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(-20, 0)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>← 20</Text></TouchableOpacity>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(0, -20)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>↑ 20</Text></TouchableOpacity>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(0, 20)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>↓ 20</Text></TouchableOpacity>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(20, 0)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>→ 20</Text></TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 14 }}>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(-5, 0)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontSize: 11 }}>← 5 fino</Text></TouchableOpacity>
              <TouchableOpacity disabled={!selectedIds.length} onPress={() => moveSelectedNodesBy(5, 0)} style={[styles.actBtn, { backgroundColor: theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.45 }]}><Text style={{ color: theme.text, fontSize: 11 }}>5 fino →</Text></TouchableOpacity>
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>ALINHAR HORIZONTALMENTE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
              {([{k:'left',t:'Esquerda'},{k:'centerX',t:'Centro'},{k:'right',t:'Direita'}] as const).map((item) => <TouchableOpacity key={item.k} onPress={() => arrangeSelectedNodes(item.k)} style={[styles.actBtn,{backgroundColor:theme.surfaceAlt}]}><Text style={{color:theme.text,fontWeight:'700'}}>{item.t}</Text></TouchableOpacity>)}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>ALINHAR VERTICALMENTE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
              {([{k:'top',t:'Topo'},{k:'centerY',t:'Meio'},{k:'bottom',t:'Base'}] as const).map((item) => <TouchableOpacity key={item.k} onPress={() => arrangeSelectedNodes(item.k)} style={[styles.actBtn,{backgroundColor:theme.surfaceAlt}]}><Text style={{color:theme.text,fontWeight:'700'}}>{item.t}</Text></TouchableOpacity>)}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>DISTRIBUIR ESPAÇAMENTO</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
              <TouchableOpacity onPress={() => arrangeSelectedNodes('distributeX')} style={[styles.actBtn,{backgroundColor:theme.surfaceAlt}]}><Text style={{color:theme.text,fontWeight:'700'}}>↔ Horizontal</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => arrangeSelectedNodes('distributeY')} style={[styles.actBtn,{backgroundColor:theme.surfaceAlt}]}><Text style={{color:theme.text,fontWeight:'700'}}>↕ Vertical</Text></TouchableOpacity>
            </View>

            <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 14 }]}>ÁREAS INDEPENDENTES DO MAPA</Text>
            <Text style={{ color: theme.textDim, fontSize: 11, marginBottom: 8 }}>Crie uma região visual atrás dos tópicos selecionados. A área não muda a hierarquia nem prende os nós.</Text>
            <TouchableOpacity onPress={createZoneFromSelection} disabled={selectedIds.length === 0} style={[styles.menuBtn, { backgroundColor: selectedIds.length ? theme.accent : theme.surfaceAlt, opacity: selectedIds.length ? 1 : 0.5 }]}>
              <Text style={{ color: selectedIds.length ? '#FFF' : theme.text, fontWeight: '700' }}>＋ Criar área ao redor da seleção ({selectedIds.length})</Text>
            </TouchableOpacity>
            {(activeDoc.zones ?? []).map((zone) => (
              <View key={zone.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.surfaceAlt, borderRadius: 8, padding: 9, marginTop: 7, borderLeftWidth: 4, borderLeftColor: zone.color }}>
                <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{zone.title}</Text>
                <TouchableOpacity onPress={() => Alert.alert('Excluir área?', 'Os tópicos continuarão no mapa. Somente esta região visual será removida.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Excluir', style: 'destructive', onPress: () => deleteMindMapZone(zone.id) }])} style={[styles.actBtn, { backgroundColor: theme.bg }]}>
                  <Text style={{ color: '#FCA5A5', fontSize: 11, fontWeight: '700' }}>Excluir</Text>
                </TouchableOpacity>
              </View>
            ))}
            <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 14 }]}>GRUPOS DE TÓPICOS</Text>
            <TextInput value={groupNameDraft} onChangeText={setGroupNameDraft} placeholder="Nome do novo grupo (opcional)" placeholderTextColor={theme.textDim} style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text, marginBottom: 8 }]} />
            <TouchableOpacity disabled={selectedIds.length < 2} onPress={createNodeGroup} style={[styles.menuBtn, { backgroundColor: selectedIds.length > 1 ? theme.accent : theme.surfaceAlt, opacity: selectedIds.length > 1 ? 1 : 0.5 }]}>
              <Text style={{ color: selectedIds.length > 1 ? '#FFF' : theme.text, fontWeight: '700' }}>＋ Criar grupo com tópicos selecionados ({selectedIds.length})</Text>
            </TouchableOpacity>
            {(activeDoc.nodeGroups ?? []).map((group) => (
              <View key={group.id} style={{ backgroundColor: theme.surfaceAlt, borderRadius: 10, padding: 9, marginTop: 8, borderLeftWidth: 4, borderLeftColor: group.color }}>
                <TouchableOpacity onPress={() => selectNodeGroup(group.id)}><Text style={{ color: theme.text, fontWeight: '800' }}>{group.name} · {(activeDoc.nodes as (MindMapNode & { groupId?: string })[]).filter((node) => node.groupId === group.id).length} tópicos</Text><Text style={{ color: theme.textDim, fontSize: 11 }}>Toque para selecionar e mover o grupo · {group.collapsed ? 'Recolhido' : 'Expandido'}</Text></TouchableOpacity>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
                  <TouchableOpacity onPress={() => toggleNodeGroupCollapsed(group.id)} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text,fontSize:11}}>{group.collapsed ? '▾ Expandir' : '▸ Recolher'}</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => { setGroupNameDraft(group.name); setRenameGroupId(group.id); }} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text,fontSize:11}}>Renomear</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => moveNodeGroup(group.id,-20,0)} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text}}>←</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => moveNodeGroup(group.id,20,0)} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text}}>→</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => moveNodeGroup(group.id,0,-20)} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text}}>↑</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => moveNodeGroup(group.id,0,20)} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:theme.text}}>↓</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => Alert.alert('Desfazer agrupamento?', 'Os tópicos permanecerão no mapa, mas deixarão de pertencer a este grupo.', [{text:'Cancelar',style:'cancel'},{text:'Desfazer',style:'destructive',onPress:()=>dissolveNodeGroup(group.id)}])} style={[styles.actBtn,{backgroundColor:theme.bg}]}><Text style={{color:'#FCA5A5',fontSize:11}}>Desagrupar</Text></TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: 7, marginTop: 9 }}>
                  {COLOR_SWATCHES.map((color) => <TouchableOpacity key={color} onPress={() => recolorNodeGroup(group.id,color)} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color, borderWidth: group.color === color ? 3 : 1, borderColor: theme.text }} />)}
                </View>
              </View>
            ))}
            <Text style={[styles.fieldLbl, { color: theme.textDim }]}>FORMATAÇÃO</Text>
            <TouchableOpacity disabled={selectedIds.length < 2} onPress={applyStyleToSelection} style={[styles.menuBtn,{backgroundColor:selectedIds.length > 1 ? theme.accent : theme.surfaceAlt,opacity:selectedIds.length > 1 ? 1 : 0.5}]}>
              <Text style={{color:selectedIds.length > 1 ? '#FFF' : theme.text,fontWeight:'700'}}>Aplicar estilo do tópico principal aos selecionados</Text>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 7, marginTop: 8 }}>
              <TouchableOpacity disabled={selectedIds.length < 2} onPress={duplicateSelectedNode} style={[styles.actBtn, { flex: 1, alignItems: 'center', backgroundColor: selectedIds.length > 1 ? theme.accent : theme.surfaceAlt, opacity: selectedIds.length > 1 ? 1 : 0.5 }]}>
                <Text style={{ color: selectedIds.length > 1 ? '#FFF' : theme.text, fontWeight: '700', fontSize: 11 }}>⎘ Duplicar seleção</Text>
              </TouchableOpacity>
              <TouchableOpacity disabled={selectedIds.length < 2} onPress={() => Alert.alert('Excluir seleção?', `Os tópicos selecionados e seus descendentes serão removidos. O centro do mapa será preservado.`, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Excluir', style: 'destructive', onPress: deleteSelectedNodes }])} style={[styles.actBtn, { flex: 1, alignItems: 'center', backgroundColor: selectedIds.length > 1 ? '#450A0A' : theme.surfaceAlt, opacity: selectedIds.length > 1 ? 1 : 0.5 }]}>
                <Text style={{ color: selectedIds.length > 1 ? '#FCA5A5' : theme.text, fontWeight: '700', fontSize: 11 }}>⌫ Excluir seleção</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 12 }]}>COR RÁPIDA DA SELEÇÃO</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignItems: 'center' }}>
              {COLOR_SWATCHES.map((color) => (
                <TouchableOpacity key={color} disabled={selectedIds.length < 2} onPress={() => batchStyleSelected({ fillColor: color })} accessibilityRole="button" accessibilityLabel={`Aplicar cor ${color} aos tópicos selecionados`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, borderWidth: 2, borderColor: selectedIds.length > 1 ? theme.text : theme.border, opacity: selectedIds.length > 1 ? 1 : 0.35 }} />
              ))}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 12 }]}>COR DO TEXTO</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignItems: 'center' }}>
              {['#FFFFFF', '#F8FAFC', '#CBD5E1', '#64748B', '#334155', '#0F172A', '#FDE68A', '#FCA5A5'].map((color) => (
                <TouchableOpacity key={color} disabled={selectedIds.length < 2} onPress={() => batchStyleSelected({ textColor: color })} accessibilityRole="button" accessibilityLabel={`Aplicar texto ${color} aos tópicos selecionados`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, borderWidth: 2, borderColor: theme.text, opacity: selectedIds.length > 1 ? 1 : 0.35 }} />
              ))}
            </View>
            <Text style={[styles.fieldLbl, { color: theme.textDim, marginTop: 12 }]}>FORMATO DOS TÓPICOS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {NODE_SHAPES.map((shape) => (
                <TouchableOpacity key={shape.key} disabled={selectedIds.length < 2} onPress={() => batchStyleSelected({ shape: shape.key })} style={[styles.actBtn, { backgroundColor: selectedIds.length > 1 ? theme.bg : theme.surfaceAlt, opacity: selectedIds.length > 1 ? 1 : 0.4 }]}>
                  <Text style={{ color: theme.text, fontSize: 11 }}>{shape.icon} {shape.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity disabled={selectedIds.length < 2} onPress={() => { setSelectedIds([]); setMultiSelectMode(false); setContextToolbarVisible(false); setContextMoreVisible(false); }} style={[styles.menuBtn, { marginTop: 10, backgroundColor: theme.surfaceAlt, opacity: selectedIds.length > 1 ? 1 : 0.45 }]}>
              <Text style={{ color: theme.text, fontWeight: '700', textAlign: 'center' }}>Limpar seleção múltipla</Text>
            </TouchableOpacity>
            </ScrollView>
            <TouchableOpacity onPress={() => setArrangeModalVisible(false)} style={{ alignItems: 'center', paddingTop: 12 }}><Text style={{ color: theme.textDim, fontWeight: '700' }}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>


      <Modal visible={!!renameGroupId} transparent animationType="fade" onRequestClose={() => { setRenameGroupId(null); setGroupNameDraft(''); }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Renomear grupo</Text>
            <TextInput value={groupNameDraft} onChangeText={setGroupNameDraft} placeholder="Nome do grupo" placeholderTextColor={theme.textDim} style={[styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => { setRenameGroupId(null); setGroupNameDraft(''); }} style={[styles.actBtn, { flex: 1, alignItems: 'center', backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text, fontWeight: '700' }}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => renameGroupId && renameNodeGroup(renameGroupId)} style={[styles.saveBtn, { flex: 1, backgroundColor: theme.accent }]}><Text style={{ color: '#FFF', fontWeight: '700' }}>Salvar</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Layout */}
      <Modal
        visible={layoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLayoutModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              📐 Esquema de Layout
            </Text>
            <TouchableOpacity
              style={[styles.menuBtn, { backgroundColor: theme.accent, marginTop: 8 }]}
              onPress={() => {
                const laidOut = optimizeMindMapLayout(activeDoc.nodes, activeDoc.layout);
                commitActiveDoc({ ...activeDoc, nodes: laidOut }, true);
                setLayoutModalVisible(false);
                setTimeout(() => webViewRef.current?.injectJavaScript('window.resetView && window.resetView(); true;'), 100);
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800' }}>✨ Organizar automaticamente e evitar sobreposições</Text>
            </TouchableOpacity>
            {LAYOUT_MODES.map((m) => (
              <TouchableOpacity
                key={m.key}
                style={[
                  styles.menuBtn,
                  {
                    backgroundColor:
                      activeDoc.layout === m.key
                        ? theme.accent
                        : theme.surfaceAlt,
                  },
                ]}
                onPress={() => {
                  const laidOut = optimizeMindMapLayout(activeDoc.nodes, m.key);
                  commitActiveDoc(
                    { ...activeDoc, layout: m.key, nodes: laidOut },
                    true
                  );
                  setLayoutModalVisible(false);
                }}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setLayoutModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Temas */}
      <Modal
        visible={themeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setThemeModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              {
                maxHeight: '78%',
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              🎨 Tema do Mapa Mental
            </Text>
            <ScrollView>
              {(Object.keys(MAP_THEMES) as MapThemeKey[]).map((tk) => {
                const info = MAP_THEMES[tk];
                return (
                  <TouchableOpacity
                    key={tk}
                    style={[
                      styles.menuBtn,
                      {
                        backgroundColor: info.canvasBg,
                        borderWidth: 1.5,
                        borderColor:
                          activeDoc.theme === tk ? '#000000' : info.lineColor,
                      },
                    ]}
                    onPress={() => {
                      const nextNodes = activeDoc.nodes.map((n, idx) => ({
                        ...n,
                        fillColor:
                          n.parentId === null
                            ? info.rootFill
                            : info.branchColors[idx % info.branchColors.length],
                      }));
                      commitActiveDoc(
                        { ...activeDoc, theme: tk, nodes: nextNodes },
                        true
                      );
                      setThemeModalVisible(false);
                    }}
                  >
                    <Text
                      style={{
                        color: tk === 'paper' ? '#0F172A' : '#FFFFFF',
                        fontWeight: '800',
                      }}
                    >
                      {info.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setThemeModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Estilo das Linhas */}
      <Modal
        visible={lineModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLineModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.surface, borderColor: theme.border },            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              〰 Estilo das Conexões
            </Text>
            {LINE_STYLES.map((ls) => (
              <TouchableOpacity
                key={ls.key}
                style={[
                  styles.menuBtn,
                  {
                    backgroundColor:
                      activeDoc.lineStyle === ls.key
                        ? theme.accent
                        : theme.surfaceAlt,
                  },
                ]}
                onPress={() => {
                  commitActiveDoc({ ...activeDoc, lineStyle: ls.key }, true);
                  setLineModalVisible(false);
                }}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  {ls.label}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setLineModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Re-anexar Nó */}
      <Modal
        visible={reattachModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReattachModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              {
                maxHeight: '75%',
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              🔀 Mover "{selectedNode?.title}" para:
            </Text>
            <ScrollView>
              {activeDoc.nodes
                .filter((n) => !!selectedNode && n.id !== selectedNode.id && canReparentMindMapNode(activeDoc.nodes, selectedNode.id, n.id))
                .map((candidate) => (
                  <TouchableOpacity
                    key={candidate.id}
                    style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
                    onPress={() => {
                      if (!selectedNode || !canReparentMindMapNode(activeDoc.nodes, selectedNode.id, candidate.id)) {
                        Alert.alert('Movimentação inválida', 'Um tópico não pode ser movido para dentro de si mesmo ou de seus descendentes.');
                        return;
                      }
                      const nextNodes = activeDoc.nodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, parentId: candidate.id } : n
                      );
                      const laid = computeAutoLayout(nextNodes, activeDoc.layout);
                      commitActiveDoc({ ...activeDoc, nodes: laid }, true);
                      setReattachModalVisible(false);
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>
                      {candidate.emoji ? `${candidate.emoji} ` : ''}
                      {candidate.title}
                    </Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setReattachModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>
                Cancelar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Assistente IA & Importar */}
      <Modal
        visible={aiImportModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAiImportModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              {
                maxHeight: '86%',
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              ✨ Assistente IA & Importar Mapa
            </Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                1. GERAR MAPA INSTANTÂNEO DE UM TÓPICO
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                value={aiTopicInput}
                onChangeText={setAiTopicInput}
                placeholder="Digite o tema (ex: Produção Musical, Marketing)..."
                placeholderTextColor={theme.textDim}
              />
              <Text style={{ color: theme.textDim, fontSize: 11, marginBottom: 8 }}>
                {aiGenerating ? aiProgressText : geminiApiKey.trim() ? 'Gemini conectado: a IA desenvolve o assunto em etapas, sem limite artificial de tópicos.' : 'Configure sua chave Gemini em Configurações > IA para ativar a geração real.'}
              </Text>
              {aiGenerating && (
                <TouchableOpacity onPress={() => aiAbortControllerRef.current?.abort()} style={{ alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: theme.surfaceAlt, marginBottom: 8 }}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>■ Parar geração e salvar progresso</Text>
                </TouchableOpacity>
              )}
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
                <TouchableOpacity
                  disabled={aiGenerating}
                  onPress={() => generateSmartMapFromTopic('new')}
                  style={[
                    styles.saveBtn,
                    { flex: 1, backgroundColor: theme.accent, alignItems: 'center', opacity: aiGenerating ? 0.55 : 1 },
                  ]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                    {aiGenerating ? '⏳ Gerando...' : '✨ Gerar com Gemini'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={aiGenerating || !selectedNode}
                  onPress={() => generateSmartMapFromTopic('expand')}
                  style={[styles.saveBtn, { flex: 1, backgroundColor: theme.surfaceAlt, alignItems: 'center', opacity: aiGenerating || !selectedNode ? 0.45 : 1 }]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                    ＋ Expandir selecionado
                  </Text>
                </TouchableOpacity>
                {onOpenInBrowser && (
                  <TouchableOpacity
                    onPress={() => {
                      const prompt = encodeURIComponent(
                        `Analise o meu mapa mental "${activeDoc.title}" (${buildOutlineMarkdown()}) e sugira novos ramos e ideias que estou esquecendo em formato de lista com recuo.`
                      );
                      setAiImportModalVisible(false);
                      onOpenInBrowser(
                        `https://chatgpt.com/?q=${prompt}`,
                        'ChatGPT • Mapa Mental'
                      );
                    }}
                    style={[
                      styles.saveBtn,
                      { backgroundColor: '#10B981', alignItems: 'center' },
                    ]}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                      🤖 ChatGPT
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={[styles.fieldLbl, { color: theme.textDim }]}>
                2. IMPORTAR ESTRUTURA / MARKDOWN (COLE TÓPICOS COM RECUO)
              </Text>
              <TextInput
                style={[                  styles.input,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,                    color: theme.text,
                    minHeight: 110,
                    textAlignVertical: 'top',
                  },
                ]}
                value={importMarkdownText}
                onChangeText={setImportMarkdownText}
                multiline
                placeholder={'Tema Central\n  Ramo 1\n    Subtópico A\n  Ramo 2'}
                placeholderTextColor={theme.textDim}
              />
              <TouchableOpacity
                onPress={importFromIndentedMarkdown}
                style={[
                  styles.saveBtn,
                  { backgroundColor: '#000000', alignItems: 'center' },
                ]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  📥 Converter Texto em Mapa Mental
                </Text>
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setAiImportModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 10 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Prévia rápida do tópico */}
      <Modal visible={!!previewNode} transparent animationType="fade" onRequestClose={() => setPreviewNodeId(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '78%' }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>{previewNode?.emoji ? `${previewNode.emoji} ` : ''}{previewNode?.title ?? 'Tópico'}</Text>
            {!!previewNode?.marker && <Text style={{ color: theme.accent, fontWeight: '800', marginBottom: 6 }}>{({ star: '★ Destaque', important: '⚑ Importante', warning: '⚠ Atenção', done: '✓ Concluído' } as Record<string, string>)[previewNode.marker]}</Text>}
            {!!previewNode?.tags?.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>{previewNode.tags.map((tag) => <View key={tag} style={{ backgroundColor: theme.surfaceAlt, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 }}><Text style={{ color: theme.text, fontSize: 11 }}>#{tag}</Text></View>)}</View>}
            {!!previewNode?.summary && <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: 8, padding: 10, marginBottom: 10 }}><Text style={{ color: theme.text, fontWeight: '800', fontSize: 11, marginBottom: 4 }}>SÍNTESE</Text><Text style={{ color: theme.text, fontSize: 13, lineHeight: 19 }}>{previewNode.summary}</Text></View>}
            {!!previewNode?.linkedMapId && <TouchableOpacity onPress={() => openLinkedMap(previewNode.linkedMapId)} style={[styles.actBtn, { backgroundColor: theme.accent, marginBottom: 10, alignItems: 'center' }]}><Text style={{ color: '#FFF', fontWeight: '800' }}>↗ Abrir mapa vinculado: {docs.find((doc) => doc.id === previewNode.linkedMapId)?.title ?? 'Mapa'}</Text></TouchableOpacity>}
            <ScrollView>
              {!!previewNode?.tableData?.length && <View style={{ marginBottom: 12, borderWidth: 1, borderColor: theme.border, borderRadius: 8, overflow: 'hidden' }}>{previewNode.tableData.map((row, rowIndex) => <View key={`preview-table-${rowIndex}`} style={{ flexDirection: 'row', borderBottomWidth: rowIndex === previewNode.tableData!.length - 1 ? 0 : 1, borderColor: theme.border }}>{row.map((cell, colIndex) => <Text key={`preview-cell-${rowIndex}-${colIndex}`} style={{ flex: 1, padding: 8, color: theme.text, fontWeight: rowIndex === 0 ? '800' : '400', backgroundColor: rowIndex === 0 ? theme.surfaceAlt : theme.surface }}>{cell || '—'}</Text>)}</View>)}</View>}
              {!!previewNode?.chartData?.length && <View style={{ marginBottom: 12, padding: 10, backgroundColor: theme.surfaceAlt, borderRadius: 8 }}>
                <Text style={{ color: theme.textDim, fontSize: 10, fontWeight: '800', marginBottom: 10 }}>{(previewNode.chartType ?? 'bar') === 'bar' ? 'GRÁFICO DE BARRAS' : previewNode.chartType === 'progress' ? 'INDICADORES DE PROGRESSO' : 'DADOS EM LISTA'}</Text>
                {previewNode.chartData.map((item) => {
                  const maxValue = Math.max(1, ...previewNode.chartData!.map((entry) => Math.max(0, entry.value)));
                  const percentage = Math.max(0, Math.min(100, item.value / maxValue * 100));
                  return <View key={item.id} style={{ marginBottom: 9 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ color: theme.text, fontSize: 12, flex: 1 }}>{item.label}</Text>
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>{item.value}{previewNode.chartType === 'progress' ? '%' : ''}</Text>
                    </View>
                    {previewNode.chartType !== 'list' && <View style={{ height: previewNode.chartType === 'progress' ? 12 : 18, borderRadius: 6, backgroundColor: theme.border, overflow: 'hidden' }}>
                      <View style={{ width: percentage + '%', height: '100%', backgroundColor: theme.accent, borderRadius: 6 }} />
                    </View>}
                  </View>;
                })}
              </View>}
              {!!previewNode?.notes && <View style={{ marginBottom: 12, gap: 3 }}>{renderMindMapNote(previewNode.notes, theme)}</View>}
              {!!previewNode?.imageUri && <Image source={{ uri: previewNode.imageUri }} style={{ width: '100%', height: 180, borderRadius: 10, marginBottom: 12 }} resizeMode="contain" />}
              {!!previewNode?.videoUri && <NodeVideoPlayer uri={previewNode.videoUri} />}
              {!!previewNode?.audioUri && <NodeAudioPlayer uri={previewNode.audioUri} theme={theme} />}
              {(previewNode?.todos ?? []).map((todo) => <Text key={todo.id} style={{ color: theme.text, paddingVertical: 4 }}>{todo.done ? '☑' : '☐'} {todo.text}</Text>)}
              {!!previewNode?.attachmentUri && <TouchableOpacity onPress={async () => { try { await shareLocalFile(previewNode.attachmentUri!, previewNode.attachmentMimeType); } catch (err) { Alert.alert('Erro ao abrir arquivo', String(err)); } }} style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt, marginTop: 10 }]}><Text style={{ color: theme.accent, fontWeight: '700' }}>📎 Abrir arquivo: {previewNode.attachmentName || 'Anexo'}</Text></TouchableOpacity>}
               {!!previewNode?.url && <View style={{ backgroundColor: theme.surfaceAlt, borderColor: theme.border, borderWidth: 1, borderRadius: 10, padding: 12, marginTop: 10 }}>
                 <Text style={{ color: theme.textDim, fontSize: 10, fontWeight: '800', marginBottom: 5 }}>PRÉVIA DO LINK</Text>
                 <Text numberOfLines={2} style={{ color: theme.text, fontWeight: '800', fontSize: 13, marginBottom: 4 }}>{previewNode.title || 'Link associado'}</Text>
                 <Text numberOfLines={2} style={{ color: theme.accent, fontSize: 12 }}>{previewNode.url}</Text>
                 <TouchableOpacity onPress={() => Linking.openURL(previewNode.url!.startsWith('http://') || previewNode.url!.startsWith('https://') ? previewNode.url! : 'https://' + previewNode.url!)} style={[styles.menuBtn, { backgroundColor: theme.accent, marginTop: 10, marginBottom: 0 }]}><Text style={{ color: '#FFF', fontWeight: '800', textAlign: 'center' }}>↗ Abrir página no navegador</Text></TouchableOpacity>
               </View>}
              {!previewNode?.notes && !previewNode?.summary && !previewNode?.tags?.length && !previewNode?.marker && !previewNode?.linkedMapId && !previewNode?.tableData?.length && !previewNode?.chartData?.length && !previewNode?.imageUri && !previewNode?.audioUri && !previewNode?.videoUri && !previewNode?.attachmentUri && !(previewNode?.todos?.length) && !previewNode?.url && <Text style={{ color: theme.textDim }}>Este tópico ainda não possui conteúdo adicional.</Text>}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <TouchableOpacity onPress={() => setPreviewNodeId(null)} style={[styles.saveBtn, { backgroundColor: theme.surfaceAlt, flex: 1, alignItems: 'center' }]}><Text style={{ color: theme.text, fontWeight: '700' }}>Fechar</Text></TouchableOpacity>
              {!!previewNode && <TouchableOpacity onPress={() => { openEditModal(previewNode); setPreviewNodeId(null); }} style={[styles.saveBtn, { backgroundColor: theme.accent, flex: 1, alignItems: 'center' }]}><Text style={{ color: '#FFF', fontWeight: '700' }}>Editar tópico</Text></TouchableOpacity>}
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Exportar */}
      <Modal
        visible={exportModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setExportModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              📤 Exportar Mapa Mental
            </Text>
            <TouchableOpacity style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]} onPress={importMindMapJson}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>📥 Importar mapa JSON</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
              onPress={handleExportSpaces}
            >
              <Text style={{ color: theme.text, fontWeight: '700' }}>
                📄 Enviar para Espaços do Nexus
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
              onPress={() => {
                setExportModalVisible(false);
                handleExportPdf();
              }}
            >
              <Text style={{ color: '#F43F5E', fontWeight: '700' }}>
                📕 Exportar PDF
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
              onPress={() => {
                Share.share({
                  title: `${activeDoc.title}.md`,
                  message: buildOutlineMarkdown(),
                });
              }}
            >
              <Text style={{ color: '#000000', fontWeight: '700' }}>
                📝 Exportar Markdown / Tópicos
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuBtn, { backgroundColor: theme.surfaceAlt }]}
              onPress={handleExportJsonFile}
            >
              <Text style={{ color: theme.text, fontWeight: '700' }}>
                💾 Exportar JSON
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setExportModalVisible(false)}
              style={{ alignItems: 'center', paddingTop: 8 }}
            >
              <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  mapPickerPill: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillTag: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  subBar: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  subChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  searchStrip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 10,    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  zoomFloat: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    gap: 6,
  },
  zoomCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomTxt: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  outlineRow: {
    flexDirection: 'row',
    alignItems: 'center',    paddingVertical: 10,
    paddingRight: 10,
    borderBottomWidth: 0.5,
    gap: 6,
  },
  miniSquare: {
    width: 28,
    height: 28,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomActionBar: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
  },
  presentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  presentBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 12 },
  fieldLbl: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 10,
  },
  emojiChip: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10 },
  shapePill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  audioChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 10,
  },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9 },
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    gap: 8,
  },
  menuBtn: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
});
