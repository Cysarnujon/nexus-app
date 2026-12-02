import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './src/auth/AuthProvider';
import GoogleLoginScreen from './src/components/GoogleLoginScreen';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  Share,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  CourseItem,
  CourseLessonItem,
  CourseModuleItem,
  LessonSourceType,
  NexusNode,
  NodeSnapshot,
  deleteCourseCascade,
  deleteCourseLesson,
  deleteCourseModuleCascade,
  deleteNodesByIds,
  exportBackupJson,
  getAllCourseLessons,
  getAllCourseModules,
  getAllCourses,
  getAllNodes,
  getAppMeta,
  getNodeSnapshots,
  importBackupJson,
  initDatabase,
  insertCourse,
  insertCourseLesson,
  insertCourseModule,
  insertNode,
  renameCourse,
  renameCourseModule,
  saveNodeSnapshot,
  setAllNodesExpanded,
  setAppMeta,
  setNodeExpanded,
  setNodeFavorite,
  swapCourseLessonOrder,
  swapCourseModuleOrder,
  swapCourseOrder,
  swapSiblingOrder,
  updateCourseLesson,
  updateNodeContent,
  updateNodeParent,
} from './src/database/db';
import BlockEditor from './src/components/BlockEditor';
import UnifiedHtmlEditor from './src/components/UnifiedHtmlEditor';
import UnifiedEditorNative from './src/components/UnifiedEditorNative';
import GraphView from './src/components/GraphView';
import { TagsView, TasksView } from './src/components/BrainViews';
import HomeSearchView, {
  SavedSearchItem,
  SearchSource,
} from './src/components/HomeSearchView';
import InAppBrowser from './src/components/InAppBrowser';
import CoursesView from './src/components/CoursesView';
import ProductivityHubView from './src/components/ProductivityHubView';
import PrivacyHubView from './src/privacy/PrivacyHubView';
import InfoHubView, { InfoSubTab } from './src/components/InfoHubView';
import RoutineView from './src/components/RoutineView';
import MediaTrackerView, { TrackerTab } from './src/components/MediaTrackerView';
import NexusMediaView from './src/components/NexusMediaView';
import BookmarksView from './src/components/BookmarksView';
import MementoDbView from './src/components/MementoDbView';
import AppDrawer, { DrawerDestination } from './src/components/AppDrawer';
import OfficeView, { OfficeTool } from './src/components/OfficeView';
import {
  DEFAULT_EDITOR_PREFS,
  DEFAULT_TOOLBAR_IDS,
  EditorPrefs,
  LIGHT_THEME,
  PAGE_TEMPLATES,
  ToolbarToolId,
  blocksToMarkdown,
  buildTemplateContent,
  createBlock,
  extractPlainTextFromContent,
  parseContentToBlocks,
  serializeBlocks,
} from './src/editor/blocks';
import { exportNoteToPdf, printNote } from './src/utils/media';
import { createAutomaticNexusBackup, createNexusBackup, restoreNexusBackup, shareNexusBackup } from './src/utils/backup';

type MainTab = 'home' | 'spaces' | 'graph' | 'tags' | 'tasks';

type OverlayScreen =
  | null
  | { kind: 'courses'; courseId?: string | null }
  | { kind: 'productivity' }
  | { kind: 'privacy' }
  | { kind: 'memento' }
  | { kind: 'info'; tab: InfoSubTab }
  | { kind: 'routine' }
  | { kind: 'bookmarks' }
  | { kind: 'tracker'; tab: TrackerTab }
  | { kind: 'media' }
  | { kind: 'office'; tool?: OfficeTool }
;

interface BrowserSession {
  url: string;
  title: string;
  sourceId: string;
  sourceName: string;
  sourceIcon: string;
  query: string;
}

const ANDROID_BOTTOM_SAFE = Platform.OS === 'android' ? 48 : 0;

function extractTags(rawContent: string): string[] {
  const plain = extractPlainTextFromContent(rawContent);
  const matches = plain.match(/#[a-zA-Z0-9_À-ÿ]+/g) || [];
  return Array.from(new Set(matches));
}

function extractLinks(rawContent: string): string[] {
  const plain = extractPlainTextFromContent(rawContent);
  const matches: string[] = [];
  const regex = /\[\[(.*?)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(plain)) !== null) {
    if (match[1].trim()) matches.push(match[1].trim());
  }
  return Array.from(new Set(matches));
}

function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${formatTime(timestamp)}`;
}

function normalizeTagsString(raw: string): string {
  const tokens = raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith('#') ? t : `#${t}`));
  return Array.from(new Set(tokens)).join(' ');
}

function getDescendantIds(allNodes: NexusNode[], rootId: string): string[] {
  const result: string[] = [];
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    result.push(current);
    for (const n of allNodes) {
      if (n.parentId === current) queue.push(n.id);
    }
  }
  return result;
}

function NexusAppContent() {
  const { user, signOut } = useAuth();
  const profileName =
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    (typeof user?.user_metadata?.name === 'string' && user.user_metadata.name) ||
    user?.email?.split('@')[0] ||
    'Usuário';
  const profileAvatar =
    (typeof user?.user_metadata?.avatar_url === 'string' && user.user_metadata.avatar_url) ||
    (typeof user?.user_metadata?.picture === 'string' && user.user_metadata.picture) ||
    '';
  const [nodes, setNodes] = useState<NexusNode[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [courseModules, setCourseModules] = useState<CourseModuleItem[]>([]);
  const [courseLessons, setCourseLessons] = useState<CourseLessonItem[]>([]);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [pageHistory, setPageHistory] = useState<string[]>([]);
  const [overlayScreen, setOverlayScreen] = useState<OverlayScreen>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [settingsDrawerVisible, setSettingsDrawerVisible] = useState(false);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [expandedSettingsCategory, setExpandedSettingsCategory] = useState('');

  const [editorPrefs, setEditorPrefs] = useState<EditorPrefs>(
    DEFAULT_EDITOR_PREFS
  );
  const [toolbarIds, setToolbarIds] = useState<ToolbarToolId[]>(
    DEFAULT_TOOLBAR_IDS
  );
  const [isZenMode, setIsZenMode] = useState(false);
  const [unifiedHtmlEditorVisible, setUnifiedHtmlEditorVisible] = useState(false);
  const [nativeEditorPrototypeVisible, setNativeEditorPrototypeVisible] = useState(false);

  const [customSources, setCustomSources] = useState<SearchSource[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearchItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<SavedSearchItem[]>([]);
  const [browserSession, setBrowserSession] = useState<BrowserSession | null>(
    null
  );

  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [apiKeyModalVisible, setApiKeyModalVisible] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [summaryModalVisible, setSummaryModalVisible] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryText, setSummaryText] = useState('');

  const [newTopicModalVisible, setNewTopicModalVisible] = useState(false);
  const [newTopicParentId, setNewTopicParentId] = useState<string | null>(null);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('blank');

  const [menuNodeId, setMenuNodeId] = useState<string | null>(null);
  const [moveNodeId, setMoveNodeId] = useState<string | null>(null);
  const [historyModalNodeId, setHistoryModalNodeId] = useState<string | null>(
    null
  );
  const [snapshots, setSnapshots] = useState<NodeSnapshot[]>([]);
  const [editorRefreshKey, setEditorRefreshKey] = useState(0);
  const [backupModalVisible, setBackupModalVisible] = useState(false);
  const [backupJsonInput, setBackupJsonInput] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [hasPendingNodeWrites, setHasPendingNodeWrites] = useState(false);
  const pendingNodeWritesRef = useRef(new Map<string, { title: string; content: string; updatedAt: number }>());
  const pendingNodeWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPendingNodeWrites = (updateUi = true) => {
    if (pendingNodeWriteTimerRef.current) {
      clearTimeout(pendingNodeWriteTimerRef.current);
      pendingNodeWriteTimerRef.current = null;
    }
    const pending = Array.from(pendingNodeWritesRef.current.entries());
    for (const [id, value] of pending) {
      try {
        updateNodeContent(id, value.title, value.content);
        pendingNodeWritesRef.current.delete(id);
      } catch (error) {
        console.warn('Não foi possível salvar a nota ' + id + ':', error);
      }
    }
    if (updateUi) setHasPendingNodeWrites(pendingNodeWritesRef.current.size > 0);
  };

  const theme = LIGHT_THEME;
  const isDarkMode = theme.isDark;

  const reloadCoursesState = () => {
    setCourses(getAllCourses());
    setCourseModules(getAllCourseModules());
    setCourseLessons(getAllCourseLessons());
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') flushPendingNodeWrites();
    });
    return () => {
      subscription.remove();
      if (pendingNodeWriteTimerRef.current) {
        clearTimeout(pendingNodeWriteTimerRef.current);
        pendingNodeWriteTimerRef.current = null;
      }
      flushPendingNodeWrites(false);
    };
  }, []);

  useEffect(() => {
    try {
      initDatabase();
      void createAutomaticNexusBackup().catch((error) => console.warn('Backup automático Nexus:', error));
      setNodes(getAllNodes());
      reloadCoursesState();

      const savedPrefs = getAppMeta('editor_prefs');
      if (savedPrefs) setEditorPrefs(JSON.parse(savedPrefs) as EditorPrefs);

      const savedToolbar = getAppMeta('toolbar_config');
      if (savedToolbar) {
        const parsedIds = JSON.parse(savedToolbar) as ToolbarToolId[];
        if (Array.isArray(parsedIds) && parsedIds.length > 0) {
          setToolbarIds(parsedIds);
        }
      }

      const rawSources = getAppMeta('custom_sources');
      if (rawSources) setCustomSources(JSON.parse(rawSources) as SearchSource[]);

      const rawSaved = getAppMeta('saved_searches');
      if (rawSaved) setSavedSearches(JSON.parse(rawSaved) as SavedSearchItem[]);

      const rawRecent = getAppMeta('recent_searches');
      if (rawRecent) setRecentSearches(JSON.parse(rawRecent) as SavedSearchItem[]);

      const savedKey = getAppMeta('gemini_api_key');
      if (savedKey) setGeminiApiKey(savedKey);
    } catch (error) {
      Alert.alert('Erro ao abrir banco', String(error));
    }
  }, []);

  const currentPageId =
    pageHistory.length > 0 ? pageHistory[pageHistory.length - 1] : null;

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === currentPageId) ?? null,
    [nodes, currentPageId]
  );

  const menuNode = useMemo(
    () => nodes.find((n) => n.id === menuNodeId) ?? null,
    [nodes, menuNodeId]
  );

  const moveNode = useMemo(
    () => nodes.find((n) => n.id === moveNodeId) ?? null,
    [nodes, moveNodeId]
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      flushPendingNodeWrites();
      if (browserSession) return false;
      if (summaryModalVisible) {
        setSummaryModalVisible(false);
        return true;
      }
      if (apiKeyModalVisible) {
        setApiKeyModalVisible(false);
        return true;
      }
      if (settingsDrawerVisible) {
        setSettingsDrawerVisible(false);
        return true;
      }
      if (drawerVisible) {
        setDrawerVisible(false);
        return true;
      }
      if (backupModalVisible) {
        setBackupModalVisible(false);
        return true;
      }
      if (historyModalNodeId) {
        setHistoryModalNodeId(null);
        return true;
      }
      if (moveNodeId) {
        setMoveNodeId(null);
        return true;
      }
      if (menuNodeId) {
        setMenuNodeId(null);
        return true;
      }
      if (newTopicModalVisible) {
        setNewTopicModalVisible(false);
        return true;
      }
      if (
        overlayScreen?.kind === 'courses' ||
        overlayScreen?.kind === 'productivity'
      ) {
        return false;
      }
      if (overlayScreen) {
        setOverlayScreen(null);
        return true;
      }
      if (isZenMode) {
        setIsZenMode(false);
        return true;
      }
      if (pageHistory.length > 0) {
        setPageHistory((prev) => prev.slice(0, -1));
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [
    browserSession,
    summaryModalVisible,
    apiKeyModalVisible,
    drawerVisible,
    settingsDrawerVisible,
    overlayScreen,
    backupModalVisible,
    historyModalNodeId,
    moveNodeId,
    menuNodeId,
    newTopicModalVisible,
    isZenMode,
    pageHistory,
    activeTab,
  ]);

  const handleDrawerNavigate = (dest: DrawerDestination) => {
    flushPendingNodeWrites();
    setPageHistory([]);
    if (dest.kind === 'home') {
      setOverlayScreen(null);
      setActiveTab('home');
    } else if (dest.kind === 'spaces') {
      setOverlayScreen(null);
      setActiveTab('spaces');
    } else if (dest.kind === 'courses') {
      setOverlayScreen({ kind: 'courses', courseId: dest.courseId ?? null });
    } else if (dest.kind === 'productivity') {
      setOverlayScreen({ kind: 'productivity' });
    } else if (dest.kind === 'privacy') {
      setOverlayScreen({ kind: 'privacy' });
    } else if (dest.kind === 'memento') {
      setOverlayScreen({ kind: 'memento' });
    } else if (dest.kind === 'info') {
      setOverlayScreen({ kind: 'info', tab: dest.tab });
    } else if (dest.kind === 'routine') {
      setOverlayScreen({ kind: 'routine' });
    } else if (dest.kind === 'bookmarks') {
      setOverlayScreen({ kind: 'bookmarks' });
    } else if (dest.kind === 'tracker') {
      setOverlayScreen({ kind: 'tracker', tab: dest.tab });
    } else if (dest.kind === 'office') {
      setOverlayScreen({ kind: 'office', tool: dest.tool });
    }
  };

  const handleGenerateDailySummary = async () => {
    setSummaryModalVisible(true);
    setSummaryLoading(true);

    const d = new Date();
    const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const timelineRaw = getAppMeta('routine_timeline');
    const timeline = timelineRaw
      ? (JSON.parse(timelineRaw) as { time: string; title: string }[])
      : [];

    const monthRaw = getAppMeta('routine_month_events');
    const monthEvents = monthRaw
      ? (JSON.parse(monthRaw) as { dateIso: string; title: string }[]).filter(
          (e) => e.dateIso === todayIso
        )
      : [];

    const dailyRaw = getAppMeta('routine_daily_tasks');
    const dailyPending = dailyRaw
      ? (JSON.parse(dailyRaw) as { title: string; done: boolean }[]).filter(
          (t) => !t.done
        )
      : [];

    const habitsRaw = getAppMeta('prod_habits');
    const habits = habitsRaw
      ? (JSON.parse(habitsRaw) as { title: string; streak: number; lastCheckedDate: string }[])
      : [];

    const offlineBrief = [
      `📅 ${d.toLocaleDateString('pt-BR')} — Seu Resumo do Dia`,
      '',
      `🕒 Linha do Tempo (${timeline.length}): ${
        timeline.length > 0
          ? timeline.map((t) => `${t.time} ${t.title}`).join(' • ')
          : 'Nenhum horário marcado.'
      }`,
      `📌 Agenda de Hoje (${monthEvents.length}): ${
        monthEvents.length > 0
          ? monthEvents.map((e) => e.title).join(', ')
          : 'Livre.'
      }`,
      `☑️ Tarefas Diárias Pendentes (${dailyPending.length}): ${
        dailyPending.length > 0
          ? dailyPending.map((t) => t.title).join(', ')
          : 'Tudo em dia!'
      }`,
      `🔥 Hábitos (${habits.length}): ${
        habits.length > 0
          ? habits
              .map(
                (h) =>
                  `${h.title} (${h.lastCheckedDate === todayIso ? '✓ feito' : 'pendente'}, ${h.streak}d)`
              )
              .join(' • ')
          : 'Nenhum cadastrado.'
      }`,
      `🧠 Segundo Cérebro: ${nodes.length} notas • 🎓 ${courses.length} cursos (${courseLessons.filter((l) => l.isCompleted).length}/${courseLessons.length} aulas concluídas).`,
    ].join('\n');

    if (!geminiApiKey.trim()) {
      setSummaryText(
        `${offlineBrief}\n\n💡 Dica: Adicione uma Chave API do Gemini no botão 🔑 para gerar análises inteligentes personalizadas com IA!`
      );
      setSummaryLoading(false);
      return;
    }

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Você é o assistente pessoal do app Nexus. Com base nestes dados reais de hoje, crie um resumo motivador, direto e prático em português com 3 prioridades sugeridas:\n\n${offlineBrief}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const aiReply = json.candidates?.[0]?.content?.parts?.[0]?.text;
      setSummaryText(aiReply || offlineBrief);
    } catch {
      setSummaryText(offlineBrief);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handlePrefsChange = (nextPrefs: EditorPrefs) => {
    setEditorPrefs(nextPrefs);
    setAppMeta('editor_prefs', JSON.stringify(nextPrefs));
  };

  const handleToolbarChange = (nextIds: ToolbarToolId[]) => {
    setToolbarIds(nextIds);
    setAppMeta('toolbar_config', JSON.stringify(nextIds));
  };

  const handleAddCustomSource = (src: SearchSource) => {
    const next = [...customSources, src];
    setCustomSources(next);
    setAppMeta('custom_sources', JSON.stringify(next));
  };

  const handleDeleteCustomSource = (id: string) => {
    const next = customSources.filter((s) => s.id !== id);
    setCustomSources(next);
    setAppMeta('custom_sources', JSON.stringify(next));
  };

  const handleSaveSearch = (item: SavedSearchItem) => {
    const next = [
      item,
      ...savedSearches.filter(
        (s) => !(s.url === item.url && s.query === item.query)
      ),
    ];
    setSavedSearches(next);
    setAppMeta('saved_searches', JSON.stringify(next));
  };

  const handleDeleteSavedSearch = (id: string) => {
    const next = savedSearches.filter((s) => s.id !== id);
    setSavedSearches(next);
    setAppMeta('saved_searches', JSON.stringify(next));
  };

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    setAppMeta('recent_searches', '[]');
  };

  const handleOpenWebUrl = (
    url: string,
    title: string,
    source: SearchSource,
    query: string
  ) => {
    if (query.trim()) {
      const rec: SavedSearchItem = {
        id: `rec-${Date.now()}`,
        query: query.trim(),
        sourceId: source.id,
        sourceName: source.name,
        sourceIcon: source.icon,
        url,
        createdAt: Date.now(),
      };
      const nextRecent = [
        rec,
        ...recentSearches.filter(
          (r) =>
            !(
              r.query.toLowerCase() === rec.query.toLowerCase() &&
              r.sourceId === rec.sourceId
            )
        ),
      ].slice(0, 10);
      setRecentSearches(nextRecent);
      setAppMeta('recent_searches', JSON.stringify(nextRecent));
    }

    setBrowserSession({
      url,
      title,
      sourceId: source.id,
      sourceName: source.name,
      sourceIcon: source.icon,
      query,
    });
  };

  const handleSaveLinkToSpace = (params: {
    title: string;
    url: string;
    targetNodeId: string | null;
    mode: 'new_page' | 'append_block';
    tagsText: string;
  }) => {
    flushPendingNodeWrites();
    const cleanTags = normalizeTagsString(params.tagsText);
    const linkBlock = createBlock('bookmark', params.title, { url: params.url });
    const blocksToAdd = cleanTags
      ? [linkBlock, createBlock('paragraph', cleanTags)]
      : [linkBlock];

    if (params.mode === 'append_block' && params.targetNodeId) {
      const target = nodes.find((n) => n.id === params.targetNodeId);
      if (target) {
        const existingBlocks = parseContentToBlocks(target.content);
        const merged = [...existingBlocks, ...blocksToAdd];
        const serialized = serializeBlocks(merged);
        const updatedAt = updateNodeContent(target.id, target.title, serialized);
        setNodes((prev) =>
          prev.map((n) =>
            n.id === target.id
              ? { ...n, content: serialized, updatedAt }
              : n
          )
        );
        setEditorRefreshKey((k) => k + 1);
        return;
      }
    }

    const created = insertNode({
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      parentId: params.targetNodeId,
      title: params.title,
      content: serializeBlocks(blocksToAdd),
      isExpanded: true,
      isFavorite: false,
    });

    if (params.targetNodeId) setNodeExpanded(params.targetNodeId, true);

    setNodes((prev) =>
      prev
        .map((n) =>
          n.id === params.targetNodeId ? { ...n, isExpanded: true } : n
        )
        .concat(created)
    );
  };

  const handleExportProductivityToSpaces = (
    title: string,
    serializedContent: string
  ) => {
    const created = insertNode({
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      parentId: null,
      title,
      content: serializedContent,
      isExpanded: true,
      isFavorite: false,
    });
    setNodes((prev) => [...prev, created]);
    Alert.alert(
      'Salvo nos Espaços!',
      `"${title}" foi adicionado às suas notas do Nexus.`
    );
  };

  const handleCreateCourse = (title: string) => {
    const created = insertCourse(title);
    setCourses((prev) => [...prev, created]);
  };

  const handleRenameCourse = (id: string, title: string) => {
    renameCourse(id, title);
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  };

  const handleSwapCourseOrder = (
    idA: string,
    orderA: number,
    idB: string,
    orderB: number
  ) => {
    swapCourseOrder(idA, orderA, idB, orderB);
    setCourses((prev) =>
      prev
        .map((c) => {
          if (c.id === idA) return { ...c, sortOrder: orderB };
          if (c.id === idB) return { ...c, sortOrder: orderA };
          return c;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  };

  const handleDeleteCourse = (id: string) => {
    deleteCourseCascade(id);
    reloadCoursesState();
  };

  const handleCreateModule = (courseId: string, title: string) => {
    const created = insertCourseModule(courseId, title);
    setCourseModules((prev) => [...prev, created]);
  };

  const handleRenameModule = (id: string, title: string) => {
    renameCourseModule(id, title);
    setCourseModules((prev) =>
      prev.map((m) => (m.id === id ? { ...m, title } : m))
    );
  };

  const handleSwapModuleOrder = (
    idA: string,
    orderA: number,
    idB: string,
    orderB: number
  ) => {
    swapCourseModuleOrder(idA, orderA, idB, orderB);
    setCourseModules((prev) =>
      prev
        .map((m) => {
          if (m.id === idA) return { ...m, sortOrder: orderB };
          if (m.id === idB) return { ...m, sortOrder: orderA };
          return m;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  };

  const handleDeleteModule = (id: string) => {
    deleteCourseModuleCascade(id);
    reloadCoursesState();
  };

  const handleCreateLesson = (params: {
    moduleId: string;
    courseId: string;
    title: string;
    sourceType: LessonSourceType;
    mediaUri: string;
  }) => {
    const created = insertCourseLesson(params);
    setCourseLessons((prev) => [...prev, created]);
  };

  const handleUpdateLesson = (
    id: string,
    patch: Partial<
      Pick<
        CourseLessonItem,
        | 'title'
        | 'sourceType'
        | 'mediaUri'
        | 'isCompleted'
        | 'notes'
        | 'questions'
        | 'links'
      >
    >
  ) => {
    updateCourseLesson(id, patch);
    setCourseLessons((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
    );
  };

  const handleSwapLessonOrder = (
    idA: string,
    orderA: number,
    idB: string,
    orderB: number
  ) => {
    swapCourseLessonOrder(idA, orderA, idB, orderB);
    setCourseLessons((prev) =>
      prev
        .map((l) => {
          if (l.id === idA) return { ...l, sortOrder: orderB };
          if (l.id === idB) return { ...l, sortOrder: orderA };
          return l;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  };

  const handleDeleteLesson = (id: string) => {
    deleteCourseLesson(id);
    setCourseLessons((prev) => prev.filter((l) => l.id !== id));
  };

  const handleExportLessonNotesToNexus = (lesson: CourseLessonItem) => {
    const blocks = [createBlock('h2', `Resumo: ${lesson.title}`)];
    if (
      lesson.mediaUri &&
      (lesson.sourceType === 'youtube' || lesson.sourceType === 'site')
    ) {
      blocks.push(
        createBlock('bookmark', lesson.title, { url: lesson.mediaUri })
      );
    }
    if (lesson.notes.trim()) {
      blocks.push(createBlock('paragraph', lesson.notes.trim()));
    }
    if (lesson.questions.length > 0) {
      blocks.push(createBlock('h3', 'Perguntas e Dúvidas'));
      for (const q of lesson.questions) {
        blocks.push(
          createBlock(
            'callout',
            `${q.question}${q.answer ? `\nResposta: ${q.answer}` : ''}`,
            { calloutVariant: 'question' }
          )
        );
      }
    }
    blocks.push(createBlock('paragraph', '#cursos #estudos'));

    const parent =
      nodes.find((n) => n.title.toLowerCase() === 'estudos') ?? null;

    const created = insertNode({
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      parentId: parent ? parent.id : null,
      title: `Aula: ${lesson.title}`,
      content: serializeBlocks(blocks),
      isExpanded: true,
      isFavorite: false,
    });

    if (parent) setNodeExpanded(parent.id, true);
    setNodes((prev) =>
      prev
        .map((n) => (n.id === parent?.id ? { ...n, isExpanded: true } : n))
        .concat(created)
    );
    Alert.alert(
      'Enviado para Espaços!',
      `A nota "Aula: ${lesson.title}" foi salva no seu Segundo Cérebro.`
    );
  };

  const openPage = (id: string) => {
    flushPendingNodeWrites();
    setOverlayScreen(null);
    setPageHistory((prev) => {
      if (prev[prev.length - 1] === id) return prev;
      return [...prev, id];
    });
  };

  const goBackPage = () => {
    flushPendingNodeWrites();
    setIsZenMode(false);
    setPageHistory((prev) => prev.slice(0, -1));
  };

  const goHome = () => {
    flushPendingNodeWrites();
    setIsZenMode(false);
    setPageHistory([]);
  };

  const toggleExpand = (id: string) => {
    const target = nodes.find((n) => n.id === id);
    if (!target) return;
    const nextExpanded = !target.isExpanded;
    setNodeExpanded(id, nextExpanded);
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isExpanded: nextExpanded } : n))
    );
  };

  const anyExpanded = useMemo(() => nodes.some((n) => n.isExpanded), [nodes]);

  const toggleExpandAll = () => {
    const nextState = !anyExpanded;
    setAllNodesExpanded(nextState);
    setNodes((prev) => prev.map((n) => ({ ...n, isExpanded: nextState })));
  };

  const openCreateModal = (parentId: string | null) => {
    setNewTopicParentId(parentId);
    setNewTopicTitle('');
    setSelectedTemplateId('blank');
    setNewTopicModalVisible(true);
  };

  const createTopic = () => {
    const trimmed = newTopicTitle.trim();
    if (!trimmed) return;

    const created = insertNode({
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      parentId: newTopicParentId,
      title: trimmed,
      content: buildTemplateContent(selectedTemplateId),
      isExpanded: true,
      isFavorite: false,
    });

    if (newTopicParentId) setNodeExpanded(newTopicParentId, true);

    setNodes((prev) =>
      prev
        .map((n) =>
          n.id === newTopicParentId ? { ...n, isExpanded: true } : n
        )
        .concat(created)
    );
    setNewTopicModalVisible(false);
    setNewTopicTitle('');
  };

  const handleEditPage = (id: string, title: string, content: string) => {
    const updatedAt = Date.now();
    pendingNodeWritesRef.current.set(id, { title, content, updatedAt });
    setHasPendingNodeWrites(true);
    if (pendingNodeWriteTimerRef.current) clearTimeout(pendingNodeWriteTimerRef.current);
    pendingNodeWriteTimerRef.current = setTimeout(flushPendingNodeWrites, 450);
    setNodes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, title, content, updatedAt } : n
      )
    );
  };

  const handleToggleGlobalTask = (nodeId: string, blockId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const blocks = parseContentToBlocks(target.content).map((b) =>
      b.id === blockId ? { ...b, checked: !b.checked } : b
    );
    handleEditPage(target.id, target.title, serializeBlocks(blocks));
  };

  const toggleFavorite = (id: string) => {
    const target = nodes.find((n) => n.id === id);
    if (!target) return;
    const nextFav = !target.isFavorite;
    setNodeFavorite(id, nextFav);
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isFavorite: nextFav } : n))
    );
  };

  const moveSibling = (id: string, direction: 'up' | 'down') => {
    const current = nodes.find((n) => n.id === id);
    if (!current) return;

    const siblings = nodes
      .filter((n) => n.parentId === current.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const idx = siblings.findIndex((s) => s.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const other = siblings[swapIdx];
    const orderA = current.sortOrder === other.sortOrder ? idx : current.sortOrder;
    const orderB = current.sortOrder === other.sortOrder ? swapIdx : other.sortOrder;

    swapSiblingOrder(current.id, orderA, other.id, orderB);
    setNodes((prev) =>
      prev
        .map((n) => {
          if (n.id === current.id) return { ...n, sortOrder: orderB };
          if (n.id === other.id) return { ...n, sortOrder: orderA };
          return n;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  };

  const confirmDeleteNode = (node: NexusNode) => {
    const idsToDelete = getDescendantIds(nodes, node.id);
    const subCount = idsToDelete.length - 1;
    const msg =
      subCount > 0
        ? `Tem certeza que deseja excluir "${node.title}" e seus ${subCount} subtópico(s)?`
        : `Tem certeza que deseja excluir "${node.title}"?`;

    Alert.alert('Excluir tópico', msg, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          flushPendingNodeWrites();
          deleteNodesByIds(idsToDelete);
          setNodes((prev) => prev.filter((n) => !idsToDelete.includes(n.id)));
          setPageHistory((prev) =>
            prev.filter((pid) => !idsToDelete.includes(pid))
          );
          setMenuNodeId(null);
        },
      },
    ]);
  };

  const handleMoveToParent = (targetParentId: string | null) => {
    if (!moveNode) return;
    const newOrder = updateNodeParent(moveNode.id, targetParentId);
    if (targetParentId) setNodeExpanded(targetParentId, true);
    setNodes((prev) =>
      prev
        .map((n) => {
          if (n.id === moveNode.id) {
            return { ...n, parentId: targetParentId, sortOrder: newOrder };
          }
          if (n.id === targetParentId) return { ...n, isExpanded: true };
          return n;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
    setMoveNodeId(null);
  };

  const openLinkedNoteByTitle = (title: string) => {
    const found = nodes.find(
      (n) => n.title.toLowerCase() === title.toLowerCase()
    );
    if (found) {
      openPage(found.id);
    } else {
      const created = insertNode({
        id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        parentId: null,
        title,
        content: 'Página criada automaticamente a partir de um link.\n#nova',
        isExpanded: false,
        isFavorite: false,
      });
      setNodes((prev) => [...prev, created]);
      openPage(created.id);
    }
  };

  const getBreadcrumbs = (node: NexusNode): NexusNode[] => {
    const trail: NexusNode[] = [];
    let current: NexusNode | undefined = node;
    const visited = new Set<string>();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      trail.unshift(current);
      current = nodes.find((n) => n.id === current?.parentId);
    }
    return trail;
  };

  const getBacklinks = (targetTitle: string, currentId: string): NexusNode[] => {
    const lowerTarget = targetTitle.trim().toLowerCase();
    if (!lowerTarget) return [];
    return nodes.filter((n) => {
      if (n.id === currentId) return false;
      const links = extractLinks(n.content).map((l) => l.toLowerCase());
      return links.includes(lowerTarget);
    });
  };

  const renderTree = (parentId: string | null = null, depth = 0): React.ReactNode => {
    const children = nodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return children.map((node) => {
      const hasChildren = nodes.some((n) => n.parentId === node.id);
      const tags = extractTags(node.content);

      return (
        <View key={node.id}>
          <View
            style={[
              styles.treeRow,
              { paddingLeft: 10 + depth * 18, borderBottomColor: theme.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => toggleExpand(node.id)}
              style={styles.expandBtn}
            >
              <Text style={[styles.expandIcon, { color: theme.textDim }]}>
                {hasChildren ? (node.isExpanded ? '▾' : '▸') : '•'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.treeTitleArea}
              onPress={() => openPage(node.id)}
            >
              <Text style={[styles.treeTitle, { color: theme.text }]} numberOfLines={1}>
                {node.isFavorite ? '★ ' : ''}
                {node.title}
              </Text>
              {tags.length > 0 && (
                <Text style={styles.treeTagsPreview} numberOfLines={1}>
                  {tags.slice(0, 3).join(' ')}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => openCreateModal(node.id)}
              style={[styles.iconActionBtn, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={[styles.iconActionText, { color: theme.textMuted }]}>
                +
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMenuNodeId(node.id)}
              style={[styles.iconActionBtn, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={[styles.iconActionText, { color: theme.textMuted }]}>
                ⋯
              </Text>
            </TouchableOpacity>
          </View>
          {node.isExpanded && hasChildren && renderTree(node.id, depth + 1)}
        </View>
      );
    });
  };

  const favoriteNodes = useMemo(() => nodes.filter((n) => n.isFavorite), [nodes]);
  const availableNoteTitles = useMemo(() => nodes.map((n) => n.title), [nodes]);
  const invalidMoveTargets = useMemo(() => {
    if (!moveNode) return new Set<string>();
    return new Set(getDescendantIds(nodes, moveNode.id));
  }, [nodes, moveNode]);

  function renderModals() {
    return (
      <>
        <Modal
          visible={apiKeyModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setApiKeyModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                🔑 Chave API do Gemini
              </Text>
              <Text style={{ color: theme.textDim, fontSize: 12, marginBottom: 10 }}>
                Opcional: cole sua chave gratuita do Google AI Studio para o "Resumo do Dia", "Memento IA" e "Programação Vibe".
              </Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
                value={apiKeyDraft}
                onChangeText={setApiKeyDraft}
                placeholder="AIza..."
                placeholderTextColor={theme.textDim}
                autoCapitalize="none"
              />
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setApiKeyModalVisible(false)} style={styles.modalCancel}>
                  <Text style={{ color: theme.textDim }}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    const clean = apiKeyDraft.trim();
                    setGeminiApiKey(clean);
                    setAppMeta('gemini_api_key', clean);
                    setApiKeyModalVisible(false);
                    Alert.alert(clean ? 'Chave salva!' : 'Chave removida');
                  }}
                  style={[styles.modalConfirm, { backgroundColor: theme.accent }]}
                >
                  <Text style={styles.modalConfirmText}>Salvar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal
          visible={summaryModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSummaryModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '80%', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                ✦ Resumo do Dia
              </Text>
              {summaryLoading ? (
                <ActivityIndicator size="large" color={theme.accent} style={{ marginVertical: 24 }} />
              ) : (
                <ScrollView>
                  <Text style={{ color: theme.textMuted, fontSize: 14, lineHeight: 22 }}>
                    {summaryText}
                  </Text>
                </ScrollView>
              )}
              <TouchableOpacity onPress={() => setSummaryModalVisible(false)} style={styles.menuCloseBtn}>
                <Text style={{ color: theme.accent, fontWeight: '700' }}>Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={newTopicModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setNewTopicModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {newTopicParentId ? 'Novo Subtópico' : 'Novo Espaço'}
              </Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
                value={newTopicTitle}
                onChangeText={setNewTopicTitle}
                placeholder="Digite o nome..."
                placeholderTextColor={theme.textDim}
                autoFocus
              />
              <Text style={[styles.templateHeading, { color: theme.textDim }]}>
                ESCOLHER MODELO:
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>
                {PAGE_TEMPLATES.map((tpl) => {
                  const active = selectedTemplateId === tpl.id;
                  return (
                    <TouchableOpacity
                      key={tpl.id}
                      style={[
                        styles.templateChip,
                        {
                          backgroundColor: active ? theme.accent : theme.surfaceAlt,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                      onPress={() => setSelectedTemplateId(tpl.id)}
                    >
                      <Text style={{ color: active ? '#FFF' : theme.textMuted, fontSize: 12, fontWeight: '600' }}>
                        {tpl.icon} {tpl.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setNewTopicModalVisible(false)} style={styles.modalCancel}>
                  <Text style={{ color: theme.textDim, fontWeight: '600' }}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={createTopic} style={[styles.modalConfirm, { backgroundColor: theme.accent }]}>
                  <Text style={styles.modalConfirmText}>Criar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal
          visible={!!menuNode}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuNodeId(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '86%', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]} numberOfLines={1}>
                {menuNode?.title}
              </Text>
              <ScrollView>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const id = menuNode.id;
                    setMenuNodeId(null);
                    openPage(id);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>📄 Abrir como página</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const id = menuNode.id;
                    setMenuNodeId(null);
                    openCreateModal(id);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>➕ Criar subtópico dentro</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    toggleFavorite(menuNode.id);
                    setMenuNodeId(null);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>
                    {menuNode?.isFavorite ? '☆ Remover dos favoritos' : '★ Adicionar aos favoritos'}
                  </Text>
                </TouchableOpacity>
                <View style={styles.menuRowSplit}>
                  <TouchableOpacity
                    style={[styles.menuHalfBtn, { backgroundColor: theme.surfaceAlt }]}
                    onPress={() => { if (menuNode) moveSibling(menuNode.id, 'up'); }}
                  >
                    <Text style={[styles.menuItemText, { color: theme.text }]}>↑ Subir</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.menuHalfBtn, { backgroundColor: theme.surfaceAlt }]}
                    onPress={() => { if (menuNode) moveSibling(menuNode.id, 'down'); }}
                  >
                    <Text style={[styles.menuItemText, { color: theme.text }]}>↓ Descer</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const id = menuNode.id;
                    setMenuNodeId(null);
                    setMoveNodeId(id);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>📁 Mover para outro local</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    flushPendingNodeWrites();
                    saveNodeSnapshot(menuNode.id, menuNode.title, menuNode.content);
                    setMenuNodeId(null);
                    Alert.alert('Versão salva!', 'Ponto de restauração salvo no histórico.');
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>💾 Salvar versão (Snapshot)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const id = menuNode.id;
                    setMenuNodeId(null);
                    setSnapshots(getNodeSnapshots(id));
                    setHistoryModalNodeId(id);
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>🕒 Histórico de versões</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const target = menuNode;
                    setMenuNodeId(null);
                    exportNoteToPdf(target.title, target.content).catch((e) =>
                      Alert.alert('Erro PDF', String(e))
                    );
                  }}
                >
                  <Text style={[styles.menuItemText, { color: '#F43F5E' }]}>📕 Exportar PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const target = menuNode;
                    setMenuNodeId(null);
                    printNote(target.title, target.content).catch((e) =>
                      Alert.alert('Erro', String(e))
                    );
                  }}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>🖨 Imprimir página</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => {
                    if (!menuNode) return;
                    const target = menuNode;
                    setMenuNodeId(null);
                    Share.share({
                      title: `${target.title}.md`,
                      message: blocksToMarkdown(target.title, target.content),
                    });
                  }}
                >
                  <Text style={[styles.menuItemText, { color: '#38BDF8' }]}>📤 Exportar como Markdown</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, styles.menuDanger]}
                  onPress={() => { if (menuNode) confirmDeleteNode(menuNode); }}
                >
                  <Text style={styles.menuDangerText}>🗑 Excluir tópico</Text>
                </TouchableOpacity>
              </ScrollView>
              <TouchableOpacity style={styles.menuCloseBtn} onPress={() => setMenuNodeId(null)}>
                <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={!!moveNode}
          transparent
          animationType="fade"
          onRequestClose={() => setMoveNodeId(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '75%', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Mover "{moveNode?.title}" para:
              </Text>
              <ScrollView>
                <TouchableOpacity
                  style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                  onPress={() => handleMoveToParent(null)}
                >
                  <Text style={[styles.menuItemText, { color: theme.text }]}>🏠 Início (Raiz)</Text>
                </TouchableOpacity>
                {nodes
                  .filter((candidate) => !invalidMoveTargets.has(candidate.id))
                  .map((candidate) => (
                    <TouchableOpacity
                      key={candidate.id}
                      style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                      onPress={() => handleMoveToParent(candidate.id)}
                    >
                      <Text style={[styles.menuItemText, { color: theme.text }]} numberOfLines={1}>
                        📂 {candidate.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </ScrollView>
              <TouchableOpacity style={styles.menuCloseBtn} onPress={() => setMoveNodeId(null)}>
                <Text style={{ color: theme.textDim, fontWeight: '600' }}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={!!historyModalNodeId}
          transparent
          animationType="fade"
          onRequestClose={() => setHistoryModalNodeId(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '75%', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>🕒 Histórico de Versões</Text>
              {snapshots.length === 0 ? (
                <Text style={{ color: theme.textDim, fontSize: 13 }}>
                  Nenhuma versão salva ainda.
                </Text>
              ) : (
                <ScrollView>
                  {snapshots.map((snap) => (
                    <TouchableOpacity
                      key={snap.id}
                      style={[styles.menuItem, { backgroundColor: theme.surfaceAlt }]}
                      onPress={() => {
                        handleEditPage(snap.nodeId, snap.title, snap.content);
                        setEditorRefreshKey((k) => k + 1);
                        setHistoryModalNodeId(null);
                      }}
                    >
                      <Text style={[styles.menuItemText, { color: theme.text }]}>
                        ↺ {formatDateTime(snap.createdAt)}
                      </Text>
                      <Text style={{ color: theme.textDim, fontSize: 12, marginTop: 3 }} numberOfLines={1}>
                        {snap.title} — {extractPlainTextFromContent(snap.content)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
              <TouchableOpacity style={styles.menuCloseBtn} onPress={() => setHistoryModalNodeId(null)}>
                <Text style={{ color: theme.textDim, fontWeight: '600' }}>Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={backupModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setBackupModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalBox, { maxHeight: '82%', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>💾 Backup Completo</Text>
              <Text style={{ color: theme.textDim, fontSize: 12, marginBottom: 10 }}>
                Backup completo criptografado com senha: inclui dados SQLite, configurações, credenciais da mídia e arquivos persistentes do aplicativo. A senha não é armazenada pelo Nexus.
              </Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
                value={backupPassword}
                onChangeText={setBackupPassword}
                placeholder="Senha do backup (mínimo 8 caracteres)"
                placeholderTextColor={theme.textDim}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.backupExportBtn}
                onPress={async () => {
                  try {
                    flushPendingNodeWrites();
                    const uri = await createNexusBackup(backupPassword);
                    await shareNexusBackup(uri);
                  } catch (error) {
                    Alert.alert('Erro no backup', String(error));
                  }
                }}
              >
                <Text style={styles.backupExportText}>📤 Criar e compartilhar backup completo</Text>
              </TouchableOpacity>
              <Text style={[styles.templateHeading, { color: theme.textDim }]}>
                RESTAURAR BACKUP:
              </Text>
              <TouchableOpacity
                style={styles.backupExportBtn}
                onPress={async () => {
                  try {
                    const result = await DocumentPicker.getDocumentAsync({
                      type: ['application/octet-stream', '*/*'],
                      copyToCacheDirectory: true,
                      multiple: false,
                    });
                    if (result.canceled || !result.assets?.length) return;
                    const selected = result.assets[0];
                    if (!selected.name.toLowerCase().endsWith('.nxb')) {
                      throw new Error('Selecione um arquivo de backup criptografado do Nexus (.nxb). Para backups JSON antigos, use a opção de compatibilidade abaixo.');
                    }
                    if (backupPassword.trim().length < 8) {
                      throw new Error('Informe a senha usada para criar este backup.');
                    }
                    Alert.alert(
                      'Restaurar backup completo?',
                      'A restauração substituirá os dados atuais do Nexus pelos dados do arquivo. Recomendamos manter uma cópia atual antes de continuar.',
                      [
                        { text: 'Cancelar', style: 'cancel' },
                        {
                          text: 'Restaurar',
                          onPress: async () => {
                            try {
                              flushPendingNodeWrites();
                              const count = await restoreNexusBackup(selected.uri, backupPassword);
                              setNodes(getAllNodes());
                              reloadCoursesState();
                              setEditorRefreshKey((key) => key + 1);
                              setBackupModalVisible(false);
                              setBackupPassword('');
                              Alert.alert('Backup restaurado', count + ' nota(s) recuperada(s).');
                            } catch (error) {
                              Alert.alert('Erro ao restaurar', String(error));
                            }
                          },
                        },
                      ]
                    );
                  } catch (error) {
                    Alert.alert('Não foi possível abrir o backup', String(error));
                  }
                }}
              >
                <Text style={styles.backupExportText}>📂 Selecionar backup no gerenciador de arquivos</Text>
              </TouchableOpacity>
              <Text style={{ color: theme.textDim, fontSize: 11, marginTop: 8, marginBottom: 8 }}>
                Selecione o arquivo .nxb criado pelo Nexus e informe a mesma senha usada na exportação.
              </Text>
              <Text style={[styles.templateHeading, { color: theme.textDim }]}>
                COMPATIBILIDADE COM BACKUPS ANTIGOS (JSON, SOMENTE NOTAS E CURSOS):
              </Text>
              <TextInput
                style={[styles.backupInput, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
                value={backupJsonInput}
                onChangeText={setBackupJsonInput}
                multiline
                placeholder="Cole aqui o JSON exportado..."
                placeholderTextColor={theme.textDim}
              />
              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setBackupModalVisible(false)} style={styles.modalCancel}>
                  <Text style={{ color: theme.textDim }}>Fechar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    try {
                      flushPendingNodeWrites();
                      const c = importBackupJson(backupJsonInput.trim());
                      setNodes(getAllNodes());
                      reloadCoursesState();
                      setEditorRefreshKey((key) => key + 1);
                      setBackupJsonInput('');
                      setBackupModalVisible(false);
                      Alert.alert('Restaurado!', `${c} nota(s) importada(s).`);
                    } catch (e) {
                      Alert.alert('Erro', String(e));
                    }
                  }}
                  style={[styles.modalConfirm, { backgroundColor: theme.accent }]}
                >
                  <Text style={styles.modalConfirmText}>Restaurar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingBottom: ANDROID_BOTTOM_SAFE,
      }}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {overlayScreen?.kind === 'privacy' ? (
        <PrivacyHubView theme={theme} onBackHome={() => { setOverlayScreen(null); setActiveTab('home'); }} onOpenDrawer={() => setDrawerVisible(true)} />
      ) : overlayScreen?.kind === 'office' ? (
        <OfficeView
          theme={theme}
          initialTool={overlayScreen.tool}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onOpenDrawer={() => setDrawerVisible(true)}
        />
      ) : overlayScreen?.kind === 'media' ? (
        <NexusMediaView
          theme={theme}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
        />
      ) : overlayScreen?.kind === 'info' ? (
        <InfoHubView
          initialTab={overlayScreen.tab}
          theme={theme}
          onOpenDrawer={() => setDrawerVisible(true)}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onOpenInBrowser={(url, title) =>
            setBrowserSession({
              url,
              title,
              sourceId: 'info',
              sourceName: title,
              sourceIcon: '🌐',
              query: title,
            })
          }
        />
      ) : overlayScreen?.kind === 'routine' ? (
        <RoutineView
          theme={theme}
          onOpenDrawer={() => setDrawerVisible(true)}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
        />
      ) : overlayScreen?.kind === 'memento' ? (
        <MementoDbView
          theme={theme}
          geminiApiKey={geminiApiKey}
          onOpenDrawer={() => setDrawerVisible(true)}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onExportToSpaces={handleExportProductivityToSpaces}
        />
      ) : overlayScreen?.kind === 'bookmarks' ? (
        <BookmarksView
          theme={theme}
          onOpenDrawer={() => setDrawerVisible(true)}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onOpenInBrowser={(url, title) =>
            setBrowserSession({
              url,
              title,
              sourceId: 'bookmarks',
              sourceName: title,
              sourceIcon: '🔖',
              query: title,
            })
          }
        />
      ) : overlayScreen?.kind === 'tracker' ? (
        <MediaTrackerView
          initialTab={overlayScreen.tab}
          theme={theme}
          onOpenDrawer={() => setDrawerVisible(true)}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
        />
      ) : overlayScreen?.kind === 'productivity' ? (
        <ProductivityHubView
          nodes={nodes}
          geminiApiKey={geminiApiKey}
          courses={courses}
          lessons={courseLessons}
          theme={theme}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onOpenDrawer={() => setDrawerVisible(true)}
          onGoToTasks={() => {
            setOverlayScreen(null);
            setActiveTab('tasks');
          }}
          onGoToSpaces={() => {
            setOverlayScreen(null);
            setActiveTab('spaces');
          }}
          onGoToOffice={() => setOverlayScreen({ kind: 'office' })}
          onGoToMemento={() => setOverlayScreen({ kind: 'memento' })}
          onOpenInBrowser={(url, title) =>
            setBrowserSession({
              url,
              title,
              sourceId: 'milanote',
              sourceName: title,
              sourceIcon: '🎨',
              query: title,
            })
          }
          onExportToSpaces={handleExportProductivityToSpaces}
        />
      ) : overlayScreen?.kind === 'courses' ? (
        <CoursesView
          courses={courses}
          modules={courseModules}
          lessons={courseLessons}
          initialCourseId={overlayScreen.courseId ?? null}
          theme={theme}
          onBackHome={() => {
            setOverlayScreen(null);
            setActiveTab('home');
          }}
          onOpenDrawer={() => setDrawerVisible(true)}
          onCreateCourse={handleCreateCourse}
          onRenameCourse={handleRenameCourse}
          onSwapCourseOrder={handleSwapCourseOrder}
          onDeleteCourse={handleDeleteCourse}
          onCreateModule={handleCreateModule}
          onRenameModule={handleRenameModule}
          onSwapModuleOrder={handleSwapModuleOrder}
          onDeleteModule={handleDeleteModule}
          onCreateLesson={handleCreateLesson}
          onUpdateLesson={handleUpdateLesson}
          onSwapLessonOrder={handleSwapLessonOrder}
          onDeleteLesson={handleDeleteLesson}
          onOpenInBrowser={(url, title, sourceId) =>
            setBrowserSession({
              url,
              title,
              sourceId,
              sourceName: title,
              sourceIcon: sourceId === 'youtube' ? '▶' : '🌐',
              query: title,
            })
          }
          onExportNotesToNexus={handleExportLessonNotesToNexus}
        />
      ) : selectedNode ? (
        <View style={[styles.container, { backgroundColor: theme.bg }]}>
          {!isZenMode && (
            <View style={[styles.pageHeader, { borderBottomColor: theme.border }]}>
              <View style={styles.pageHeaderLeft}>
                <TouchableOpacity onPress={goBackPage} style={styles.backBtn}>
                  <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>← Voltar</Text>
                </TouchableOpacity>
                {pageHistory.length > 1 && (
                  <TouchableOpacity
                    onPress={goHome}
                    style={[styles.homeChip, { backgroundColor: theme.surfaceAlt }]}
                  >
                    <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600' }}>Início</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.pageHeaderRight}>
                <Text style={styles.savedBadge}>{hasPendingNodeWrites ? 'Salvando…' : 'Salvo ✓'} {formatTime(selectedNode.updatedAt)}</Text>
                <TouchableOpacity onPress={() => toggleFavorite(selectedNode.id)} style={[styles.favBtn, { backgroundColor: theme.surfaceAlt }]}>
                  <Text style={styles.favBtnText}>{selectedNode.isFavorite ? '★' : '☆'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMenuNodeId(selectedNode.id)} style={[styles.favBtn, { backgroundColor: theme.surfaceAlt }]}>
                  <Text style={{ color: theme.text, fontSize: 14, fontWeight: '700' }}>⋯</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <ScrollView style={styles.pageScroll} keyboardShouldPersistTaps="handled">
            {!isZenMode && (
              <View style={styles.breadcrumbRow}>
                {getBreadcrumbs(selectedNode).map((crumb, idx) => (
                  <View key={crumb.id} style={styles.breadcrumbItem}>
                    {idx > 0 && <Text style={{ color: theme.textDim, fontSize: 12 }}> › </Text>}
                    <TouchableOpacity onPress={() => openPage(crumb.id)}>
                      <Text style={{ color: theme.textDim, fontSize: 12 }}>{crumb.title}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <TextInput
              style={[styles.pageTitleInput, { color: theme.text }]}
              value={selectedNode.title}
              onChangeText={(text) => handleEditPage(selectedNode.id, text, selectedNode.content)}
              placeholder="Título da página"
              placeholderTextColor={theme.textDim}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => setUnifiedHtmlEditorVisible(true)}
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
                accessibilityRole="button"
                accessibilityLabel="Abrir versão HTML antiga do editor"
              >
                <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700' }}>
                  ▣ Editor HTML antigo (backup)
                </Text>
              </TouchableOpacity>
            </View>
            <UnifiedHtmlEditor
              visible={unifiedHtmlEditorVisible}
              onClose={() => setUnifiedHtmlEditorVisible(false)}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => setNativeEditorPrototypeVisible(true)}
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
                accessibilityRole="button"
                accessibilityLabel="Abrir Editor Unificado"
              >
                <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700' }}>
                  ✎ Abrir Editor Unificado
                </Text>
              </TouchableOpacity>
            </View>
            <UnifiedEditorNative
              visible={nativeEditorPrototypeVisible}
              onClose={() => {
                flushPendingNodeWrites();
                setNativeEditorPrototypeVisible(false);
                setEditorRefreshKey((key) => key + 1);
              }}
              noteId={`${selectedNode.id}-unified-${editorRefreshKey}`}
              title={selectedNode.title}
              rawContent={selectedNode.content}
              availableNoteTitles={availableNoteTitles.filter((t) => t !== selectedNode.title)}
              theme={theme}
              prefs={editorPrefs}
              toolbarIds={toolbarIds}
              isZenMode={isZenMode}
              onChangePrefs={handlePrefsChange}
              onChangeToolbar={handleToolbarChange}
              onToggleZenMode={() => setIsZenMode((z) => !z)}
              onChangeSerialized={(serialized) =>
                handleEditPage(selectedNode.id, selectedNode.title, serialized)
              }
              onPressInternalLink={openLinkedNoteByTitle}
            />
            <BlockEditor
              noteId={`${selectedNode.id}-${editorRefreshKey}`}
              rawContent={selectedNode.content}
              availableNoteTitles={availableNoteTitles.filter((t) => t !== selectedNode.title)}
              theme={theme}
              prefs={editorPrefs}
              toolbarIds={toolbarIds}
              isZenMode={isZenMode}
              onChangePrefs={handlePrefsChange}
              onChangeToolbar={handleToolbarChange}
              onToggleZenMode={() => setIsZenMode((z) => !z)}
              onChangeSerialized={(serialized) =>
                handleEditPage(selectedNode.id, selectedNode.title, serialized)
              }
              onPressInternalLink={openLinkedNoteByTitle}
            />

            {!isZenMode && (
              <>
                <View style={[styles.sectionBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                      Subtópicos ({nodes.filter((n) => n.parentId === selectedNode.id).length})
                    </Text>
                    <TouchableOpacity onPress={() => openCreateModal(selectedNode.id)}>
                      <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '600', marginBottom: 8 }}>
                        + Novo subtópico
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {nodes
                    .filter((n) => n.parentId === selectedNode.id)
                    .sort((a, b) => a.sortOrder - b.sortOrder)
                    .map((sub) => (
                      <TouchableOpacity
                        key={sub.id}
                        style={[styles.subpageCard, { backgroundColor: theme.surfaceAlt }]}
                        onPress={() => openPage(sub.id)}
                      >
                        <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }}>📄 {sub.title}</Text>
                      </TouchableOpacity>
                    ))}
                </View>

                {(extractTags(selectedNode.content).length > 0 || extractLinks(selectedNode.content).length > 0) && (
                  <View style={[styles.sectionBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Text style={[styles.sectionLabel, { color: theme.textDim }]}>Conexões e Tags</Text>
                    <View style={styles.chipsWrap}>
                      {extractTags(selectedNode.content).map((tag) => (
                        <View key={tag} style={styles.tagChip}>
                          <Text style={styles.tagChipText}>{tag}</Text>
                        </View>
                      ))}
                      {extractLinks(selectedNode.content).map((link) => (
                        <TouchableOpacity key={link} style={styles.linkChip} onPress={() => openLinkedNoteByTitle(link)}>
                          <Text style={styles.linkChipText}>[[{link}]]</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <View style={[styles.sectionBox, { marginBottom: 32, backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.sectionLabel, { color: theme.textDim }]}>
                    Backlinks ({getBacklinks(selectedNode.title, selectedNode.id).length})
                  </Text>
                  {getBacklinks(selectedNode.title, selectedNode.id).length === 0 ? (
                    <Text style={{ color: theme.textDim, fontSize: 13 }}>
                      Nenhuma outra nota cita [[{selectedNode.title}]] ainda.
                    </Text>
                  ) : (
                    getBacklinks(selectedNode.title, selectedNode.id).map((bl) => (
                      <TouchableOpacity
                        key={bl.id}
                        style={[styles.subpageCard, { backgroundColor: theme.surfaceAlt }]}
                        onPress={() => openPage(bl.id)}
                      >
                        <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }}>🔗 {bl.title}</Text>
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              </>
            )}
          </ScrollView>
        </View>
      ) : (
        <View style={[styles.container, { backgroundColor: theme.bg }]}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity onPress={() => setDrawerVisible(true)} style={{ padding: 4 }}>
                <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>☰</Text>
              </TouchableOpacity>
              <View>
                <Text style={[styles.brand, { color: theme.text }]}>NEXUS</Text>
                <Text style={[styles.subtitle, { color: theme.textDim }]}>
                  v1.0 • {nodes.length} notas • {courses.length} cursos
                </Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { backgroundColor: theme.surfaceAlt }]}
                onPress={() => { setExpandedSettingsCategory(''); setSettingsDrawerVisible(true); }}
                accessibilityLabel="Abrir configurações"
              >
                <Text style={{ color: theme.text, fontSize: 19, fontWeight: '700' }}>⚙</Text>
              </TouchableOpacity>
            </View>
          </View>

          {activeTab === 'home' && (
            <HomeSearchView
              nodes={nodes}
              hasApiKey={!!geminiApiKey.trim()}
              theme={theme}
              customSources={customSources}
              savedSearches={savedSearches}
              recentSearches={recentSearches}
              onOpenDailySummary={handleGenerateDailySummary}
              onOpenApiKeyModal={() => {
                setApiKeyDraft(geminiApiKey);
                setApiKeyModalVisible(true);
              }}
              onAddCustomSource={handleAddCustomSource}
              onDeleteCustomSource={handleDeleteCustomSource}
              onOpenWebUrl={handleOpenWebUrl}
              onSaveSearch={handleSaveSearch}
              onDeleteSavedSearch={handleDeleteSavedSearch}
              onClearRecentSearches={handleClearRecentSearches}
              onOpenNode={openPage}
            />
          )}

          {activeTab === 'spaces' && (
            <ScrollView style={styles.scrollArea}>
              {favoriteNodes.length > 0 && (
                <View style={styles.favStripWrap}>
                  <Text style={[styles.sectionHeading, { color: theme.textDim }]}>★ FAVORITOS</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.favStripRow}>
                    {favoriteNodes.map((fav) => (
                      <TouchableOpacity
                        key={fav.id}
                        style={[styles.favChip, { backgroundColor: theme.surface, borderColor: theme.border }]}
                        onPress={() => openPage(fav.id)}
                      >
                        <Text style={styles.favChipText} numberOfLines={1}>★ {fav.title}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <Text style={[styles.sectionHeading, { color: theme.textDim }]}>MEUS ESPAÇOS E TÓPICOS</Text>
              <View style={[styles.treeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {renderTree(null, 0)}
              </View>
              <Text style={[styles.tipText, { color: theme.textDim }]}>
                Abra o menu ☰ no topo para acessar Memento Database, Marcadores, Tempo, Horóscopo, Cotações, Feeds, Rotina, Cursos e Ferramentas Flow!
              </Text>
            </ScrollView>
          )}

          {activeTab === 'graph' && <GraphView nodes={nodes} onOpenNode={openPage} />}
          {activeTab === 'tags' && <TagsView nodes={nodes} onOpenNode={openPage} />}
          {activeTab === 'tasks' && (
            <TasksView nodes={nodes} onToggleTask={handleToggleGlobalTask} onOpenNode={openPage} />
          )}

          <View style={[styles.bottomBar, { backgroundColor: '#FFFFFF', borderTopColor: theme.border }]}>
            {(
              [
                { key: 'home', icon: '🏠', label: 'Início' },
                { key: 'nexus', icon: '▶', label: 'Nexus' },
                { key: 'spaces', icon: '☰', label: 'Espaços' },
                { key: 'graph', icon: '🕸', label: 'Grafo' },
                { key: 'tags', icon: '#', label: 'Tags' },
                { key: 'tasks', icon: '☑', label: 'Tarefas' },
              ] as { key: MainTab | 'nexus'; icon: string; label: string }[]
            ).map((tab) => {
              const active = tab.key !== 'nexus' && activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                  onPress={() => {
                    flushPendingNodeWrites();
                    if (tab.key === 'nexus') {
                      setPageHistory([]);
                      setOverlayScreen({ kind: 'media' });
                    } else {
                      setOverlayScreen(null);
                      setActiveTab(tab.key);
                    }
                  }}
                >
                  <Text style={[styles.tabIcon, { color: active ? theme.accent : theme.textDim }]}>{tab.icon}</Text>
                  <Text style={[styles.tabLabel, { color: active ? theme.accent : theme.textDim }]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {browserSession && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: ANDROID_BOTTOM_SAFE,
            zIndex: 50,
            backgroundColor: theme.bg,
          }}
        >
          <InAppBrowser
            initialUrl={browserSession.url}
            initialTitle={browserSession.title}
            sourceId={browserSession.sourceId}
            sourceName={browserSession.sourceName}
            sourceIcon={browserSession.sourceIcon}
            initialQuery={browserSession.query}
            nodes={nodes}
            theme={theme}
            onClose={() => setBrowserSession(null)}
            onSaveSearchBookmark={(params) =>
              handleSaveSearch({
                id: `sv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                query: params.query,
                sourceId: params.sourceId,
                sourceName: params.sourceName,
                sourceIcon: params.sourceIcon,
                url: params.url,
                createdAt: Date.now(),
              })
            }
            onSaveLinkToSpace={handleSaveLinkToSpace}
          />
        </View>
      )}

      <Modal visible={settingsDrawerVisible} transparent animationType="slide" onRequestClose={()=>setSettingsDrawerVisible(false)}>
<View style={{flex:1,flexDirection:'row',backgroundColor:'rgba(0,0,0,0.55)'}}>
<TouchableOpacity style={{flex:1}} activeOpacity={1} onPress={()=>setSettingsDrawerVisible(false)}/>
<View style={{width:'88%',maxWidth:420,height:'100%',backgroundColor:theme.surface,borderLeftWidth:1,borderColor:theme.border,paddingTop:Platform.OS==='android'?(RNStatusBar.currentHeight??28)+12:24,paddingHorizontal:16,paddingBottom:18}}>
<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingBottom:14,borderBottomWidth:1,borderBottomColor:theme.border}}>
<View><Text style={{color:theme.text,fontSize:20,fontWeight:'800'}}>Configurações</Text><Text style={{color:theme.textDim,fontSize:11,marginTop:3}}>Central de controle do Nexus</Text></View>
<TouchableOpacity onPress={()=>setSettingsDrawerVisible(false)} style={{padding:10}}><Text style={{color:theme.text,fontSize:22}}>✕</Text></TouchableOpacity>
</View>
<View style={{flexDirection:'row',alignItems:'center',backgroundColor:theme.surfaceAlt,borderRadius:12,paddingHorizontal:12,marginTop:14,marginBottom:10}}>
<Text style={{color:theme.textDim,fontSize:17,marginRight:8}}>⌕</Text><TextInput value={settingsQuery} onChangeText={setSettingsQuery} placeholder="Pesquisar configurações..." placeholderTextColor={theme.textDim} style={{flex:1,color:theme.text,paddingVertical:11,fontSize:13}}/>
{!!settingsQuery&&<TouchableOpacity onPress={()=>setSettingsQuery('')}><Text style={{color:theme.textDim,padding:5}}>✕</Text></TouchableOpacity>}
</View>
<ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:30}}>
{[
{id:'account',title:'Conta',icon:'👤',desc:'Login Google e sessão do Nexus'},
{id:'appearance',title:'Aparência',icon:'🎨',desc:'Tema global, cores e editor'},
{id:'home',title:'Tela inicial',icon:'🏠',desc:'Pesquisa, cartões e atalhos'},
{id:'navigation',title:'Navegação',icon:'🧭',desc:'Menus, categorias e abas'},
{id:'notifications',title:'Notificações',icon:'🔔',desc:'Alertas e lembretes'},
{id:'data',title:'Dados e backup',icon:'💾',desc:'Exportar, importar e restaurar'},
{id:'privacy',title:'Privacidade e segurança',icon:'🔐',desc:'Bloqueio e permissões'},
{id:'search',title:'Pesquisa',icon:'🔎',desc:'Histórico e pesquisa global'},
{id:'ai',title:'Inteligência artificial',icon:'✨',desc:'Assistente e chave de API'},
{id:'media',title:'Nexus Media',icon:'🎬',desc:'Player e integrações'},
{id:'organization',title:'Organização',icon:'🗂️',desc:'Espaços, tags e modelos'},
{id:'system',title:'Sistema e desempenho',icon:'⚙️',desc:'Armazenamento e diagnóstico'},
{id:'language',title:'Idioma e região',icon:'🌐',desc:'Idioma, data e hora'},
{id:'accessibility',title:'Acessibilidade',icon:'♿',desc:'Leitura e conforto visual'},
{id:'about',title:'Ajuda e sobre',icon:'ⓘ',desc:'Informações do aplicativo'}
].filter(x=>(x.title+' '+x.desc).toLocaleLowerCase('pt-BR').includes(settingsQuery.trim().toLocaleLowerCase('pt-BR'))).map(item=>{
const open=expandedSettingsCategory===item.id;
return <View key={item.id} style={{marginBottom:8,borderRadius:13,borderWidth:1,borderColor:theme.border,overflow:'hidden'}}>
<TouchableOpacity onPress={()=>setExpandedSettingsCategory(open?'':item.id)} style={{flexDirection:'row',alignItems:'center',padding:13,backgroundColor:theme.surfaceAlt}}>
<Text style={{fontSize:20,marginRight:11}}>{item.icon}</Text><View style={{flex:1}}><Text style={{color:theme.text,fontSize:13,fontWeight:'800'}}>{item.title}</Text><Text style={{color:theme.textDim,fontSize:10,marginTop:3}}>{item.desc}</Text></View><Text style={{color:theme.textDim,fontSize:17}}>{open?'⌄':'›'}</Text>
</TouchableOpacity>
{open&&<View style={{padding:12,backgroundColor:theme.surface}}>
{item.id==='account'&&<>
 <View style={{flexDirection:'row',alignItems:'center',gap:12,marginBottom:14}}>
   {profileAvatar ? (
     <Image source={{uri:profileAvatar}} style={{width:58,height:58,borderRadius:29,backgroundColor:theme.surfaceAlt}} />
   ) : (
     <View style={{width:58,height:58,borderRadius:29,backgroundColor:theme.surfaceAlt,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:theme.border}}>
       <Text style={{fontSize:25,color:theme.text}}>👤</Text>
     </View>
   )}
   <View style={{flex:1}}>
     <Text style={{color:theme.text,fontSize:14,fontWeight:'800'}} numberOfLines={2}>{profileName}</Text>
     <Text style={{color:theme.textDim,fontSize:11,marginTop:4}} numberOfLines={2}>{user?.email || 'E-mail não disponível'}</Text>
     <Text style={{color:theme.textDim,fontSize:10,marginTop:4}}>Conta Google conectada</Text>
   </View>
 </View>
 <TouchableOpacity onPress={async()=>{try{await signOut();}catch(error){Alert.alert('Erro ao sair da conta',String(error));}}} style={{padding:12,borderRadius:10,backgroundColor:theme.surfaceAlt,borderWidth:1,borderColor:theme.border}}><Text style={{color:'#DC2626',fontSize:12,fontWeight:'800'}}>Sair da conta</Text></TouchableOpacity>
 </>}
{item.id==='appearance'&&<>

<Text style={{color:theme.text,fontSize:12,fontWeight:'700',marginBottom:8}}>Tamanho do texto do editor</Text><View style={{flexDirection:'row',gap:6}}>{(['small','normal','large'] as const).map(size=><TouchableOpacity key={size} onPress={()=>handlePrefsChange({...editorPrefs,fontSize:size})} style={{flex:1,padding:9,borderRadius:9,alignItems:'center',backgroundColor:editorPrefs.fontSize===size?theme.accent:theme.surfaceAlt}}><Text style={{color:editorPrefs.fontSize===size?'#FFFFFF':theme.text,fontSize:11,fontWeight:'700'}}>{size==='small'?'Pequeno':size==='normal'?'Normal':'Grande'}</Text></TouchableOpacity>)}</View>
</>}
{item.id==='home'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>A pesquisa permanece centralizada. A personalização de widgets e cartões será adicionada em uma próxima etapa.</Text>}
{item.id==='navigation'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>O menu lateral esquerdo continua disponível. As categorias começam recolhidas e abrem pela seta. Nexus Media permanece ao lado de Início na navegação inferior.</Text>}
{item.id==='notifications'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Central de alertas, horários silenciosos e notificações programadas ainda não estão conectados ao sistema do aparelho.</Text>}
{item.id==='data'&&<><TouchableOpacity onPress={()=>{setSettingsDrawerVisible(false);setBackupModalVisible(true)}} style={{flexDirection:'row',alignItems:'center',backgroundColor:theme.surfaceAlt,padding:12,borderRadius:10}}><Text style={{fontSize:20,marginRight:10}}>💾</Text><View style={{flex:1}}><Text style={{color:theme.text,fontSize:12,fontWeight:'800'}}>Backup e restauração</Text><Text style={{color:theme.textDim,fontSize:10,marginTop:3}}>Exportar, compartilhar ou restaurar seus dados</Text></View><Text style={{color:theme.textDim,fontSize:19}}>›</Text></TouchableOpacity><View style={{marginTop:10,padding:11,borderRadius:10,backgroundColor:theme.surfaceAlt}}><Text style={{color:theme.text,fontSize:11,fontWeight:'700'}}>Backup automático</Text><Text style={{color:theme.textDim,fontSize:10,lineHeight:16,marginTop:4}}>O Nexus verifica e cria backups automáticos ao abrir o aplicativo, respeitando o intervalo configurado no sistema.</Text></View></>}
{item.id==='privacy'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Bloqueio por senha, biometria e proteção de sessões ainda precisam ser implementados. Nenhum controle fictício será exibido como ativo.</Text>}
{item.id==='search'&&<><Text style={{color:theme.textDim,fontSize:11,marginBottom:9}}>Gerencie o histórico de pesquisas recentes.</Text><TouchableOpacity onPress={()=>Alert.alert('Limpar histórico?','As pesquisas recentes serão apagadas.',[{text:'Cancelar',style:'cancel'},{text:'Limpar',style:'destructive',onPress:handleClearRecentSearches}])} style={{padding:12,borderRadius:10,backgroundColor:theme.surfaceAlt}}><Text style={{color:theme.text,fontSize:12,fontWeight:'700'}}>Limpar pesquisas recentes ({recentSearches.length})</Text></TouchableOpacity></>}
{item.id==='ai'&&<><Text style={{color:theme.textDim,fontSize:11,marginBottom:9}}>Configure a chave do Gemini usada pelo resumo inteligente.</Text><TouchableOpacity onPress={()=>{setApiKeyDraft(geminiApiKey);setSettingsDrawerVisible(false);setApiKeyModalVisible(true)}} style={{padding:12,borderRadius:10,backgroundColor:theme.surfaceAlt}}><Text style={{color:theme.text,fontSize:12,fontWeight:'700'}}>Configurar chave de API do Gemini</Text><Text style={{color:theme.textDim,fontSize:10,marginTop:3}}>{geminiApiKey?'Chave configurada neste aparelho':'Nenhuma chave configurada'}</Text></TouchableOpacity></>}
{item.id==='media'&&<><Text style={{color:theme.textDim,fontSize:12,lineHeight:18,marginBottom:10}}>O Nexus Media utiliza automaticamente o tema global selecionado em Aparência. Não há temas separados nesta área.</Text><TouchableOpacity onPress={()=>{flushPendingNodeWrites();setSettingsDrawerVisible(false);setOverlayScreen({kind:'media'})}} style={{padding:12,borderRadius:10,backgroundColor:theme.surfaceAlt}}><Text style={{color:theme.text,fontSize:12,fontWeight:'700'}}>Abrir Nexus Media ›</Text></TouchableOpacity></>}
{item.id==='organization'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Organize seus conteúdos usando Espaços, tags, tarefas, cursos e modelos disponíveis no menu principal.</Text>}
{item.id==='system'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Diagnóstico, limpeza de cache e atualização automática ainda serão implementados. Seus dados não serão apagados por esta seção.</Text>}
{item.id==='language'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Idioma atual: Português (Brasil). Opções adicionais serão disponibilizadas futuramente.</Text>}
{item.id==='accessibility'&&<><Text style={{color:theme.text,fontSize:12,fontWeight:'700',marginBottom:8}}>Fonte do editor</Text><View style={{flexDirection:'row',gap:6}}>{(['default','serif','mono'] as const).map(font=><TouchableOpacity key={font} onPress={()=>handlePrefsChange({...editorPrefs,fontFamily:font})} style={{flex:1,padding:9,borderRadius:9,alignItems:'center',backgroundColor:editorPrefs.fontFamily===font?theme.accent:theme.surfaceAlt}}><Text style={{color:editorPrefs.fontFamily===font?'#FFFFFF':theme.text,fontSize:11,fontWeight:'700'}}>{font==='default'?'Padrão':font==='serif'?'Serifada':'Monoespaço'}</Text></TouchableOpacity>)}</View><Text style={{color:theme.textDim,fontSize:10,marginTop:8}}>Estas preferências afetam o editor de páginas.</Text></>}
{item.id==='about'&&<Text style={{color:theme.textDim,fontSize:12,lineHeight:18}}>Nexus — seu espaço pessoal de organização, conhecimento, produtividade e mídia.</Text>}
</View>}
</View>
})}
</ScrollView>
</View></View></Modal>

      <AppDrawer
        visible={drawerVisible}
        theme={theme}
        courses={courses}
        androidBottomSafe={ANDROID_BOTTOM_SAFE}
        onClose={() => setDrawerVisible(false)}
        onNavigate={handleDrawerNavigate}
      />

      {renderModals()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    minHeight: 68,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 28) + 6 : 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { fontSize: 21, fontWeight: '800', letterSpacing: 2 },
  subtitle: { fontSize: 11, marginTop: 2 },
  secondaryBtn: { paddingHorizontal: 9, paddingVertical: 8, borderRadius: 10 },
  primaryBtn: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  scrollArea: { flex: 1, paddingHorizontal: 16, paddingTop: 14 },
  favStripWrap: { marginBottom: 14 },
  favStripRow: { gap: 8 },
  favChip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, maxWidth: 170 },
  favChipText: { color: '#F59E0B', fontSize: 12, fontWeight: '700' },
  sectionHeading: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 10 },
  treeCard: { borderRadius: 14, borderWidth: 1, paddingVertical: 4 },
  treeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingRight: 8, borderBottomWidth: 0.5 },
  expandBtn: { width: 28, height: 28, justifyContent: 'center', alignItems: 'center' },
  expandIcon: { fontSize: 15 },
  treeTitleArea: { flex: 1, paddingHorizontal: 4 },
  treeTitle: { fontSize: 15, fontWeight: '600' },
  treeTagsPreview: { color: '#A855F7', fontSize: 11, marginTop: 2 },
  iconActionBtn: { width: 28, height: 28, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginLeft: 6 },
  iconActionText: { fontSize: 15, fontWeight: '700' },
  tipText: { fontSize: 12, marginTop: 14, marginBottom: 24, lineHeight: 18, paddingHorizontal: 4 },
  bottomBar: { flexDirection: 'row', borderTopWidth: 1, paddingHorizontal: 6, paddingVertical: 7, gap: 5 },
  tabBtn: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 2, marginHorizontal: 1, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', elevation: 1, shadowColor: '#000000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 1 },
  tabBtnActive: { backgroundColor: '#F3F4F6', borderColor: '#D1D5DB' },
  tabIcon: { fontSize: 16, fontWeight: '700' },
  tabLabel: { fontSize: 10, fontWeight: '600', marginTop: 2 },
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1 },
  pageHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtn: { paddingVertical: 4, paddingRight: 6 },
  homeChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  savedBadge: { color: '#10B981', fontSize: 11, fontWeight: '600', marginRight: 2 },
  favBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  favBtnText: { color: '#F59E0B', fontSize: 14, fontWeight: '700' },
  pageScroll: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  breadcrumbRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  breadcrumbItem: { flexDirection: 'row', alignItems: 'center' },
  pageTitleInput: { fontSize: 25, fontWeight: '800', marginBottom: 10 },
  sectionBox: { marginBottom: 16, borderRadius: 12, borderWidth: 1, padding: 14 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8 },
  subpageCard: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, marginTop: 6 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: { backgroundColor: '#2E1065', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  tagChipText: { color: '#D8B4FE', fontSize: 12, fontWeight: '600' },
  linkChip: { backgroundColor: '#0C4A6E', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  linkChipText: { color: '#7DD3FC', fontSize: 12, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 20 },
  modalBox: { borderRadius: 16, borderWidth: 1, padding: 18 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  modalInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginBottom: 12 },
  templateHeading: { fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  templateRow: { gap: 8, marginBottom: 16 },
  templateChip: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  modalCancel: { paddingVertical: 8, paddingHorizontal: 14 },
  modalConfirm: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: 8 },
  modalConfirmText: { color: '#FFFFFF', fontWeight: '700' },
  menuItem: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, marginBottom: 8 },
  menuItemText: { fontSize: 14, fontWeight: '600' },
  menuRowSplit: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  menuHalfBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  menuDanger: { backgroundColor: '#450A0A', borderWidth: 1, borderColor: '#7F1D1D' },
  menuDangerText: { color: '#FCA5A5', fontSize: 14, fontWeight: '700' },
  menuCloseBtn: { alignItems: 'center', paddingVertical: 10, marginTop: 4 },
  backupExportBtn: { backgroundColor: '#0C4A6E', borderWidth: 1, borderColor: '#0284C7', paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginBottom: 14 },
  backupExportText: { color: '#7DD3FC', fontSize: 14, fontWeight: '700' },
  backupInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 12, height: 110, textAlignVertical: 'top', marginBottom: 14 },
});


function NexusAuthGate() {
  const { session, isLoading } = useAuth();
  if (isLoading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}><Text style={{ color: '#334155', fontSize: 14 }}>Carregando sua sessão...</Text></View>;
  return session ? <NexusAppContent /> : <GoogleLoginScreen />;
}

export default function App() {
  return <AuthProvider><NexusAuthGate /></AuthProvider>;
}
