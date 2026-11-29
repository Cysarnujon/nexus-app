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
    return (
    <View style={styles.root}>
      {playing ? <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.playingContent}>
        <TouchableOpacity onPress={() => setPlaying(null)} style={styles.back}><Text style={styles.backText}>‹  Voltar ao feed</Text></TouchableOpacity>
        <View style={styles.playerFullBleed}><YouTubePlayer videoId={playing} theme={theme} /></View>
        <Text style={styles.playingTitle}>{playingTitle || videos.find(video => video.id === playing)?.title || 'Vídeo do YouTube'}</Text>
      </ScrollView> : <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionLabel}>FEED DO YOUTUBE</Text>
        {feedLoading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} /> : feedError ? <Text style={styles.empty}>{feedError}</Text> : feedVideos.length ? renderFeed(feedVideos) : <Text style={styles.empty}>Nenhum vídeo no feed. Os canais inscritos precisam estar cadastrados nas configurações do Nexus.</Text>}
      </ScrollView>}
    </View>
  );
}

const createStyles = (theme: MediaTheme) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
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
