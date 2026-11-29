import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { getAppMeta, setAppMeta } from '../database/db';
import { VideoView, useVideoPlayer } from 'expo-video';

type MediaTheme = { bg: string; surface: string; surfaceAlt: string; text: string; textDim: string; border: string; accent: string; textMuted?: string };
type Channel = { id: string; name: string; url: string; logo: string; group: string; tvgId: string };
type Programme = { title: string; start: number; stop: number; description: string };
type Source = { label: string; url: string; content?: string };
const SOURCES: Source[] = [
  { label: 'Brasil', url: 'https://iptv-org.github.io/iptv/countries/br.m3u' },
  { label: 'Mundo', url: 'https://iptv-org.github.io/iptv/index.country.m3u' },
  { label: 'Notícias', url: 'https://iptv-org.github.io/iptv/categories/news.m3u' },
  { label: 'Esportes', url: 'https://iptv-org.github.io/iptv/categories/sports.m3u' },
  { label: 'Infantil', url: 'https://iptv-org.github.io/iptv/categories/kids.m3u' },
  { label: 'Documentários', url: 'https://iptv-org.github.io/iptv/categories/documentary.m3u' },
  { label: 'Música', url: 'https://iptv-org.github.io/iptv/categories/music.m3u' },
];
const DEFAULT_EPG = 'https://iptv-org.github.io/epg/guides/br/mi.tv.epg.xml';
const CUSTOM_SOURCES_KEY = 'nexus_live_tv_custom_m3u_v1';
const attr = (line: string, key: string) => {
  const m = line.match(new RegExp(key + '="([^"]*)"'));
  return m?.[1] || '';
};
function parseM3U(raw: string): Channel[] {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  const found: Channel[] = [];
  let info = '';
  for (const line of lines) {
    if (line.startsWith('#EXTINF')) info = line;
    else if (info && line.trim() && !line.startsWith('#')) {
      const comma = info.indexOf(',');
      const name = comma >= 0 ? info.slice(comma + 1).trim() : attr(info, 'tvg-name') || 'Canal';
      const url = line.trim();
      if (/^https?:\/\//i.test(url)) found.push({
        id: String(found.length) + '-' + name,
        name, url, logo: attr(info, 'tvg-logo'), group: attr(info, 'group-title') || 'Outros', tvgId: attr(info, 'tvg-id'),
      });
      info = '';
    }
  }
  return found;
}
function parseXmltv(xml: string, tvgId: string): Programme[] {
  if (!tvgId) return [];
  const safe = tvgId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out: Programme[] = [];
  const re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && out.length < 1500) {
    if (!new RegExp('channel="' + safe + '"').test(m[1])) continue;
    const start = m[1].match(/start="(\d{14})/);
    const stop = m[1].match(/stop="(\d{14})/);
    const title = m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() || 'Programação';
    const desc = m[2].match(/<desc[^>]*>([\s\S]*?)<\/desc>/i)?.[1]?.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() || '';
    const toTime = (v?: string) => v ? Date.UTC(+v.slice(0,4), +v.slice(4,6)-1, +v.slice(6,8), +v.slice(8,10), +v.slice(10,12), +v.slice(12,14)) : 0;
    const a = toTime(start?.[1]); const b = toTime(stop?.[1]);
    if (a && b) out.push({ title, start: a, stop: b, description: desc });
  }
  return out.sort((a,b)=>a.start-b.start);
}
function LivePlayer({ channel, theme }: { channel: Channel; theme: MediaTheme }) {
  const styles = createStyles(theme);
  const player = useVideoPlayer(channel.url, p => { p.play(); });
  return <View style={styles.player}><VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain" /></View>;
}
function clock(ms: number) { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }

export default function NexusLiveTV({ theme }: { theme: MediaTheme }) {
  const styles = createStyles(theme);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selected, setSelected] = useState<Channel | null>(null);
  const [source, setSource] = useState(SOURCES[0]);
  const [customSources, setCustomSources] = useState<Source[]>(() => { try { const raw = getAppMeta(CUSTOM_SOURCES_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; } });
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [epgUrl, setEpgUrl] = useState(DEFAULT_EPG);
  const [epgXml, setEpgXml] = useState('');
  const [epgLoading, setEpgLoading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const saveCustomSources = (items: Source[]) => { setCustomSources(items); setAppMeta(CUSTOM_SOURCES_KEY, JSON.stringify(items)); };
  const loadPlaylist = async (item: Source): Promise<boolean> => {
    setSource(item); setLoading(true); setError(''); setSelected(null);
    try {
      let text = item.content || '';
      if (!item.content) {
        const response = await fetch(item.url);
        if (!response.ok) throw new Error('Servidor respondeu ' + response.status);
        text = await response.text();
      }
      const parsed = parseM3U(text);
      if (!parsed.length) throw new Error('A lista não retornou canais em formato M3U.');
      setChannels(parsed);
      return true;
    } catch (e) { setChannels([]); setError('Não foi possível carregar esta lista. Verifique o endereço, a conexão ou o formato M3U.'); return false; }
    finally { setLoading(false); }
  };
  const addPlaylistUrl = async () => {
    const url = playlistUrl.trim();
    if (!(url.startsWith('http://') || url.startsWith('https://'))) { Alert.alert('Endereço inválido', 'Cole um endereço HTTP ou HTTPS de uma lista M3U.'); return; }
    const item = { label: 'Minha lista ' + (customSources.length + 1), url };
    const loaded = await loadPlaylist(item);
    if (loaded) {
      const exists = customSources.some(saved => saved.url === url);
      if (!exists) saveCustomSources([...customSources, item]);
      setPlaylistUrl('');
    }
  };
  const importM3UFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['audio/x-mpegurl', 'application/vnd.apple.mpegurl', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const raw = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      const parsed = parseM3U(raw);
      if (!parsed.length) { Alert.alert('Lista inválida', 'Não encontrei canais. Verifique se o arquivo é uma lista M3U válida.'); return; }
      const item: Source = { label: asset.name.replace(/\\.m3u8?$/i, '') || 'Lista importada', url: 'arquivo:' + asset.name, content: raw };
      const merged = [...customSources.filter(saved => saved.url !== item.url), item];
      saveCustomSources(merged);
      setChannels(parsed);
      setSelected(null);
      setSource(item);
      Alert.alert('Lista importada', parsed.length + ' canais carregados e lista salva no Nexus.');
    } catch (e) { Alert.alert('Erro ao importar', 'Não consegui abrir o arquivo M3U. ' + String(e)); }
  };
  const loadEpg = async () => {
    setEpgLoading(true);
    try {
      const response = await fetch(epgUrl.trim());
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const xml = await response.text();
      setEpgXml(xml);
      Alert.alert('Guia atualizado', 'Dados de programação carregados. A grade depende da correspondência tvg-id de cada canal.');
    } catch { Alert.alert('Não foi possível carregar o guia', 'Confira o endereço XMLTV ou tente novamente.'); }
    finally { setEpgLoading(false); }
  };
  useEffect(() => { loadPlaylist(SOURCES[0]); }, []);
  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return channels.filter(c => !q || (c.name + ' ' + c.group).toLocaleLowerCase('pt-BR').includes(q));
  }, [channels, search]);
  const programmes = useMemo(() => selected ? parseXmltv(epgXml, selected.tvgId) : [], [epgXml, selected]);
  const now = Date.now();
  const current = programmes.find(p => p.start <= now && p.stop > now);
  const next = programmes.filter(p => p.start > now).slice(0, 5);
  return <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
    <Text style={styles.kicker}>NEXUS MEDIA • TRANSMISSÃO AO VIVO</Text>
    <Text style={styles.title}>TV ao Vivo</Text>
    <Text style={styles.sub}>Canais públicos da comunidade IPTV-org. A disponibilidade pode variar por emissora, região e horário.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
      {[...SOURCES, ...customSources].map((s, index) => <TouchableOpacity key={s.url + index} onPress={() => loadPlaylist(s)} style={[styles.sourceChip, source.url === s.url && styles.sourceActive]}><Text style={[styles.sourceText, source.url === s.url && { color: '#FFF' }]}>{s.label}</Text></TouchableOpacity>)}
    </ScrollView>
    <View style={styles.epgCard}>
      <Text style={styles.section}>ADICIONAR MINHA LISTA M3U</Text>
      <Text style={styles.sub}>Cole o link direto da sua lista M3U/M3U8 ou importe um arquivo salvo no aparelho.</Text>
      <TextInput value={playlistUrl} onChangeText={setPlaylistUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://servidor.com/lista.m3u" placeholderTextColor="#8C8498" style={styles.input}/>
      <TouchableOpacity onPress={addPlaylistUrl} style={styles.guideButton}><Text style={styles.guideButtonText}>Carregar lista pelo link</Text></TouchableOpacity>
      <TouchableOpacity onPress={importM3UFile} style={[styles.guideButton,{backgroundColor:theme.surfaceAlt,borderWidth:1,borderColor:theme.border}]}><Text style={[styles.guideButtonText,{color:theme.text}]}>Importar arquivo M3U / M3U8</Text></TouchableOpacity>
    </View>
    <View style={styles.sourceInfo}><Text style={styles.sourceLabel}>LISTA ATIVA</Text><Text style={styles.sourceName}>{source.label} • {channels.length} canais carregados</Text><Text style={styles.sourceUrl}>{source.url}</Text></View>
    {loading ? <View style={styles.loading}><ActivityIndicator color={theme.accent}/><Text style={styles.sub}>Carregando canais…</Text></View> : null}
    {!!error && <Text style={styles.error}>{error}</Text>}
    {selected ? <View style={styles.nowPlaying}>
      <View style={styles.rowBetween}><Text style={styles.section}>REPRODUZINDO</Text><TouchableOpacity onPress={() => setSelected(null)}><Text style={styles.link}>Fechar player ✕</Text></TouchableOpacity></View>
      <Text style={styles.channelTitle}>{selected.name}</Text><LivePlayer channel={selected} theme={theme}/>
      <TouchableOpacity onPress={() => setGuideOpen(v=>!v)} style={styles.guideButton}><Text style={styles.guideButtonText}>▦ {guideOpen ? 'Ocultar guia de programação' : 'Abrir guia de programação'}</Text></TouchableOpacity>
      {guideOpen ? <View style={styles.guideBox}>
        <Text style={styles.section}>AGORA</Text>
        {current ? <><Text style={styles.programTitle}>{current.title}</Text><Text style={styles.programTime}>{clock(current.start)} – {clock(current.stop)}</Text>{!!current.description && <Text style={styles.programDesc}>{current.description}</Text>}</> : <Text style={styles.sub}>Sem programa atual encontrado para este canal.</Text>}
        <Text style={[styles.section,{marginTop:14}]}>A SEGUIR</Text>
        {next.length ? next.map((p,i)=><View key={String(p.start)+i} style={styles.programRow}><Text style={styles.programTime}>{clock(p.start)}</Text><Text style={styles.programTitle}>{p.title}</Text></View>) : <Text style={styles.sub}>Sem próximos programas disponíveis.</Text>}
      </View> : null}
    </View> : null}
    <View style={styles.epgCard}>
      <View style={styles.rowBetween}><Text style={styles.section}>GUIA DE PROGRAMAÇÃO (XMLTV)</Text><Text style={styles.epgTag}>EPG</Text></View>
      <Text style={styles.sub}>Carregue um guia compatível para mostrar o programa atual e os próximos. A ligação é feita pelo código tvg-id.</Text>
      <TextInput value={epgUrl} onChangeText={setEpgUrl} autoCapitalize="none" placeholder="URL do guia XMLTV" placeholderTextColor="#8C8498" style={styles.input}/>
      <TouchableOpacity onPress={loadEpg} style={styles.guideButton} disabled={epgLoading}><Text style={styles.guideButtonText}>{epgLoading ? 'Carregando guia…' : 'Atualizar guia de programação'}</Text></TouchableOpacity>
    </View>
    <TextInput value={search} onChangeText={setSearch} placeholder="Buscar canal ou categoria…" placeholderTextColor="#8C8498" style={styles.input}/>
    <View style={styles.rowBetween}><Text style={styles.section}>CANAIS</Text><Text style={styles.count}>{visible.length} resultados</Text></View>
    {visible.slice(0, 350).map(c=><TouchableOpacity key={c.id} onPress={()=>setSelected(c)} style={styles.channelRow}>
      <View style={styles.channelIcon}><Text style={{fontSize:18}}>📺</Text></View><View style={{flex:1}}><Text style={styles.channelName}>{c.name}</Text><Text style={styles.channelGroup}>{c.group}</Text></View><Text style={styles.play}>▶</Text>
    </TouchableOpacity>)}
    {visible.length > 350 ? <Text style={styles.sub}>Exibindo os primeiros 350 canais. Use a busca para localizar os demais.</Text> : null}
    <Text style={styles.foot}>Listas comunitárias podem conter links temporariamente indisponíveis. O Nexus não hospeda os canais. Use apenas transmissões autorizadas pelas emissoras.</Text>
  </ScrollView>;
}
const createStyles = (theme: MediaTheme) => StyleSheet.create({
 root:{flex:1}, kicker:{color:theme.accent,fontSize:9,fontWeight:'900',letterSpacing:1.2,marginBottom:7}, title:{color:theme.text,fontSize:25,fontWeight:'900'}, sub:{color:theme.textDim,fontSize:11,lineHeight:17,marginTop:6,marginBottom:10}, sourceChip:{backgroundColor:theme.surfaceAlt,borderRadius:18,paddingHorizontal:13,paddingVertical:9,marginRight:7,borderWidth:1,borderColor:theme.border},sourceActive:{backgroundColor:'#F3F4F6',borderColor:'#D1D5DB'},sourceText:{color:theme.textMuted,fontSize:11,fontWeight:'800'},sourceInfo:{backgroundColor:theme.surface,borderRadius:13,borderWidth:1,borderColor:theme.border,padding:12,marginBottom:12},sourceLabel:{color:theme.textDim,fontSize:8,fontWeight:'900',letterSpacing:1},sourceName:{color:theme.text,fontSize:13,fontWeight:'900',marginTop:4},sourceUrl:{color:theme.accent,fontSize:9,marginTop:5},loading:{alignItems:'center',padding:20,gap:8},error:{color:'#FCA5A5',fontSize:11,marginBottom:12},nowPlaying:{backgroundColor:theme.surfaceAlt,borderRadius:15,borderWidth:1,borderColor:theme.border,padding:12,marginBottom:14},rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},section:{color:theme.textMuted,fontSize:9,fontWeight:'900',letterSpacing:1.2,marginBottom:8},link:{color:theme.accent,fontSize:10,fontWeight:'800'},channelTitle:{color:theme.text,fontSize:16,fontWeight:'900',marginBottom:10},player:{width:'100%',height:210,backgroundColor:'#000',borderRadius:10,overflow:'hidden'},guideButton:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#D1D5DB',borderRadius:10,padding:11,alignItems:'center',marginTop:10},guideButtonText:{color:'#111827',fontSize:11,fontWeight:'900'},guideBox:{backgroundColor:theme.bg,borderRadius:10,padding:12,marginTop:10},programTitle:{color:theme.text,fontSize:12,fontWeight:'800'},programTime:{color:theme.accent,fontSize:10,marginTop:3},programDesc:{color:theme.textDim,fontSize:10,lineHeight:15,marginTop:5},programRow:{flexDirection:'row',gap:10,paddingVertical:8,borderBottomWidth:1,borderBottomColor:theme.border},epgCard:{backgroundColor:theme.surface,borderRadius:14,borderWidth:1,borderColor:theme.border,padding:12,marginBottom:14},epgTag:{color:theme.accent,fontSize:9,fontWeight:'900'},input:{color:theme.text,backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:11,paddingHorizontal:12,paddingVertical:11,fontSize:12,marginBottom:12},count:{color:theme.textDim,fontSize:9},channelRow:{flexDirection:'row',alignItems:'center',backgroundColor:theme.surfaceAlt,borderWidth:1,borderColor:theme.border,borderRadius:11,padding:10,marginBottom:7},channelIcon:{width:36,height:36,borderRadius:10,backgroundColor:theme.surfaceAlt,alignItems:'center',justifyContent:'center',marginRight:10},channelName:{color:theme.text,fontSize:12,fontWeight:'800'},channelGroup:{color:theme.textDim,fontSize:9,marginTop:3},play:{color:theme.accent,fontSize:14,paddingHorizontal:8},foot:{color:theme.textDim,fontSize:9,lineHeight:15,marginTop:14}
});
