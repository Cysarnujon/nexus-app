import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getAppMeta, setAppMeta } from '../database/db';
import NexusWatchTracker from './NexusWatchTracker';
import NexusLiveTV from './NexusLiveTV';
import NexusUniversalSearch from './NexusUniversalSearch';
import NexusPocketTube from './NexusPocketTube';

type MediaTheme = { bg: string; surface: string; surfaceAlt: string; text: string; textDim: string; border: string; accent: string; textMuted?: string };
type Props = { theme: MediaTheme; onBackHome: () => void };
type MediaItem = { id: string; title: string; category: string; description: string; url: string; createdAt: number };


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
  const [section, setSection] = useState<'home' | 'search' | 'addons' | 'library' | 'journey' | 'live' | 'youtube'>('home');
  const [openJellyfinConfig, setOpenJellyfinConfig] = useState(false);
  const jellyfinConnected = (() => { try { const raw = getAppMeta('nexus_jellyfin_config'); const value = raw ? JSON.parse(raw) : null; return !!(value?.url && value?.userId && value?.token); } catch { return false; } })();
  const styles = createStyles(theme);
  const palette = { ...theme, textDim: theme.textDim || theme.textMuted || '#64748B', hero: theme.surfaceAlt, nav: theme.surface };
  const [query, setQuery] = useState('');
  const [library, setLibrary] = useState<MediaItem[]>(readLibrary);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Filmes');
  const [newDescription, setNewDescription] = useState('');
  const [newUrl, setNewUrl] = useState('');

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
    <TouchableOpacity onPress={() => setSection(key)} style={[styles.navItem, { backgroundColor: section === key ? palette.surfaceAlt : palette.surface }]}>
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

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <View style={[styles.header, { backgroundColor: palette.bg, borderBottomColor: palette.border }]}>
        <TouchableOpacity onPress={onBackHome} style={styles.back}><Text style={[styles.backText, { color: palette.accent }]}>‹  Nexus</Text></TouchableOpacity>
        <View style={{ flex: 1 }}><Text style={[styles.brand, { color: palette.text }]}>NEXUS <Text style={{ color: palette.accent }}>MEDIA</Text></Text><Text style={[styles.tagline, { color: palette.textDim }]}>SEU UNIVERSO DE ENTRETENIMENTO</Text></View>

      </View>
      <View style={[styles.content, { backgroundColor: palette.bg }]}>
        {section === 'home' && <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
          <View style={[styles.hero, { backgroundColor: palette.hero, borderColor: palette.border }]}>
            <Text style={[styles.eyebrow, { color: palette.accent }]}>BEM-VINDO AO SEU CENTRO MULTIMÍDIA</Text>
            <Text style={[styles.heroTitle, { color: palette.text }]}>Tudo o que você gosta. Em um só lugar.</Text>
            <Text style={[styles.heroCopy, { color: palette.textDim }]}>Catálogos, bibliotecas pessoais, canais, música e suas fontes favoritas.</Text>
            <TouchableOpacity onPress={() => setSection('search')} style={styles.searchButton}><Text style={styles.searchButtonText}>⌕  Buscar no Nexus Media</Text></TouchableOpacity>
          </View>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>EXPLORAR</Text><Text style={styles.sectionMeta}>CATEGORIAS</Text></View>
          <View style={styles.grid}>{categories.map(item => <TouchableOpacity key={item.title} onPress={() => { if (item.title === 'TV ao vivo') setSection('live'); else { setQuery(item.title); setSection('search'); } }} style={[styles.category, { backgroundColor: palette.surface, borderColor: palette.border }]}><Text style={styles.categoryIcon}>{item.icon}</Text><Text style={[styles.categoryTitle, { color: palette.text }]}>{item.title}</Text><Text style={[styles.categorySub, { color: palette.textDim }]}>{item.subtitle}</Text></TouchableOpacity>)}</View>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>SUAS CONEXÕES</Text></View>
          <TouchableOpacity onPress={() => setSection('addons')} style={[styles.connection, { backgroundColor: palette.surface, borderColor: palette.border }]}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>🧩</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>Central de add-ons Kodi</Text><Text style={styles.connectionSub}>Compatibilidade e gerenciamento de extensões</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => { setOpenJellyfinConfig(true); setSection('search'); }} style={[styles.connection, { backgroundColor: palette.surface, borderColor: palette.border }]}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>🖥️</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>Servidor Jellyfin</Text><Text style={styles.connectionSub}>{jellyfinConnected ? 'Conectado • Gerenciar servidor e acesso' : 'Conectar endereço, usuário e senha do servidor'}</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setSection('library')} style={styles.connection}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>🗂️</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>Minha biblioteca</Text><Text style={styles.connectionSub}>{library.length} itens salvos neste aparelho</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setSection('live')} style={styles.connection}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>📡</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>TV ao Vivo</Text><Text style={styles.connectionSub}>Listas M3U públicas e guia de programação</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setSection('journey')} style={styles.connection}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>🎯</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>Minha Jornada</Text><Text style={styles.connectionSub}>Watchlist, progresso de episódios e avaliações</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setSection('youtube')} style={styles.connection}><View style={styles.connectionIcon}><Text style={{ fontSize: 22 }}>▶️</Text></View><View style={{ flex: 1 }}><Text style={styles.connectionTitle}>YouTube PocketTube</Text><Text style={styles.connectionSub}>Importe e organize suas inscrições do YouTube</Text></View><Text style={styles.chevron}>›</Text></TouchableOpacity>
          <Text style={styles.footnote}>Sua biblioteca fica salva localmente no banco do Nexus. Integrações externas serão adicionadas em etapas.</Text>
        </ScrollView>}

        {section === 'search' && <NexusUniversalSearch theme={theme} openConfigOnMount={openJellyfinConfig} />}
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
        {section === 'live' && <NexusLiveTV theme={theme} />}
        {section === 'youtube' && <NexusPocketTube theme={theme} />}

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
  root: { flex: 1 }, header: { minHeight: 68, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.border },
  back: { paddingRight: 12, paddingVertical: 8 }, backText: { color: theme.accent, fontSize: 14, fontWeight: '700' }, brand: { color: theme.text, fontSize: 19, fontWeight: '900', letterSpacing: 1.5 }, tagline: { color: theme.textDim, fontSize: 8, letterSpacing: 1.4, marginTop: 3 }, status: { color: theme.accent, fontSize: 12 },
  content: { flex: 1, paddingHorizontal: 16, paddingTop: 18 }, hero: { padding: 20, borderRadius: 20, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, marginBottom: 24 }, eyebrow: { color: theme.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 }, heroTitle: { color: theme.text, fontSize: 25, lineHeight: 31, fontWeight: '900', marginTop: 12 }, heroCopy: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: 9 }, searchButton: { marginTop: 14, backgroundColor: theme.accent, padding: 13, borderRadius: 12, alignItems: 'center' }, searchButtonText: { color: theme.text, fontSize: 13, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 8 }, sectionTitle: { color: theme.textMuted, fontSize: 10, fontWeight: '900', letterSpacing: 1.3, marginBottom: 10 }, sectionMeta: { color: theme.textDim, fontSize: 9, letterSpacing: 1 }, grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 22 }, category: { width: '48.5%', backgroundColor: theme.surfaceAlt, borderColor: theme.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, minHeight: 108 }, categoryIcon: { fontSize: 22, marginBottom: 8 }, categoryTitle: { color: theme.text, fontSize: 14, fontWeight: '800' }, categorySub: { color: theme.textDim, fontSize: 10, marginTop: 4 },
  connection: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 13, padding: 13, marginBottom: 9 }, connectionIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 }, connectionTitle: { color: theme.text, fontSize: 13, fontWeight: '800' }, connectionSub: { color: theme.textDim, fontSize: 10, marginTop: 4 }, chevron: { color: theme.accent, fontSize: 24, paddingHorizontal: 5 }, footnote: { color: theme.textDim, fontSize: 10, lineHeight: 16, marginTop: 12, marginBottom: 12 },
  pageTitle: { color: theme.text, fontSize: 24, fontWeight: '900', marginBottom: 7 }, pageCopy: { color: theme.textDim, fontSize: 12, lineHeight: 18, marginBottom: 18 }, input: { color: theme.text, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, fontSize: 14 }, filterPill: { alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8, marginTop: 12 }, filterText: { color: theme.accent, fontSize: 10, fontWeight: '700' },
  emptyState: { marginTop: 24, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 24, alignItems: 'center', backgroundColor: theme.surfaceAlt }, emptyTitle: { color: theme.text, fontSize: 16, fontWeight: '800', marginTop: 10 }, emptyCopy: { color: theme.textDim, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 7 }, infoCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 18, marginBottom: 22 }, infoIcon: { fontSize: 30, marginBottom: 10 }, infoTitle: { color: theme.text, fontSize: 17, fontWeight: '900', marginBottom: 8 }, infoCopy: { color: theme.textDim, fontSize: 12, lineHeight: 19 }, coming: { alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7, marginTop: 15 }, comingText: { color: theme.accent, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 }, featureRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border }, featureText: { color: theme.textMuted, fontSize: 12 },
  bottomNav: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 9, paddingBottom: 10, backgroundColor: theme.bg, borderTopWidth: 1, borderTopColor: theme.border }, navItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 7, borderRadius: 11 }, navIcon: { color: theme.accent, fontSize: 16 }, navText: { fontSize: 8, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  formCard: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 14, marginBottom: 22 }, formTitle: { color: theme.text, fontSize: 15, fontWeight: '900', marginBottom: 12 }, fieldLabel: { color: theme.textDim, fontSize: 9, fontWeight: '900', letterSpacing: 1, marginTop: 14, marginBottom: 8 }, categoryChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, choice: { borderWidth: 1, borderColor: theme.border, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: theme.surfaceAlt }, choiceActive: { backgroundColor: theme.accent, borderColor: theme.accent }, choiceText: { color: theme.textMuted, fontSize: 10, fontWeight: '700' }, mediaCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 13, padding: 12, marginBottom: 9 }, mediaIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 }, urlText: { color: theme.accent, fontSize: 9, marginTop: 4 }, remove: { color: theme.accent, fontSize: 18, padding: 8 },
});
