import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, StatusBar as RNStatusBar, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';
import { getAppMeta, setAppMeta } from '../database/db';
import NexusWatchTracker from './NexusWatchTracker';
import NexusLiveTV from './NexusLiveTV';
import NexusUniversalSearch from './NexusUniversalSearch';
import NexusPocketTube from './NexusPocketTube';

let NexusMediaNative: { openMediaHub: () => boolean } | null = null;
if (Platform.OS === 'android') {
  try {
    NexusMediaNative = requireNativeModule<{ openMediaHub: () => boolean }>('NexusMediaNative');
  } catch {
    NexusMediaNative = null;
  }
}

type MediaTheme = { bg: string; surface: string; surfaceAlt: string; text: string; textDim: string; border: string; accent: string; textMuted?: string };
type Props = { theme: MediaTheme; onBackHome: () => void };
type MediaItem = { id: string; title: string; category: string; description: string; url: string; createdAt: number };
type JellyfinHomeItem = { Id: string; Name: string; Type: string; ProductionYear?: number; Genres?: string[]; ImageTags?: { Primary?: string } };
const mediaRequest = (url: string, token: string) => new Promise<any>((resolve, reject) => {
  const request = new XMLHttpRequest(); request.open('GET', url, true); request.timeout = 12000;
  request.setRequestHeader('Accept', 'application/json'); request.setRequestHeader('X-Emby-Token', token);
  request.setRequestHeader('Authorization', 'MediaBrowser Client="Nexus Media", Device="Android", DeviceId="nexus-media-home", Version="1.0", Token="' + token + '"');
  request.onload = () => { try { const data = request.responseText ? JSON.parse(request.responseText) : {}; if (request.status < 200 || request.status >= 300) reject(new Error('HTTP ' + request.status)); else resolve(data); } catch (error) { reject(error); } };
  request.onerror = () => reject(new Error('Falha de rede')); request.ontimeout = () => reject(new Error('Tempo limite')); request.send();
});


const categories = [
  { icon: '🎬', title: 'Filmes', subtitle: 'Descubra filmes' },
  { icon: '📺', title: 'Séries', subtitle: 'Continue de onde parou' },
  { icon: '🍥', title: 'Animes', subtitle: 'Universos e temporadas' },
  { icon: '🎭', title: 'Novelas', subtitle: 'Histórias e capítulos' },
  { icon: '📡', title: 'TV ao vivo', subtitle: 'Canais e programação' },
  { icon: '🎵', title: 'Música', subtitle: 'Áudio e playlists' },
];
const readLibrary = (): MediaItem[] => {
  try { const raw = getAppMeta('nexus_media_library'); const parsed = raw ? JSON.parse(raw) : []; return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
};

export default function NexusMediaView({ theme, onBackHome }: Props) {
  const [showLegacyView, setShowLegacyView] = useState(Platform.OS !== 'android' || !NexusMediaNative);
  const nativeLaunchedRef = useRef(false);
  const [section, setSection] = useState<'home' | 'search' | 'addons' | 'library' | 'journey' | 'live' | 'youtube'>('home');
  const [openJellyfinConfig, setOpenJellyfinConfig] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedMenuItem, setExpandedMenuItem] = useState<string | null>(null);
  const [youtubeInitialTab, setYoutubeInitialTab] = useState<'channels' | 'feeds' | 'groups'>('feeds');
  const [youtubeInitialAction, setYoutubeInitialAction] = useState<'import' | undefined>(undefined);
  const jellyfinConnected = (() => { try { const raw = getAppMeta('nexus_jellyfin_config'); const value = raw ? JSON.parse(raw) : null; return !!(value?.url && value?.userId && value?.token); } catch { return false; } })();
  const styles = createStyles(theme);
  const palette = { ...theme, textDim: theme.textDim || theme.textMuted || '#64748B', hero: theme.surfaceAlt, nav: theme.surface };
  const [query, setQuery] = useState('');
  const [homeItems, setHomeItems] = useState<JellyfinHomeItem[]>([]);
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState('');
  const [selectedSearchTitle, setSelectedSearchTitle] = useState('');
  const [selectedMediaCategory, setSelectedMediaCategory] = useState<'Todos' | 'Filmes' | 'Séries' | 'Animes' | 'Novelas'>('Todos');
  const [homeSelection, setHomeSelection] = useState<'Filmes' | 'Séries' | 'Animes' | 'Novelas' | 'live'>('Filmes');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerLabel, setMediaPickerLabel] = useState('YouTube Pocket');
  const [youtubeChannelCount] = useState(() => { try { const raw = getAppMeta('nexus_pocket_tube_channels_v1'); const parsed = raw ? JSON.parse(raw) : []; return Array.isArray(parsed) ? parsed.length : 0; } catch { return 0; } });
  const [library, setLibrary] = useState<MediaItem[]>(readLibrary);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Filmes');
  const [newDescription, setNewDescription] = useState('');
  const [newUrl, setNewUrl] = useState('');

  useEffect(() => {
    if (Platform.OS === 'android' && NexusMediaNative && !nativeLaunchedRef.current) {
      nativeLaunchedRef.current = true;
      try {
        NexusMediaNative.openMediaHub();
      } catch {
        setShowLegacyView(true);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadHomeLibrary = async () => {
      let config: any = null;
      try { const raw = getAppMeta('nexus_jellyfin_config'); config = raw ? JSON.parse(raw) : null; } catch {}
      if (!config?.url || !config?.userId || !config?.token) { setHomeItems([]); return; }
      setHomeLoading(true); setHomeError('');
      try {
        const params = 'Recursive=true&IncludeItemTypes=Movie,Series&Fields=Genres,ProductionYear,CommunityRating&EnableImageTypes=Primary&ImageTypeLimit=1&SortBy=DateCreated&SortOrder=Descending&Limit=100';
        const data = await mediaRequest(config.url.replace(/\/+$/, '') + '/Users/' + encodeURIComponent(config.userId) + '/Items?' + params, config.token);
        if (active) setHomeItems(Array.isArray(data.Items) ? data.Items : []);
      } catch { if (active) setHomeError('Não foi possível carregar a biblioteca Jellyfin. Confira a conexão na opção Buscar.'); }
      finally { if (active) setHomeLoading(false); }
    };
    if (section === 'home') loadHomeLibrary();
    return () => { active = false; };
  }, [section, jellyfinConnected]);

  const openJellyfinItem = (item: JellyfinHomeItem) => { setSelectedSearchTitle(item.Name); setSection('search'); };
  const getHomeImage = (item: JellyfinHomeItem) => {
    try { const raw = getAppMeta('nexus_jellyfin_config'); const config = raw ? JSON.parse(raw) : null; return config?.url && config?.token && item.ImageTags?.Primary ? config.url.replace(/\/+$/, '') + '/Items/' + item.Id + '/Images/Primary?maxWidth=320&tag=' + encodeURIComponent(item.ImageTags.Primary) + '&api_key=' + encodeURIComponent(config.token) : ''; } catch { return ''; }
  };
  const animeItems = homeItems.filter(item => item.Type === 'Series' && ((item.Genres || []).some(g => /anime|animação/i.test(g)) || /anime|naruto|one piece|dragon ball|jujutsu|demon slayer/i.test(item.Name)));
  const novelaItems = homeItems.filter(item => item.Type === 'Series' && ((item.Genres || []).some(g => /soap|telenovela|novela/i.test(g)) || /novela|capítulo/i.test(item.Name)));
  const movieItems = homeItems.filter(item => item.Type === 'Movie');
  const seriesItems = homeItems.filter(item => item.Type === 'Series' && !animeItems.includes(item) && !novelaItems.includes(item));
  const posterSection = (title: string, icon: string, items: JellyfinHomeItem[], emptyText: string) => (
    <View style={{ marginBottom: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 }}>
        <Text style={{ color: palette.text, fontSize: 15, fontWeight: '900' }}>{icon}  {title}</Text>
      </View>
      {items.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {items.map(item => { const image = getHomeImage(item); return <TouchableOpacity key={item.Id} onPress={() => openJellyfinItem(item)} style={{ width: 112 }} activeOpacity={0.85}>
          <View style={{ width: 112, height: 158, borderRadius: 11, overflow: 'hidden', backgroundColor: '#F1F2F4', borderWidth: 1, borderColor: palette.border, alignItems: 'center', justifyContent: 'center' }}>
            {image ? <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Text style={{ fontSize: 30 }}>{icon}</Text>}
          </View>
          <Text numberOfLines={2} style={{ color: palette.text, fontSize: 11, fontWeight: '700', marginTop: 6 }}>{item.Name}</Text>
          <Text style={{ color: palette.textDim, fontSize: 9, marginTop: 2 }}>{item.ProductionYear || item.Type === 'Series' ? (item.ProductionYear || 'Série') : 'Filme'}</Text>
        </TouchableOpacity>; })}
      </ScrollView> : <View style={{ padding: 14, borderRadius: 12, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}><Text style={{ color: palette.textDim, fontSize: 11 }}>{emptyText}</Text></View>}
    </View>
  );
  const persist = (items: MediaItem[]) => { setLibrary(items); setAppMeta('nexus_media_library', JSON.stringify(items)); };
  const results = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    if (!q) return [];
    return library.filter(item => [item.title, item.category, item.description].join(' ').toLocaleLowerCase('pt-BR').includes(q));
  }, [query, library]);

  const addItem = () => {
    if (!newTitle.trim()) { Alert.alert('Título obrigatório', 'Digite o nome do filme, série ou mídia.'); return; }
    const item: MediaItem = { id: String(Date.now()), title: newTitle.trim(), category: newCategory, description: newDescription.trim(), url: newUrl.trim(), createdAt: Date.now() };
    persist([item, ...library]);
    setNewTitle(''); setNewDescription(''); setNewUrl('');
    Alert.alert('Adicionado', 'O item foi salvo na sua biblioteca do Nexus Media.');
  };
  const removeItem = (id: string) => Alert.alert('Remover item?', 'Este item será retirado da biblioteca local.', [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Remover', style: 'destructive', onPress: () => persist(library.filter(item => item.id !== id)) },
  ]);

  const nav = (key: typeof section, label: string, icon: string) => (
    <TouchableOpacity onPress={() => setSection(key)} style={[styles.navItem, { backgroundColor: section === key ? '#F3F4F6' : '#FFFFFF' }]}>
      <Text style={styles.navIcon}>{icon}</Text><Text style={[styles.navText, { color: section === key ? palette.text : palette.textDim }]}>{label}</Text>
    </TouchableOpacity>
  );

  const itemCard = (item: MediaItem) => (
    <View key={item.id} style={styles.mediaCard}>
      <View style={styles.mediaIcon}><Text style={{ fontSize: 22 }}>{categories.find(c => c.title === item.category)?.icon || '🎞️'}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.connectionTitle, { color: palette.text }]}>{item.title}</Text>
        <Text style={[styles.connectionSub, { color: palette.textDim }]}>{item.category}{item.description ? ' • ' + item.description : ''}</Text>
        {!!item.url && <Text style={styles.urlText} numberOfLines={1}>{item.url}</Text>}
      </View>
      <TouchableOpacity onPress={() => removeItem(item.id)}><Text style={styles.remove}>✕</Text></TouchableOpacity>
    </View>
  );

  if (!showLegacyView && Platform.OS === 'android' && NexusMediaNative) {
    return (
      <View style={[styles.root, { backgroundColor: palette.bg, justifyContent: 'center', padding: 24 }]}>
        <View style={{ backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 20, padding: 22 }}>
          <Text style={{ color: palette.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>ANDROID NATIVO • KOTLIN + COMPOSE</Text>
          <Text style={{ color: palette.text, fontSize: 22, fontWeight: '900', marginTop: 8 }}>Nexus Media</Text>
          <Text style={{ color: palette.textDim, fontSize: 13, lineHeight: 19, marginTop: 8 }}>
            Agregador nativo em Jetpack Compose com Media3 (ExoPlayer), Jellyfin SDK, TV ao Vivo (M3U) e YouTube Pocket (CSV + RSS).
          </Text>
          <TouchableOpacity
            onPress={() => NexusMediaNative?.openMediaHub()}
            style={{ marginTop: 18, backgroundColor: palette.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>Abrir Nexus Media Nativo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onBackHome}
            style={{ marginTop: 10, borderColor: palette.border, borderWidth: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>‹ Voltar para o Nexus</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowLegacyView(true)}
            style={{ marginTop: 12, paddingVertical: 8, alignItems: 'center' }}
          >
            <Text style={{ color: palette.textDim, fontSize: 12 }}>Acessar versão clássica (React Native)</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <View style={[styles.header, { backgroundColor: palette.bg, borderBottomColor: palette.border }]}>
        <TouchableOpacity onPress={onBackHome} style={styles.back}><Text style={[styles.backText, { color: palette.accent }]}>‹  Nexus</Text></TouchableOpacity>
        <View style={{ flex: 1 }}><Text style={[styles.brand, { color: palette.text }]}>NEXUS <Text style={{ color: palette.accent }}>MEDIA</Text></Text><Text style={[styles.tagline, { color: palette.textDim }]}>SEU UNIVERSO DE ENTRETENIMENTO</Text></View>
        <TouchableOpacity onPress={() => setMenuOpen(v => !v)} style={styles.topMenuButton}><Text style={styles.topMenuButtonText}>{menuOpen ? '✕ Fechar' : '☰ Menu'}</Text></TouchableOpacity>
      </View>
      {menuOpen && <View style={[styles.topMenu, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.topMenuHeading, { color: palette.textDim }]}>NAVEGAR NO NEXUS MEDIA</Text>
        <ScrollView style={{ maxHeight: 285 }} nestedScrollEnabled showsVerticalScrollIndicator>
        {[
          { label: 'Filmes', icon: '🎬', action: () => { setQuery('Filmes'); setSection('search'); } },
          { label: 'Séries', icon: '📺', action: () => { setQuery('Séries'); setSection('search'); } },
          { label: 'Animes', icon: '🍥', action: () => { setQuery('Animes'); setSection('search'); } },
          { label: 'Novelas', icon: '🎭', action: () => { setQuery('Novelas'); setSection('search'); } },
          { label: 'TV ao vivo', icon: '📡', action: () => setSection('live') },
          { label: 'Música', icon: '🎵', action: () => { setQuery('Música'); setSection('search'); } },
          { label: 'Buscar', icon: '⌕', action: () => setSection('search') },
          { label: 'Central de add-ons Kodi', icon: '🧩', action: () => setSection('addons') },
          { label: 'Servidor Jellyfin', icon: '🖥️', action: () => { setOpenJellyfinConfig(true); setSection('search'); } },
          { label: 'Minha biblioteca', icon: '🗂️', action: () => setSection('library') },
          { label: 'Minha Jornada', icon: '🎯', action: () => setSection('journey') },
          { label: 'YouTube PocketTube', icon: '▶️', action: () => setExpandedMenuItem(v => v === 'YouTube PocketTube' ? null : 'YouTube PocketTube'), children: [
            { label: 'Importar arquivo CSV', icon: '⇧', action: () => { setYoutubeInitialTab('channels'); setYoutubeInitialAction('import'); setSection('youtube'); } },
            { label: 'Feeds', icon: '▤', action: () => { setYoutubeInitialTab('feeds'); setYoutubeInitialAction(undefined); setSection('youtube'); } },
            { label: 'Grupos', icon: '▦', action: () => { setYoutubeInitialTab('groups'); setYoutubeInitialAction(undefined); setSection('youtube'); } },
            { label: 'Canais', icon: '▶', action: () => { setYoutubeInitialTab('channels'); setYoutubeInitialAction(undefined); setSection('youtube'); } },
          ] },
        ].map(item => (
          <View key={item.label}>
            <TouchableOpacity onPress={() => {
              item.action();
              if (!('children' in item)) setMenuOpen(false);
            }} style={[styles.topMenuItem, { borderBottomColor: palette.border }]}>
              <Text style={styles.topMenuIcon}>{item.icon}</Text>
              <Text style={[styles.topMenuLabel, { color: palette.text }]}>{item.label}</Text>
              <Text style={{ color: palette.accent, fontSize: 18 }}>{'children' in item ? (expandedMenuItem === item.label ? '⌄' : '›') : '›'}</Text>
            </TouchableOpacity>
            {'children' in item && expandedMenuItem === item.label && item.children?.map(child => (
              <TouchableOpacity key={child.label} onPress={() => { child.action(); setMenuOpen(false); setExpandedMenuItem(null); }} style={[styles.topMenuItem, { paddingLeft: 42, backgroundColor: palette.bg, borderBottomColor: palette.border }]}>
                <Text style={[styles.topMenuIcon, { width: 26 }]}>{child.icon}</Text>
                <Text style={[styles.topMenuLabel, { color: palette.text }]}>{child.label}</Text>
                <Text style={{ color: palette.accent, fontSize: 18 }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
        </ScrollView>
      </View>}
      <View style={[styles.content, { backgroundColor: palette.bg }]}>


        {section === 'home' && <View style={{ flex: 1 }}>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ color: palette.text, fontSize: 21, fontWeight: '900' }}>O que você quer assistir?</Text>
            <Text style={{ color: palette.textDim, fontSize: 11, marginTop: 4 }}>Pesquise ou escolha uma categoria na barra</Text>
            <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 13, marginTop: 13, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11 }}>
                <Text style={{ color: '#64748B', fontSize: 17, marginRight: 8 }}>⌕</Text>
                <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => { setSelectedSearchTitle(query.trim()); setSection('search'); setMediaPickerOpen(false); }} returnKeyType="search" placeholder="Buscar filmes, séries, canais..." placeholderTextColor="#94A3B8" style={{ flex: 1, color: '#111827', paddingVertical: 13, fontSize: 13 }} />
                <TouchableOpacity onPress={() => setMediaPickerOpen(v => !v)} activeOpacity={0.8} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 9, borderLeftWidth: 1, borderLeftColor: '#E5E7EB' }}>
                  <Text style={{ color: '#111827', fontWeight: '800', fontSize: 11 }}>{mediaPickerLabel}</Text>
                  <Text style={{ color: '#111827', fontSize: 13, marginLeft: 6 }}>{mediaPickerOpen ? '⌃' : '⌄'}</Text>
                </TouchableOpacity>
              </View>
              {mediaPickerOpen && <View style={{ borderTopWidth: 1, borderTopColor: '#E5E7EB', padding: 8, backgroundColor: '#FFFFFF' }}>
                {[
                  { label: 'YouTube PocketTube', icon: '▶️', action: () => { setMediaPickerLabel('YouTube PocketTube'); setYoutubeInitialTab('feeds'); setYoutubeInitialAction(undefined); setSection('youtube'); } },
                  { label: 'TV ao vivo', icon: '📡', action: () => { setMediaPickerLabel('TV ao vivo'); setHomeSelection('live'); setSection('home'); } },
                  { label: 'Filmes', icon: '🎬', action: () => { setMediaPickerLabel('Filmes'); setSelectedSearchTitle(''); setSelectedMediaCategory('Filmes'); setHomeSelection('Filmes'); setSection('home'); } },
                  { label: 'Séries', icon: '📺', action: () => { setMediaPickerLabel('Séries'); setSelectedSearchTitle(''); setSelectedMediaCategory('Séries'); setHomeSelection('Séries'); setSection('home'); } },
                  { label: 'Animes', icon: '🍥', action: () => { setMediaPickerLabel('Animes'); setSelectedSearchTitle(''); setSelectedMediaCategory('Animes'); setHomeSelection('Animes'); setSection('home'); } },
                  { label: 'Novelas', icon: '🎭', action: () => { setMediaPickerLabel('Novelas'); setSelectedSearchTitle(''); setSelectedMediaCategory('Novelas'); setHomeSelection('Novelas'); setSection('home'); } },
                ].map(item => <TouchableOpacity key={item.label} onPress={() => { item.action(); setMediaPickerOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 9, borderRadius: 8 }}>
                  <Text style={{ width: 30, fontSize: 17 }}>{item.icon}</Text>
                  <Text style={{ color: '#111827', fontSize: 12, fontWeight: '700' }}>{item.label}</Text>
                </TouchableOpacity>)}
              </View>}
            </View>
          </View>

          {homeSelection === 'live' && <View style={{ flex: 1, minHeight: 0 }}><NexusLiveTV theme={theme} /></View>}
          {(homeSelection === 'Filmes' || homeSelection === 'Séries' || homeSelection === 'Animes' || homeSelection === 'Novelas') && <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
            {homeLoading && <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}><ActivityIndicator color={palette.accent} /><Text style={{ color: palette.textDim, fontSize: 11, marginLeft: 8 }}>Carregando Jellyfin…</Text></View>}
            {!!homeError && <Text style={{ color: palette.textDim, fontSize: 11, marginBottom: 14 }}>{homeError}</Text>}
            {!jellyfinConnected && <View style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 13, marginBottom: 18, backgroundColor: palette.surface }}><Text style={{ color: palette.text, fontSize: 12, fontWeight: '800' }}>Conecte seu Jellyfin</Text><Text style={{ color: palette.textDim, fontSize: 10, marginTop: 4, lineHeight: 15 }}>Conecte seu servidor para exibir o catálogo.</Text><TouchableOpacity onPress={() => { setOpenJellyfinConfig(true); setSelectedSearchTitle(''); setSection('search'); }} style={{ marginTop: 10, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8 }}><Text style={{ color: '#111827', fontSize: 10, fontWeight: '800' }}>Conectar Jellyfin</Text></TouchableOpacity></View>}
            {homeSelection === 'Filmes' && posterSection('FILMES', '🎬', movieItems, 'Os filmes da sua biblioteca Jellyfin aparecerão aqui.')}
            {homeSelection === 'Séries' && posterSection('SÉRIES', '📺', seriesItems, 'As séries da sua biblioteca Jellyfin aparecerão aqui.')}
            {homeSelection === 'Animes' && posterSection('ANIMES', '🍥', animeItems, 'Animes identificados por gênero ou nome aparecerão aqui.')}
            {homeSelection === 'Novelas' && posterSection('NOVELAS', '🎭', novelaItems, 'Novelas identificadas por gênero ou nome aparecerão aqui.')}
          </ScrollView>}
        </View>}

        {section === 'youtube' && <NexusPocketTube theme={theme} initialTab={youtubeInitialTab} initialAction={youtubeInitialAction} />}
        {section === 'search' && <NexusUniversalSearch theme={theme} openConfigOnMount={openJellyfinConfig} initialQuery={selectedSearchTitle} initialCategory={selectedMediaCategory} />}
        {false && <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
          <Text style={styles.pageTitle}>Busca do Nexus Media</Text><Text style={styles.pageCopy}>Pesquise nos itens que você já adicionou à sua biblioteca. A busca em catálogos externos será conectada nas próximas etapas.</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Ex.: Interestelar, Naruto, novela..." placeholderTextColor={theme.textDim} style={styles.input} />
          <View style={styles.filterPill}><Text style={styles.filterText}>● Biblioteca local • {library.length} itens</Text></View>
          {query.trim() ? <><Text style={[styles.sectionTitle, { marginTop: 22 }]}>RESULTADOS ({results.length})</Text>{results.length ? results.map(itemCard) : <View style={styles.emptyState}><Text style={{ fontSize: 30 }}>⌕</Text><Text style={styles.emptyTitle}>Nenhum item encontrado</Text><Text style={styles.emptyCopy}>Adicione esse conteúdo à sua biblioteca ou tente outro termo.</Text><TouchableOpacity onPress={() => setSection('library')} style={styles.searchButton}><Text style={styles.searchButtonText}>Adicionar à biblioteca</Text></TouchableOpacity></View>}</> : <View style={styles.emptyState}><Text style={{ fontSize: 30 }}>⌕</Text><Text style={styles.emptyTitle}>Comece sua pesquisa</Text><Text style={styles.emptyCopy}>Os resultados da sua biblioteca aparecerão aqui.</Text></View>}
        </ScrollView>}

        {section === 'addons' && <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
          <Text style={styles.pageTitle}>Add-ons Kodi</Text><Text style={styles.pageCopy}>Área dedicada à compatibilidade com extensões do Kodi.</Text>
          <View style={styles.infoCard}><Text style={styles.infoIcon}>🧩</Text><Text style={styles.infoTitle}>Integração Kodi</Text><Text style={styles.infoCopy}>A instalação e execução de add-ons Kodi exigem um ambiente compatível. Estamos preparando uma ponte de integração; esta tela ainda não instala nem executa extensões.</Text><View style={styles.coming}><Text style={styles.comingText}>INTEGRAÇÃO EM DESENVOLVIMENTO</Text></View></View>
          <Text style={styles.sectionTitle}>PRÓXIMOS RECURSOS</Text>{['Detectar o Kodi instalado','Consultar add-ons disponíveis','Ativar ou desativar extensões','Verificar atualizações e permissões'].map(x => <View key={x} style={styles.featureRow}><Text style={{ color: theme.accent }}>✓</Text><Text style={styles.featureText}>{x}</Text></View>)}
        </ScrollView>}

        {section === 'journey' && <NexusWatchTracker theme={theme} />}

        {section === 'library' && <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
          <Text style={styles.pageTitle}>Minha biblioteca</Text><Text style={styles.pageCopy}>Cadastre e organize mídias pessoais. Os dados ficam salvos no aparelho, mesmo ao fechar o aplicativo.</Text>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>＋ Adicionar mídia</Text>
            <TextInput value={newTitle} onChangeText={setNewTitle} placeholder="Nome do conteúdo *" placeholderTextColor={theme.textDim} style={styles.input} />
            <Text style={styles.fieldLabel}>CATEGORIA</Text><View style={styles.categoryChoices}>{categories.map(c => <TouchableOpacity key={c.title} onPress={() => setNewCategory(c.title)} style={[styles.choice, newCategory === c.title && styles.choiceActive]}><Text style={[styles.choiceText, newCategory === c.title && { color: theme.text }]}>{c.icon} {c.title}</Text></TouchableOpacity>)}</View>
            <TextInput value={newDescription} onChangeText={setNewDescription} placeholder="Sinopse ou observações (opcional)" placeholderTextColor={theme.textDim} style={[styles.input, { marginTop: 10 }]} />
            <TextInput value={newUrl} onChangeText={setNewUrl} placeholder="Link da mídia (opcional)" placeholderTextColor={theme.textDim} autoCapitalize="none" style={[styles.input, { marginTop: 10 }]} />
            <TouchableOpacity onPress={addItem} style={styles.searchButton}><Text style={styles.searchButtonText}>Salvar na biblioteca</Text></TouchableOpacity>
          </View>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>ITENS SALVOS</Text><Text style={styles.sectionMeta}>{library.length} ITENS</Text></View>
          {library.length ? library.map(itemCard) : <View style={styles.emptyState}><Text style={{ fontSize: 30 }}>🗂️</Text><Text style={styles.emptyTitle}>Sua biblioteca está vazia</Text><Text style={styles.emptyCopy}>Adicione seu primeiro filme, série, anime ou outro conteúdo.</Text></View>}
        </ScrollView>}
      </View>
      <View style={[styles.bottomNav, { backgroundColor: palette.nav, borderTopColor: palette.border }]}>{nav('home', 'Início', '⌂')}{nav('search', 'Buscar', '⌕')}{nav('addons', 'Add-ons', '🧩')}{nav('library', 'Biblioteca', '▤')}{nav('journey', 'Jornada', '🎯')}{nav('live', 'TV', '📡')}</View>
    </View>
  );
}

const createStyles = (theme: MediaTheme) => StyleSheet.create({
  root: { flex: 1 }, topMenuButton: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB' }, topMenuButtonText: { color: '#111827', fontSize: 12, fontWeight: '800' }, topMenu: { marginHorizontal: 12, marginTop: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingTop: 12, maxHeight: 340 }, topMenuHeading: { fontSize: 9, fontWeight: '900', letterSpacing: 1, marginBottom: 5 }, topMenuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth }, topMenuIcon: { width: 30, fontSize: 17 }, topMenuLabel: { flex: 1, fontSize: 12, fontWeight: '700' }, homeWelcome: { margin: 16, padding: 20, borderRadius: 18, borderWidth: 1 }, header: { minHeight: 68, paddingHorizontal: 16, paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 28) + 6 : 14, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.border },
  back: { paddingRight: 12, paddingVertical: 8 }, backText: { color: theme.accent, fontSize: 14, fontWeight: '700' }, brand: { color: theme.text, fontSize: 19, fontWeight: '900', letterSpacing: 1.5 }, tagline: { color: theme.textDim, fontSize: 8, letterSpacing: 1.4, marginTop: 3 }, status: { color: theme.accent, fontSize: 12 },
  content: { flex: 1, paddingHorizontal: 16, paddingTop: 14 }, hero: { padding: 20, borderRadius: 20, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, marginBottom: 24 }, eyebrow: { color: theme.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 }, heroTitle: { color: theme.text, fontSize: 25, lineHeight: 31, fontWeight: '900', marginTop: 12 }, heroCopy: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: 9 }, searchButton: { marginTop: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', padding: 13, borderRadius: 12, alignItems: 'center' }, searchButtonText: { color: '#111827', fontSize: 13, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 8 }, sectionTitle: { color: theme.textMuted, fontSize: 10, fontWeight: '900', letterSpacing: 1.3, marginBottom: 10 }, sectionMeta: { color: theme.textDim, fontSize: 9, letterSpacing: 1 }, grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 22 }, category: { width: '48.5%', backgroundColor: theme.surfaceAlt, borderColor: theme.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, minHeight: 108 }, categoryIcon: { fontSize: 22, marginBottom: 8 }, categoryTitle: { color: theme.text, fontSize: 14, fontWeight: '800' }, categorySub: { color: theme.textDim, fontSize: 10, marginTop: 4 },
  connection: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 13, padding: 13, marginBottom: 9 }, connectionIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 }, connectionTitle: { color: theme.text, fontSize: 13, fontWeight: '800' }, connectionSub: { color: theme.textDim, fontSize: 10, marginTop: 4 }, chevron: { color: theme.accent, fontSize: 24, paddingHorizontal: 5 }, footnote: { color: theme.textDim, fontSize: 10, lineHeight: 16, marginTop: 12, marginBottom: 12 },
  pageTitle: { color: theme.text, fontSize: 24, fontWeight: '900', marginBottom: 7 }, pageCopy: { color: theme.textDim, fontSize: 12, lineHeight: 18, marginBottom: 18 }, input: { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, fontSize: 14 }, filterPill: { alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8, marginTop: 12 }, filterText: { color: theme.accent, fontSize: 10, fontWeight: '700' },
  emptyState: { marginTop: 24, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 24, alignItems: 'center', backgroundColor: theme.surfaceAlt }, emptyTitle: { color: theme.text, fontSize: 16, fontWeight: '800', marginTop: 10 }, emptyCopy: { color: theme.textDim, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 7 }, infoCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 18, marginBottom: 22 }, infoIcon: { fontSize: 30, marginBottom: 10 }, infoTitle: { color: theme.text, fontSize: 17, fontWeight: '900', marginBottom: 8 }, infoCopy: { color: theme.textDim, fontSize: 12, lineHeight: 19 }, coming: { alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7, marginTop: 15 }, comingText: { color: theme.accent, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 }, featureRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border }, featureText: { color: theme.textMuted, fontSize: 12 },
  bottomNav: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 6, paddingTop: 8, paddingBottom: 9, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: theme.border, gap: 5 }, navItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF', elevation: 1, shadowColor: '#000000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 1 }, navIcon: { color: theme.accent, fontSize: 16 }, navText: { fontSize: 8, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  formCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 14, marginBottom: 22 }, formTitle: { color: theme.text, fontSize: 15, fontWeight: '900', marginBottom: 12 }, fieldLabel: { color: theme.textDim, fontSize: 9, fontWeight: '900', letterSpacing: 1, marginTop: 14, marginBottom: 8 }, categoryChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, choice: { borderWidth: 1, borderColor: theme.border, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: theme.surfaceAlt }, choiceActive: { backgroundColor: '#F3F4F6', borderColor: '#D1D5DB' }, choiceText: { color: theme.textMuted, fontSize: 10, fontWeight: '700' }, mediaCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 13, padding: 12, marginBottom: 9 }, mediaIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 }, urlText: { color: theme.accent, fontSize: 9, marginTop: 4 }, remove: { color: theme.accent, fontSize: 18, padding: 8 },
});
