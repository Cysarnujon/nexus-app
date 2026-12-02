import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getUnifiedEditorVault, saveUnifiedEditorVault } from '../database/db';
import {
  parseUnifiedEditorVault,
  serializeUnifiedEditorVault,
  type UnifiedEditorNote,
} from '../editor/native/documentModel';

type EditorTabId =
  | 'texto' | 'blocos' | 'inserir' | 'conexoes'
  | 'pagina' | 'referencias' | 'revisao';

type ToolGroup = { title: string; actions: string[] };
type EditorTab = { id: EditorTabId; label: string; groups: ToolGroup[] };

const TABS: EditorTab[] = [
  { id: 'texto', label: 'Texto', groups: [
    { title: 'Área de Transferência', actions: ['Copiar', 'Recortar', 'Colar', 'Selecionar tudo'] },
    { title: 'Fonte e tamanho', actions: ['Família de fonte', 'Tamanho exato', 'Aumentar', 'Diminuir'] },
    { title: 'Texto+', actions: ['Negrito', 'Itálico', 'Sublinhado', 'Tachado', 'Sobrescrito', 'Subscrito'] },
    { title: 'Cores', actions: ['Cor do texto', 'Fundo do bloco', 'Marca-texto'] },
    { title: 'Parágrafo', actions: ['Alinhar', 'Recuo', 'Espaçamento', 'Bordas'] },
    { title: 'Estilos e listas', actions: ['Normal', 'Título 1', 'Título 2', 'Citação', 'Código', 'Lista', 'Tarefa'] },
    { title: 'Assistente', actions: ['Localizar', 'Substituir', 'Resumo', 'Reescrever'] },
  ]},
  { id: 'blocos', label: 'Blocos', groups: [
    { title: 'Estruturas', actions: ['Bloco dobrável', 'Colunas', 'Layout'] },
    { title: 'Callouts', actions: ['Informação', 'Dica', 'Sucesso', 'Atenção', 'Erro', 'Nota'] },
    { title: 'Databases', actions: ['Tabela', 'Kanban', 'Calendário', 'Timeline', 'Galeria', 'Lista'] },
    { title: 'Propriedades DB', actions: ['Texto', 'Número', 'Status', 'Data', 'Checkbox', 'Tags'] },
    { title: 'Embeds', actions: ['Incorporar link', 'Incorporar mídia', 'Pré-visualização'] },
  ]},
  { id: 'inserir', label: 'Inserir', groups: [
    { title: 'Tabelas', actions: ['Nova tabela', 'Adicionar linha', 'Adicionar coluna', 'Mesclar células'] },
    { title: 'Mídia e desenho', actions: ['Imagem', 'Áudio', 'Gravação', 'Desenho', 'Vídeo'] },
    { title: 'Ilustrações', actions: ['Gráfico', 'Texto artístico', 'Formas'] },
    { title: 'Páginas', actions: ['Quebra de página', 'Nova seção'] },
    { title: 'Equações e LaTeX', actions: ['Inserir fórmula', 'Editar fórmula', 'Símbolos'] },
    { title: 'Diagramas SVG', actions: ['Diagrama Mermaid', 'Pré-visualizar diagrama'] },
  ]},
  { id: 'conexoes', label: 'Conexões', groups: [
    { title: 'Links e tags', actions: ['Link interno', 'Link externo', 'Menção', 'Tag'] },
    { title: 'Grafo e consultas', actions: ['Backlinks', 'Grafo do cofre', 'Consulta Dataview'] },
    { title: 'Propriedades YAML', actions: ['Editar metadados', 'Ver propriedades'] },
    { title: 'Modelos e notas', actions: ['Inserir modelo', 'Nota diária', 'Zettelkasten'] },
  ]},
  { id: 'pagina', label: 'Página', groups: [
    { title: 'Arquivo e exportar', actions: ['Exportar', 'Compartilhar', 'Duplicar'] },
    { title: 'Design', actions: ['Tema', 'Plano de fundo', 'Marca d’água', 'Bordas'] },
    { title: 'Layout', actions: ['Margens', 'Orientação', 'Colunas', 'Visualização'] },
  ]},
  { id: 'referencias', label: 'Referências', groups: [
    { title: 'Sumário e notas', actions: ['Sumário', 'Navegar por títulos', 'Nota de rodapé'] },
    { title: 'Citações', actions: ['Inserir citação', 'Gerenciar referências'] },
    { title: 'Mala direta', actions: ['Campos de mesclagem', 'Pré-visualização', 'Envelope'] },
  ]},
  { id: 'revisao', label: 'Revisão', groups: [
    { title: 'Alterações e voz', actions: ['Controlar alterações', 'Aceitar', 'Rejeitar', 'Leitura em voz alta'] },
    { title: 'Exibir e zoom', actions: ['Modo leitura', 'Modo fonte', 'Régua', 'Marcas', 'Zoom'] },
  ]},
];

interface NativeEditorPrototypeProps { visible: boolean; onClose: () => void }

function looksLikeRichHtml(content: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(content);
}

export default function NativeEditorPrototype({ visible, onClose }: NativeEditorPrototypeProps) {
  const [activeTabId, setActiveTabId] = useState<EditorTabId>('texto');
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [notes, setNotes] = useState<UnifiedEditorNote[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  const activeTab = useMemo(
    () => TABS.find((tab) => tab.id === activeTabId) ?? TABS[0],
    [activeTabId]
  );
  const selectedNote = useMemo(
    () => notes.find((note) => note.id === selectedId) ?? null,
    [notes, selectedId]
  );
  const selectedIsHtml = selectedNote ? looksLikeRichHtml(selectedNote.content) : false;

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    try {
      const payload = getUnifiedEditorVault();
      const loaded = payload ? parseUnifiedEditorVault(payload) : [];
      setNotes(loaded);
      const first = loaded[0] ?? null;
      setSelectedId(first?.id ?? null);
      setTitleDraft(first?.title ?? '');
      setContentDraft(first && !looksLikeRichHtml(first.content) ? first.content : '');
      setDirty(false);
      setLastSaved(null);
    } catch (error) {
      Alert.alert('Não foi possível abrir o cofre', error instanceof Error ? error.message : 'Erro desconhecido.');
      setNotes([]);
      setSelectedId(null);
    } finally {
      setLoading(false);
    }
  }, [visible]);

  const selectNote = (note: UnifiedEditorNote) => {
    if (dirty) {
      Alert.alert(
        'Alterações não salvas',
        'Salve as alterações antes de trocar de nota.',
        [{ text: 'Continuar editando', style: 'cancel' }, {
          text: 'Descartar e abrir',
          style: 'destructive',
          onPress: () => loadNote(note),
        }]
      );
      return;
    }
    loadNote(note);
  };

  const loadNote = (note: UnifiedEditorNote) => {
    setSelectedId(note.id);
    setTitleDraft(note.title);
    setContentDraft(looksLikeRichHtml(note.content) ? '' : note.content);
    setDirty(false);
  };

  const createNote = () => {
    if (dirty) {
      Alert.alert('Alterações não salvas', 'Salve ou descarte as alterações antes de criar outra nota.');
      return;
    }
    const now = Date.now();
    const note: UnifiedEditorNote = {
      id: 'native-' + now.toString(36),
      title: 'Nova nota',
      content: '',
      updatedAt: now,
      editorFormat: 'plain-text',
    };
    const next = [...notes, note];
    try {
      saveUnifiedEditorVault(serializeUnifiedEditorVault(next));
      setNotes(next);
      setSelectedId(note.id);
      setTitleDraft(note.title);
      setContentDraft('');
      setDirty(false);
      setLastSaved('Salvo agora');
    } catch (error) {
      Alert.alert('Erro ao criar nota', error instanceof Error ? error.message : 'Não foi possível salvar.');
    }
  };

  const saveCurrentNote = () => {
    if (!selectedNote) return;
    const next = notes.map((note) => {
      if (note.id !== selectedNote.id) return note;
      return {
        ...note,
        title: titleDraft.trim() || 'Sem título',
        // Existing HTML stays byte-for-byte untouched in this native first pass.
        content: selectedIsHtml ? note.content : contentDraft,
        updatedAt: Date.now(),
      };
    });
    try {
      saveUnifiedEditorVault(serializeUnifiedEditorVault(next));
      setNotes(next);
      setDirty(false);
      setLastSaved(new Date().toLocaleTimeString());
    } catch (error) {
      Alert.alert('Erro ao salvar', error instanceof Error ? error.message : 'Não foi possível salvar o documento.');
    }
  };

  const selectTab = (id: EditorTabId) => {
    setActiveTabId(id);
    setExpandedGroup(null);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>NEXUS • EDITOR NATIVO</Text>
            <Text style={styles.heading}>Editor Unificado</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>Fechar</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {TABS.map((tab) => {
            const selected = tab.id === activeTabId;
            return (
              <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected }}
                onPress={() => selectTab(tab.id)} style={[styles.tab, selected && styles.tabSelected]}>
                <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groups}>
          {activeTab.groups.map((group) => {
            const selected = expandedGroup === group.title;
            return (
              <Pressable key={group.title} onPress={() => setExpandedGroup(selected ? null : group.title)}
                style={[styles.groupChip, selected && styles.groupChipSelected]}>
                <Text style={[styles.groupChipText, selected && styles.groupChipTextSelected]}>{group.title}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {expandedGroup ? (
          <View style={styles.actionPanel}>
            <Text style={styles.panelTitle}>{expandedGroup}</Text>
            <View style={styles.actionGrid}>
              {activeTab.groups.find((group) => group.title === expandedGroup)?.actions.map((action) => (
                <View key={action} style={styles.actionItem}>
                  <Text style={styles.actionItemText}>{action}</Text>
                  <Text style={styles.actionStatus}>Recurso ainda não implementado</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.workspace}>
          <View style={styles.noteSidebar}>
            <View style={styles.sidebarHeader}>
              <Text style={styles.sidebarTitle}>Notas</Text>
              <Pressable onPress={createNote} style={styles.newButton}>
                <Text style={styles.newButtonText}>+ Nova</Text>
              </Pressable>
            </View>
            {loading ? <ActivityIndicator style={{ marginTop: 20 }} /> : (
              <ScrollView keyboardShouldPersistTaps="handled">
                {notes.map((note) => (
                  <Pressable key={note.id} onPress={() => selectNote(note)}
                    style={[styles.noteItem, note.id === selectedId && styles.noteItemSelected]}>
                    <Text numberOfLines={1} style={styles.noteItemTitle}>{note.title || 'Sem título'}</Text>
                    <Text numberOfLines={1} style={styles.noteItemMeta}>
                      {looksLikeRichHtml(note.content) ? 'HTML existente' : 'Texto'}
                    </Text>
                  </Pressable>
                ))}
                {notes.length === 0 ? <Text style={styles.noNotes}>Seu cofre está vazio. Crie uma nota.</Text> : null}
              </ScrollView>
            )}
          </View>

          <View style={styles.document}>
            {selectedNote ? (
              <>
                <View style={styles.documentHeader}>
                  <TextInput value={titleDraft} onChangeText={(value) => { setTitleDraft(value); setDirty(true); }}
                    placeholder="Título da nota" placeholderTextColor="#94A3B8" style={styles.titleInput} />
                  <View style={styles.saveRow}>
                    <Text style={styles.documentHint}>{dirty ? 'Alterações pendentes' : lastSaved ? 'Salvo: ' + lastSaved : 'Documento carregado'}</Text>
                    <Pressable onPress={saveCurrentNote} disabled={!dirty}
                      style={[styles.saveButton, !dirty && styles.saveButtonDisabled]}>
                      <Text style={styles.saveButtonText}>Salvar</Text>
                    </Pressable>
                  </View>
                </View>
                {selectedIsHtml ? (
                  <View style={styles.legacyNotice}>
                    <Text style={styles.legacyTitle}>Documento HTML preservado</Text>
                    <Text style={styles.legacyText}>
                      Este documento veio do editor original e contém formatação HTML. Nesta etapa,
                      o editor nativo ainda não possui um mecanismo de texto rico compatível.
                      Por segurança, o conteúdo permanece intacto e somente o título pode ser alterado.
                    </Text>
                    <Text style={styles.legacyText}>A edição visual deste documento será liberada após a implementação e os testes de paridade do motor de texto rico.</Text>
                  </View>
                ) : (
                  <TextInput
                    value={contentDraft}
                    onChangeText={(value) => { setContentDraft(value); setDirty(true); }}
                    placeholder="Comece a escrever sua nota..."
                    placeholderTextColor="#94A3B8"
                    multiline
                    textAlignVertical="top"
                    style={styles.contentInput}
                  />
                )}
              </>
            ) : (
              <View style={styles.emptyCanvas}>
                <Text style={styles.emptyIcon}>✎</Text>
                <Text style={styles.emptyTitle}>Nenhuma nota selecionada</Text>
                <Text style={styles.emptyDescription}>Crie uma nota para começar a testar a edição e o salvamento nativos.</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <View style={[styles.statusDot, dirty && styles.statusDotDirty]} />
          <Text style={styles.footerText}>
            {dirty ? 'Alterações ainda não salvas' : 'Salvamento SQLite • Conteúdo HTML legado protegido'}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6F8' },
  header: { minHeight: 72, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerText: { gap: 3 },
  eyebrow: { color: '#64748B', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  heading: { color: '#111827', fontSize: 19, fontWeight: '800' },
  closeButton: { borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#EEF2F7' },
  closeText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  tabs: { paddingHorizontal: 10, paddingVertical: 10, gap: 7 },
  tab: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: '#E9EDF2' },
  tabSelected: { backgroundColor: '#172554' },
  tabText: { color: '#475569', fontSize: 13, fontWeight: '700' },
  tabTextSelected: { color: '#FFFFFF' },
  groups: { paddingHorizontal: 12, paddingBottom: 11, gap: 7 },
  groupChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#D7DDE5', backgroundColor: '#FFFFFF' },
  groupChipSelected: { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' },
  groupChipText: { color: '#475569', fontSize: 11, fontWeight: '600' },
  groupChipTextSelected: { color: '#1D4ED8' },
  actionPanel: { marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', maxHeight: 150 },
  panelTitle: { color: '#0F172A', fontSize: 13, fontWeight: '800', marginBottom: 8 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actionItem: { minWidth: '46%', flexGrow: 1, padding: 8, borderRadius: 9, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  actionItemText: { color: '#1E293B', fontSize: 11, fontWeight: '700' },
  actionStatus: { color: '#94A3B8', fontSize: 9, marginTop: 3 },
  workspace: { flex: 1, flexDirection: 'row', margin: 10, borderRadius: 13, backgroundColor: '#FFFFFF', overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0' },
  noteSidebar: { width: 116, borderRightWidth: 1, borderRightColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  sidebarHeader: { padding: 9, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sidebarTitle: { color: '#0F172A', fontSize: 12, fontWeight: '800' },
  newButton: { backgroundColor: '#172554', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 6 },
  newButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  noteItem: { paddingHorizontal: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E9EDF2' },
  noteItemSelected: { backgroundColor: '#DBEAFE' },
  noteItemTitle: { color: '#1E293B', fontSize: 11, fontWeight: '700' },
  noteItemMeta: { color: '#64748B', fontSize: 9, marginTop: 3 },
  noNotes: { color: '#64748B', fontSize: 10, lineHeight: 15, padding: 9 },
  document: { flex: 1, minWidth: 0, backgroundColor: '#FFFFFF' },
  documentHeader: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#EEF2F6' },
  titleInput: { color: '#0F172A', fontSize: 18, fontWeight: '800', padding: 0 },
  saveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  documentHint: { color: '#94A3B8', fontSize: 10, flex: 1 },
  saveButton: { backgroundColor: '#172554', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 7 },
  saveButtonDisabled: { opacity: 0.35 },
  saveButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  contentInput: { flex: 1, padding: 14, color: '#1E293B', fontSize: 15, lineHeight: 23, minHeight: 180 },
  legacyNotice: { margin: 12, padding: 12, borderRadius: 10, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA' },
  legacyTitle: { color: '#9A3412', fontSize: 13, fontWeight: '800', marginBottom: 7 },
  legacyText: { color: '#7C2D12', fontSize: 11, lineHeight: 17, marginBottom: 7 },
  emptyCanvas: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  emptyIcon: { color: '#94A3B8', fontSize: 34, marginBottom: 8 },
  emptyTitle: { color: '#1E293B', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyDescription: { color: '#64748B', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  footer: { minHeight: 38, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#16A34A' },
  statusDotDirty: { backgroundColor: '#D97706' },
  footerText: { color: '#64748B', fontSize: 10 },
});
