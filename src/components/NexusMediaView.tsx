import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { WebView } from 'react-native-webview';
import { EditorTheme } from '../editor/blocks';
import { getAppMeta, setAppMeta } from '../database/db';

type Channel = { id: string; title: string; url: string; folder: string; favorite: boolean };
type FeedVideo = { id: string; title: string; channel: string; channelId: string; published: string };

const STORAGE_KEY = 'nexus_media_youtube_channels';
const FOLDERS = ['Todos', 'Favoritos', 'Geral', 'Entretenimento', 'Tecnologia', 'Filmes & Séries', 'Animes', 'Games', 'Notícias', 'Música'];

function parseCsvLine(line: string): string[] {
  const out: string[] = []; let value = ''; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === ',' && !quoted) { out.push(value); value = ''; }
    else value += ch;
  }
  out.push(value);
  return out.map(v => v.trim());
}
function cleanHeader(value: string): string {
  return value.replace(/^\uFEFF/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function channelIdFrom(...values: string[]): string {
  for (const value of values) {
    const match = value.match(/(?:youtube\.com\/(?:channel\/|@)|^)(UC[a-zA-Z0-9_-]{20,})/);
    if (match?.[1]) return match[1];
  }
  return '';
}
function parseSubscriptionsCsv(csv: string): Channel[] {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
  if (!lines.length) return [];
  const first = parseCsvLine(lines[0]);
  const headers = first.map(cleanHeader);
  const hasHeader = headers.some(h => ['channelid', 'channelurl', 'channeltitle', 'channelname'].includes(h));
  const idIndex = hasHeader ? headers.findIndex(h => h === 'channelid' || h === 'id') : 0;
  const urlIndex = hasHeader ? headers.findIndex(h => h === 'channelurl' || h === 'url') : 1;
  const titleIndex = hasHeader ? headers.findIndex(h => h === 'channeltitle' || h === 'channelname' || h === 'title') : 2;
  const rows = lines.slice(hasHeader ? 1 : 0);
  const map = new Map<string, Channel>();
  for (const line of rows) {
    const cols = parseCsvLine(line);
    const rawId = cols[idIndex] || '';
    const url = cols[urlIndex] || '';
    const title = cols[titleIndex] || '';
    const id = channelIdFrom(rawId, url) || (rawId.startsWith('UC') ? rawId : '');
    if (!id) continue;
    map.set(id, { id, title: title || url || id, url: url.startsWith('http') ? url : 'https://www.youtube.com/channel/' + id, folder: 'Geral', favorite: false });
  }
  return Array.from(map.values());
}
function decodeXml(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

export default function NexusMediaView({ theme, onOpenDrawer, onBackHome }: { theme: EditorTheme; onOpenDrawer: () => void; onBackHome: () => void }) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [videos, setVideos] = useState<FeedVideo[]>([]);
  const [folder, setFolder] = useState('Todos');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [playing, setPlaying] = useState<FeedVideo | null>(null);

  useEffect(() => {
    try { const raw = getAppMeta(STORAGE_KEY); if (raw) setChannels(JSON.parse(raw)); } catch { /* dados antigos inválidos */ }
  }, []);
  const saveChannels = (next: Channel[]) => { setChannels(next); setAppMeta(STORAGE_KEY, JSON.stringify(next)); };
  const visibleChannels = useMemo(() => channels.filter(c => (folder === 'Todos' || (folder === 'Favoritos' ? c.favorite : c.folder === folder)) && c.title.toLowerCase().includes(search.toLowerCase())), [channels, folder, search]);

  const importCsv = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'], copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.[0]) return;
      setImporting(true);
      const response = await fetch(picked.assets[0].uri);
      const csv = await response.text();
      const imported = parseSubscriptionsCsv(csv);
      if (!imported.length) {
        Alert.alert('CSV não reconhecido', 'Não encontrei IDs de canais válidos. Use o arquivo subscriptions.csv do Google Takeout (Inscrições do YouTube).');
        return;
      }
      const merged = new Map(channels.map(c => [c.id, c]));
      imported.forEach(c => merged.set(c.id, merged.has(c.id) ? { ...c, ...merged.get(c.id)! } : c));
      const next = Array.from(merged.values());
      saveChannels(next);
      Alert.alert('Importação concluída', imported.length + ' inscrições identificadas. Total salvo: ' + next.length + '.');
    } catch (e) { Alert.alert('Falha na importação', 'Não foi possível ler o CSV. ' + String(e)); }
    finally { setImporting(false); }
  };

  const loadFeed = async () => {
    if (!channels.length) { Alert.alert('Sem inscrições', 'Importe primeiro o subscriptions.csv do Google Takeout.'); return; }
    setLoading(true);
    try {
      const batches: FeedVideo[] = [];
      for (let i = 0; i < channels.slice(0, 30).length; i += 6) {
        const batch = channels.slice(0, 30).slice(i, i + 6);
        const results = await Promise.all(batch.map(async channel => {
          try {
            const res = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(channel.id));
            if (!res.ok) return [];
            const xml = await res.text();
            return Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)).slice(0, 5).map(match => {
              const block = match[1];
              const read = (tag: string) => decodeXml(block.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>'))?.[1] || '');
              const id = read('yt:videoId');
              return id ? { id, title: read('title') || 'Vídeo', channel: channel.title, channelId: channel.id, published: read('published') } : null;
            }).filter((v): v is FeedVideo => !!v);
          } catch { return []; }
        }));
        results.forEach(items => batches.push(...items));
      }
      batches.sort((a, b) => b.published.localeCompare(a.published));
      setVideos(batches);
      if (!batches.length) Alert.alert('Feed vazio', 'Não consegui carregar vídeos agora. Tente novamente mais tarde.');
    } finally { setLoading(false); }
  };

  const toggleFavorite = (id: string) => saveChannels(channels.map(c => c.id === id ? { ...c, favorite: !c.favorite } : c));
  const moveFolder = (id: string, nextFolder: string) => saveChannels(channels.map(c => c.id === id ? { ...c, folder: nextFolder } : c));

  return (
    <View style={[s.root, { backgroundColor: theme.bg }]}>
      <View style={[s.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={onBackHome}><Text style={{ color: theme.accent, fontSize: 15, fontWeight: '700' }}>← Voltar</Text></TouchableOpacity>
        <Text style={{ color: theme.text, fontSize: 19, fontWeight: '900' }}>NEXUS MEDIA</Text>
        <TouchableOpacity onPress={onOpenDrawer}><Text style={{ color: theme.text, fontSize: 20 }}>☰</Text></TouchableOpacity>
      </View>
      {playing ? (
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <TouchableOpacity onPress={() => setPlaying(null)} style={{ padding: 14 }}><Text style={{ color: '#FFF', fontWeight: '700' }}>← Fechar player</Text></TouchableOpacity>
          <WebView style={{ flex: 1, backgroundColor: '#000' }} javaScriptEnabled domStorageEnabled allowsFullscreenVideo source={{ uri: 'https://www.youtube.com/embed/' + playing.id + '?autoplay=1&playsinline=0' }} />
          <Text style={{ color: '#FFF', padding: 12 }}>{playing.title}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
          <View style={s.tabs}>
            <View style={{ flex: 1 }}><Text style={{ color: '#EF4444', fontWeight: '900', fontSize: 17 }}>▶ YouTube • PocketTube</Text><Text style={{ color: theme.textDim, fontSize: 12, marginTop: 4 }}>{channels.length} inscrições importadas</Text></View>
            <TouchableOpacity onPress={importCsv} disabled={importing} style={[s.action, { backgroundColor: theme.accent }]}><Text style={s.actionText}>{importing ? 'Importando…' : '＋ Importar CSV'}</Text></TouchableOpacity>
          </View>
          <TouchableOpacity onPress={loadFeed} disabled={loading} style={[s.feedBtn, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}><Text style={{ color: theme.text, fontWeight: '800' }}>{loading ? '⏳ Carregando inscrições…' : '↻ Atualizar feed das inscrições'}</Text></TouchableOpacity>
          <TextInput value={search} onChangeText={setSearch} placeholder="Buscar canal..." placeholderTextColor={theme.textDim} style={[s.search, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 10 }}>
            {FOLDERS.map(f => <TouchableOpacity key={f} onPress={() => setFolder(f)} style={[s.chip, { backgroundColor: folder === f ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: folder === f ? '#FFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{f}</Text></TouchableOpacity>)}
          </ScrollView>
          {videos.length > 0 && <Text style={{ color: theme.text, fontWeight: '900', fontSize: 16, marginVertical: 8 }}>Novos vídeos</Text>}
          {videos.map(v => <TouchableOpacity key={v.id} onPress={() => setPlaying(v)} style={[s.video, { backgroundColor: theme.surface, borderColor: theme.border }]}><Text style={{ color: theme.text, fontWeight: '800' }}>{v.title}</Text><Text style={{ color: theme.textDim, fontSize: 12, marginTop: 4 }}>{v.channel} • {v.published.slice(0, 10)}</Text></TouchableOpacity>)}
          <Text style={{ color: theme.text, fontWeight: '900', fontSize: 16, marginTop: 12, marginBottom: 8 }}>Canais • {visibleChannels.length}</Text>
          {visibleChannels.map(c => <View key={c.id} style={[s.channel, { backgroundColor: theme.surface, borderColor: theme.border }]}><View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '800' }} numberOfLines={1}>{c.title}</Text><Text style={{ color: theme.textDim, fontSize: 11 }}>{c.id}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, paddingTop: 7 }}>{FOLDERS.slice(2).map(f => <TouchableOpacity key={f} onPress={() => moveFolder(c.id, f)} style={[s.miniChip, { backgroundColor: c.folder === f ? theme.accent : theme.surfaceAlt }]}><Text style={{ color: c.folder === f ? '#FFF' : theme.text, fontSize: 10 }}>{f}</Text></TouchableOpacity>)}</ScrollView></View><TouchableOpacity onPress={() => toggleFavorite(c.id)} style={{ padding: 8 }}><Text style={{ color: '#F59E0B', fontSize: 20 }}>{c.favorite ? '★' : '☆'}</Text></TouchableOpacity></View>)}
          {!channels.length && <Text style={{ color: theme.textDim, textAlign: 'center', padding: 24 }}>Importe o arquivo subscriptions.csv do Google Takeout para começar.</Text>}
        </ScrollView>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1 }, header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderBottomWidth: 1 },
  tabs: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 10 }, action: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }, actionText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  feedBtn: { padding: 13, borderWidth: 1, borderRadius: 12, alignItems: 'center' }, search: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  chip: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 }, video: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }, channel: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 }, miniChip: { borderRadius: 12, paddingHorizontal: 7, paddingVertical: 5 },
});
