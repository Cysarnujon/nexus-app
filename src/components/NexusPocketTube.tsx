import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { WebView } from 'react-native-webview';
import { getAppMeta, setAppMeta } from '../database/db';

type MediaTheme = { bg: string; surface: string; surfaceAlt: string; text: string; textDim: string; border: string; accent: string; textMuted?: string };
type Channel = { id: string; title: string; url: string };
type Video = { id: string; title: string; url: string; published: string; channelTitle?: string };
type ChannelGroup = { id: string; name: string; channelIds: string[] };
const STORAGE_KEY = 'nexus_pocket_tube_channels_v1';
const GROUPS_KEY = 'nexus_pocket_tube_groups_v1';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(value => value.length)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(value => value.length)) rows.push(row);
  return rows;
}

function channelIdFrom(value: string): string {
  const raw = value.trim();
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
  const patterns = [
    /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i,
    /youtube\.com\/@([^/?#]+)/i,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match) return pattern.source.includes('channel') ? match[1] : '';
  }
  return '';
}

function importChannels(csv: string): Channel[] {
  const rows = parseCsv(csv);
  if (rows.length < 2) return [];
  const headers = rows[0].map(value => value.toLocaleLowerCase('pt-BR').replace(/[ _-]/g, ''));
  const idIndex = headers.findIndex(value => ['channelid', 'idcanal'].includes(value));
  const urlIndex = headers.findIndex(value => ['channelurl', 'urlcanal'].includes(value));
  const nameIndex = headers.findIndex(value => ['channelname', 'channeltitle', 'nomecanal', 'titulocanal'].includes(value));
  const result: Channel[] = [];
  const seen = new Set<string>();
  for (const values of rows.slice(1)) {
    const idCell = idIndex >= 0 ? values[idIndex] || '' : '';
    const urlCell = urlIndex >= 0 ? values[urlIndex] || '' : '';
    const fallback = values.find(value => /youtube\.com\/(channel|@)/i.test(value)) || '';
    const id = channelIdFrom(idCell) || channelIdFrom(urlCell) || channelIdFrom(fallback);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = nameIndex >= 0 ? values[nameIndex] : '';
    result.push({ id, title: name || 'Canal do YouTube', url: 'https://www.youtube.com/channel/' + id });
  }
  return result;
}

function parseFeed(xml: string): Video[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return entries.slice(0, 3).map(entry => {
    const get = (tag: string) => (entry.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>')) || [])[1] || '';
    const id = get('yt:videoId');
    const title = get('title').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const published = get('published').slice(0, 10);
    return { id, title, url: 'https://www.youtube.com/watch?v=' + id, published };
  }).filter(video => video.id);
}

function YouTubePlayer({ videoId, theme }: { videoId: string; theme: MediaTheme }) {
  const styles = createStyles(theme);
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
  const html = `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #000; }
    iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  </style>
</head>
<body>
  <iframe
    src="https://www.youtube-nocookie.com/embed/${safeId}?playsinline=1&rel=0&controls=1&enablejsapi=1"
    title="Reprodutor de vídeo"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    allowfullscreen
    referrerpolicy="strict-origin-when-cross-origin">
  </iframe>
</body>
</html>`;
  return (
    <View style={styles.player}>
      <WebView
        style={styles.playerWebView}
        source={{ html, baseUrl: 'https://www.youtube-nocookie.com/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        mixedContentMode="always"
        setSupportMultipleWindows
        onOpenWindow={() => {}}
        onShouldStartLoadWithRequest={(request) => {
          const url = request.url;
          if (url === 'about:blank' || url.startsWith('data:')) return true;
          if (url.startsWith('intent:') || url.startsWith('market:') || url.startsWith('vnd.youtube:')) return false;
          if (/youtube\.com\/(watch|redirect|account|signin)/i.test(url)) return false;
          if (/youtube-nocookie\.com\/embed\//i.test(url)) return true;
          if (/youtube\.com\/(s\/player|iframe_api|youtubei\/)/i.test(url)) return true;
          if (/googlevideo\.com|google\.com\/recaptcha/i.test(url)) return true;
          return false;
        }}
        scrollEnabled={false}
        bounces={false}
      />
    </View>
  );
}

export default function NexusPocketTube({ theme }: { theme: MediaTheme }) {
  const styles = createStyles(theme);
  const [channels, setChannels] = useState<Channel[]>(() => {
    try { const raw = getAppMeta(STORAGE_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; }
  });
  const [selected, setSelected] = useState<Channel | null>(null);
  const [showHub, setShowHub] = useState(true);
  const [activeTab, setActiveTab] = useState<'channels' | 'feeds' | 'groups'>('feeds');
  const [groups, setGroups] = useState<ChannelGroup[]>(() => { try { const raw = getAppMeta(GROUPS_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; } });
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [showGroupChannels, setShowGroupChannels] = useState(false);
  const [feedVideos, setFeedVideos] = useState<Video[]>([]);
  const [groupVideos, setGroupVideos] = useState<Video[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [playingTitle, setPlayingTitle] = useState('');
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const saveChannels = (items: Channel[]) => { setChannels(items); setAppMeta(STORAGE_KEY, JSON.stringify(items)); };
  const saveGroups = (items: ChannelGroup[]) => { setGroups(items); setAppMeta(GROUPS_KEY, JSON.stringify(items)); };
  const selectedGroup = groups.find(group => group.id === selectedGroupId) || null;
  const createGroup = () => {
    const name = groupName.trim();
    if (!name) { Alert.alert('Nome do grupo', 'Digite um nome para criar o grupo.'); return; }
    if (groups.some(group => group.name.toLocaleLowerCase() === name.toLocaleLowerCase())) { Alert.alert('Grupo existente', 'Já existe um grupo com esse nome.'); return; }
    saveGroups([...groups, { id: 'grp_' + Date.now().toString(36), name, channelIds: [] }]);
    setGroupName('');
  };
  const toggleGroupChannel = (channelId: string) => {
    if (!selectedGroup) return;
    saveGroups(groups.map(group => group.id !== selectedGroup.id ? group : { ...group, channelIds: group.channelIds.includes(channelId) ? group.channelIds.filter(id => id !== channelId) : [...group.channelIds, channelId] }));
  };
  const loadChannelsFeed = async (list: Channel[]) => {
    const limited = list.slice(0, 25);
    const results = await Promise.all(limited.map(async channel => {
      try {
        const response = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(channel.id));
        if (!response.ok) return [] as Video[];
        return parseFeed(await response.text()).map(video => ({ ...video, channelTitle: channel.title }));
      } catch { return [] as Video[]; }
    }));
    return results.flat().sort((a, b) => b.published.localeCompare(a.published));
  };
  const visibleChannels = useMemo(() => channels.filter(item => item.title.toLowerCase().includes(search.toLowerCase())), [channels, search]);

  useEffect(() => {
    let active = true;
    if (!selected) { setVideos([]); return; }
    const load = async () => {
      setLoading(true); setError('');
      try {
        const response = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(selected.id));
        if (!response.ok) throw new Error('O YouTube não respondeu (' + response.status + ').');
        const xml = await response.text();
        if (active) setVideos(parseFeed(xml).map(video => ({ ...video, channelTitle: selected.title })));
      } catch (err) {
        if (active) setError('Não foi possível carregar o feed deste canal. Verifique a internet e tente novamente.');
      } finally { if (active) setLoading(false); }
    };
    load();
    return () => { active = false; };
  }, [selected]);

  useEffect(() => {
    let active = true;
    if (activeTab !== 'feeds') return () => { active = false; };
    setFeedLoading(true); setFeedError('');
    loadChannelsFeed(channels).then(items => { if (active) setFeedVideos(items); }).catch(() => { if (active) setFeedError('Não foi possível carregar o feed.'); }).finally(() => { if (active) setFeedLoading(false); });
    return () => { active = false; };
  }, [activeTab, channels]);

  useEffect(() => {
    let active = true;
    if (!selectedGroup) { setGroupVideos([]); return () => { active = false; }; }
    const groupChannels = channels.filter(channel => selectedGroup.channelIds.includes(channel.id));
    setFeedLoading(true); setFeedError('');
    loadChannelsFeed(groupChannels).then(items => { if (active) setGroupVideos(items); }).catch(() => { if (active) setFeedError('Não foi possível carregar o feed deste grupo.'); }).finally(() => { if (active) setFeedLoading(false); });
    return () => { active = false; };
  }, [selectedGroupId, groups, channels]);

  const handleImport = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const csv = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      const imported = importChannels(csv);
      if (!imported.length) {
        Alert.alert('CSV não reconhecido', 'Não encontrei IDs de canais. Selecione o arquivo subscriptions.csv do Google Takeout (Inscrições do YouTube).');
        return;
      }
      const merged = [...channels];
      const known = new Set(merged.map(item => item.id));
      imported.forEach(item => { if (!known.has(item.id)) merged.push(item); });
      saveChannels(merged);
      Alert.alert('Importação concluída', imported.length + ' canais reconhecidos. Total salvo: ' + merged.length + '.');
    } catch (err) {
      Alert.alert('Falha na importação', 'Não consegui ler esse CSV. ' + String(err));
    }
  };

  const renderFeed = (items: Video[]) => items.map(video => (
    <TouchableOpacity key={video.id} style={styles.videoCard} activeOpacity={0.88} onPress={() => { setVideos(items); setPlayingTitle(video.title); setPlaying(video.id); }}>
      <View style={styles.videoWideThumb}>
        <Image source={{ uri: 'https://i.ytimg.com/vi/' + video.id + '/hqdefault.jpg' }} style={styles.videoThumbImage} resizeMode="cover" />
        <View style={styles.playOverlay}><Text style={styles.playOverlayText}>▶</Text></View>
      </View>
      <View style={styles.videoInfo}>
        <Text style={styles.videoTitle}>{video.title}</Text>
        {!!video.channelTitle && <Text style={styles.muted}>{video.channelTitle}</Text>}
        <Text style={styles.muted}>{video.published}</Text>
      </View>
    </TouchableOpacity>
  ));

  return (
    <View style={styles.root}>
      {playing ? <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.playingContent}>
        <TouchableOpacity onPress={() => setPlaying(null)} style={styles.back}><Text style={styles.backText}>‹  Voltar ao feed</Text></TouchableOpacity>
        <View style={styles.playerFullBleed}><YouTubePlayer videoId={playing} theme={theme} /></View>
        <Text style={styles.playingTitle}>{playingTitle || videos.find(video => video.id === playing)?.title || 'Vídeo do YouTube'}</Text>
      </ScrollView> : selected ? <View style={{ flex: 1 }}>
        <TouchableOpacity onPress={() => { setSelected(null); setVideos([]); }} style={styles.back}><Text style={styles.backText}>‹  Voltar aos canais</Text></TouchableOpacity>
        <Text style={styles.title}>{selected.title}</Text>
        {loading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} /> : error ? <Text style={styles.empty}>{error}</Text> : videos.length ? <ScrollView>{renderFeed(videos)}</ScrollView> : <Text style={styles.empty}>Nenhum vídeo recente encontrado neste canal.</Text>}
      </View> : selectedGroup ? <ScrollView keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => { setSelectedGroupId(null); setShowGroupChannels(false); }} style={styles.back}><Text style={styles.backText}>‹  Voltar aos grupos</Text></TouchableOpacity>
        <Text style={styles.title}>▦ {selectedGroup.name}</Text>
        <Text style={styles.subtitle}>{selectedGroup.channelIds.length} canais neste grupo · Feed exclusivo</Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => setShowGroupChannels(!showGroupChannels)}>
          <Text style={styles.secondaryText}>{showGroupChannels ? 'Fechar canais' : '＋ Adicionar ou remover canais'}</Text>
        </TouchableOpacity>
        {showGroupChannels && <View style={styles.groupChannelPanel}>
          <Text style={styles.sectionLabel}>SELECIONE OS CANAIS DESTE GRUPO</Text>
          {channels.map(channel => {
            const included = selectedGroup.channelIds.includes(channel.id);
            return <TouchableOpacity key={channel.id} style={styles.channel} onPress={() => toggleGroupChannel(channel.id)}>
              <View style={[styles.check, included && styles.checkActive]}><Text style={styles.checkText}>{included ? '✓' : '+'}</Text></View>
              <Text style={[styles.videoTitle, { flex: 1 }]}>{channel.title}</Text>
            </TouchableOpacity>;
          })}
          {!channels.length && <Text style={styles.empty}>Importe suas inscrições para adicionar canais.</Text>}
        </View>}
        <Text style={styles.sectionLabel}>FEED DO GRUPO</Text>
        {feedLoading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} /> : feedError ? <Text style={styles.empty}>{feedError}</Text> : groupVideos.length ? renderFeed(groupVideos) : <Text style={styles.empty}>{selectedGroup.channelIds.length ? 'Nenhum vídeo recente encontrado nos canais deste grupo.' : 'Adicione canais ao grupo para montar seu feed.'}</Text>}
      </ScrollView> : showHub ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.hubContent}>
        <Text style={styles.title}>▶ YouTube PocketTube</Text>
        <Text style={styles.subtitle}>Escolha o que deseja fazer com suas inscrições do YouTube.</Text>
        <TouchableOpacity style={styles.hubButton} activeOpacity={0.82} onPress={handleImport}>
          <View style={styles.hubIcon}><Text style={styles.hubIconText}>⇧</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.hubButtonTitle}>Importar arquivo CSV</Text><Text style={styles.hubButtonSub}>Importe suas inscrições do Google Takeout</Text></View>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubButton} activeOpacity={0.82} onPress={() => { setActiveTab('feeds'); setShowHub(false); }}>
          <View style={styles.hubIcon}><Text style={styles.hubIconText}>▤</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.hubButtonTitle}>Feeds</Text><Text style={styles.hubButtonSub}>Veja os vídeos mais recentes dos canais</Text></View>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubButton} activeOpacity={0.82} onPress={() => { setActiveTab('groups'); setShowHub(false); setSelectedGroupId(null); }}>
          <View style={styles.hubIcon}><Text style={styles.hubIconText}>▦</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.hubButtonTitle}>Grupos</Text><Text style={styles.hubButtonSub}>Organize canais por assunto</Text></View>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubButton} activeOpacity={0.82} onPress={() => { setActiveTab('channels'); setShowHub(false); }}>
          <View style={styles.hubIcon}><Text style={styles.hubIconText}>▶</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.hubButtonTitle}>Canais</Text><Text style={styles.hubButtonSub}>Consulte e abra seus canais salvos</Text></View>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <Text style={styles.hubCount}>{channels.length} canais salvos · {groups.length} grupos</Text>
      </ScrollView> : <ScrollView keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => { setShowHub(true); setSelectedGroupId(null); setSelected(null); setPlaying(null); }} style={styles.back}><Text style={styles.backText}>‹  Menu YouTube Pocket</Text></TouchableOpacity>
        <Text style={styles.title}>{activeTab === 'channels' ? 'Canais' : activeTab === 'feeds' ? 'Feeds' : 'Grupos'}</Text>
        {activeTab === 'channels' ? <>
          <TouchableOpacity style={styles.importButton} onPress={handleImport}><Text style={styles.importText}>＋ Importar inscrições do Google Takeout (CSV)</Text></TouchableOpacity>
          <TextInput value={search} onChangeText={setSearch} placeholder="Buscar canal..." placeholderTextColor={theme.textDim} style={styles.input} />
          <Text style={styles.count}>{channels.length} CANAIS SALVOS</Text>
          {visibleChannels.slice(0, 80).map(channel => <TouchableOpacity key={channel.id} style={styles.channel} onPress={() => setSelected(channel)}>
            <View style={styles.avatar}><Text style={{ color: theme.accent, fontWeight: '900' }}>▶</Text></View>
            <View style={{ flex: 1 }}><Text style={styles.videoTitle}>{channel.title}</Text><Text style={styles.muted}>Abrir vídeos recentes</Text></View>
            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>)}
          {visibleChannels.length > 80 && <Text style={styles.muted}>Mostrando os primeiros 80 resultados. Use a busca para localizar outros canais.</Text>}
          {!visibleChannels.length && <Text style={styles.empty}>Importe o arquivo subscriptions.csv do Google Takeout para começar.</Text>}
        </> : activeTab === 'feeds' ? <>
          <Text style={styles.sectionLabel}>ÚLTIMOS VÍDEOS DAS SUAS INSCRIÇÕES</Text>
          {feedLoading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} /> : feedError ? <Text style={styles.empty}>{feedError}</Text> : feedVideos.length ? renderFeed(feedVideos) : <Text style={styles.empty}>Importe canais para montar seu feed geral.</Text>}
          {channels.length > 25 && <Text style={styles.muted}>Para manter o app leve, o feed reúne os vídeos recentes dos primeiros 25 canais salvos.</Text>}
        </> : <>
          <Text style={styles.sectionLabel}>CRIAR NOVO GRUPO</Text>
          <View style={styles.createGroupRow}>
            <TextInput value={groupName} onChangeText={setGroupName} placeholder="Ex.: Beatmakers, Notícias, Humor..." placeholderTextColor={theme.textDim} style={[styles.input, { flex: 1, marginBottom: 0 }]} />
            <TouchableOpacity style={styles.createButton} onPress={createGroup}><Text style={styles.importText}>Criar</Text></TouchableOpacity>
          </View>
          <Text style={styles.sectionLabel}>MEUS GRUPOS ({groups.length})</Text>
          {groups.map(group => <TouchableOpacity key={group.id} style={styles.groupCard} onPress={() => { setSelectedGroupId(group.id); setShowGroupChannels(false); }}>
            <View style={styles.groupIcon}><Text style={{ color: theme.accent, fontSize: 18 }}>▦</Text></View>
            <View style={{ flex: 1 }}><Text style={styles.videoTitle}>{group.name}</Text><Text style={styles.muted}>{group.channelIds.length} canais · Abrir feed do grupo</Text></View>
            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>)}
          {!groups.length && <Text style={styles.empty}>Crie seu primeiro grupo. Depois, adicione canais e cada grupo terá seu próprio feed.</Text>}
        </> }
      </ScrollView>}
    </View>
  );
}

const createStyles = (theme: MediaTheme) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  hubContent: { paddingBottom: 24 },
  hubButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, marginBottom: 11 },
  hubIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  hubIconText: { color: theme.accent, fontSize: 21, fontWeight: '900' },
  hubButtonTitle: { color: theme.text, fontSize: 14, fontWeight: '900' },
  hubButtonSub: { color: theme.textDim, fontSize: 10, marginTop: 4 },
  hubCount: { color: theme.textDim, fontSize: 10, textAlign: 'center', marginTop: 8 },
  title: { color: theme.text, fontSize: 21, fontWeight: '900', marginBottom: 8 },
  subtitle: { color: theme.textDim, fontSize: 12, marginBottom: 16, lineHeight: 18 },
  importButton: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 14 },
  importText: { color: '#111827', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  input: { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, marginBottom: 14 },
  count: { color: theme.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 10 },
  channel: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, marginBottom: 8 },
  avatar: { width: 38, height: 38, borderRadius: 12, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  videoCard: { width: '100%', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 12, overflow: 'hidden', marginBottom: 14 },
  videoWideThumb: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  videoThumbImage: { width: '100%', height: '100%', position: 'absolute' },
  playOverlay: { width: 52, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1, borderColor: '#D1D5DB', alignItems: 'center', justifyContent: 'center' },
  playOverlayText: { color: '#111827', fontSize: 18, fontWeight: '900' },
  videoInfo: { padding: 12 },
  videoTitle: { color: theme.text, fontSize: 13, fontWeight: '800' },
  muted: { color: theme.textDim, fontSize: 10, marginTop: 4 },
  arrow: { color: theme.accent, fontSize: 22 },
  back: { paddingVertical: 10, marginBottom: 10 },
  backText: { color: theme.accent, fontWeight: '800' },
  empty: { color: theme.textDim, textAlign: 'center', padding: 22, lineHeight: 19 },
  playingContent: { paddingBottom: 24 },
  playerFullBleed: { marginHorizontal: -16, width: 'auto', backgroundColor: '#000' },
  player: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  playerWebView: { flex: 1, backgroundColor: '#000' },
  playingTitle: { color: theme.text, fontSize: 17, fontWeight: '900', lineHeight: 24, paddingHorizontal: 16, paddingTop: 14 },
  tabs: { flexDirection: 'row', backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: 4, marginBottom: 16, borderWidth: 1, borderColor: theme.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 9 },
  tabActive: { backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#D1D5DB' },
  tabText: { color: theme.textDim, fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: '#111827' },
  sectionLabel: { color: theme.textMuted || theme.textDim, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginTop: 5, marginBottom: 11 },
  createGroupRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  createButton: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 11, paddingHorizontal: 16, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  groupCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 13, padding: 13, marginBottom: 9 },
  groupIcon: { width: 40, height: 40, borderRadius: 11, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  secondaryButton: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 15 },
  secondaryText: { color: '#111827', fontSize: 11, fontWeight: '900' },
  groupChannelPanel: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 10, marginBottom: 16 },
  check: { width: 25, height: 25, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  checkActive: { backgroundColor: '#F3F4F6', borderColor: '#D1D5DB' },
  checkText: { color: '#111827', fontWeight: '900', fontSize: 12 },
});
