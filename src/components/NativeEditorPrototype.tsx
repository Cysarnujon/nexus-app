import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type EditorTabId =
  | 'texto'
  | 'blocos'
  | 'inserir'
  | 'conexoes'
  | 'pagina'
  | 'referencias'
  | 'revisao';

type ToolGroup = {
  title: string;
  actions: string[];
};

type EditorTab = {
  id: EditorTabId;
  label: string;
  groups: ToolGroup[];
};

const TABS: EditorTab[] = [
  {
    id: 'texto',
    label: 'Texto',
    groups: [
      { title: 'Área de Transferência', actions: ['Copiar', 'Recortar', 'Colar', 'Selecionar tudo', 'Pincel de formatação'] },
      { title: 'Fonte e tamanho', actions: ['Família de fonte', 'Tamanho exato', 'Aumentar', 'Diminuir'] },
      { title: 'Texto+', actions: ['Negrito', 'Itálico', 'Sublinhado', 'Tachado', 'Sobrescrito', 'Subscrito', 'Limpar formatação'] },
      { title: 'Cores', actions: ['Cor do texto', 'Fundo do bloco', 'Marca-texto'] },
      { title: 'Parágrafo', actions: ['Alinhar', 'Recuo', 'Espaçamento', 'Bordas'] },
      { title: 'Estilos e listas', actions: ['Normal', 'Título 1', 'Título 2', 'Citação', 'Código', 'Lista', 'Tarefa'] },
      { title: 'Assistente', actions: ['Localizar', 'Substituir', 'Resumo', 'Reescrever'] },
    ],
  },
  {
    id: 'blocos',
    label: 'Blocos',
    groups: [
      { title: 'Estruturas', actions: ['Bloco dobrável', 'Colunas', 'Layout'] },
      { title: 'Callouts', actions: ['Informação', 'Dica', 'Sucesso', 'Atenção', 'Erro', 'Nota'] },
      { title: 'Databases', actions: ['Tabela', 'Kanban', 'Calendário', 'Timeline', 'Galeria', 'Lista'] },
      { title: 'Propriedades DB', actions: ['Texto', 'Número', 'Status', 'Data', 'Checkbox', 'Tags'] },
      { title: 'Embeds', actions: ['Incorporar link', 'Incorporar mídia', 'Pré-visualização'] },
    ],
  },
  {
    id: 'inserir',
    label: 'Inserir',
    groups: [
      { title: 'Tabelas', actions: ['Nova tabela', 'Adicionar linha', 'Adicionar coluna', 'Mesclar células', 'Excluir tabela'] },
      { title: 'Mídia e desenho', actions: ['Imagem', 'Áudio', 'Gravação', 'Desenho', 'Vídeo'] },
      { title: 'Ilustrações', actions: ['Gráfico', 'Texto artístico', 'Formas'] },
      { title: 'Páginas', actions: ['Quebra de página', 'Nova seção'] },
      { title: 'Equações e LaTeX', actions: ['Inserir fórmula', 'Editar fórmula', 'Símbolos'] },
      { title: 'Diagramas SVG', actions: ['Diagrama Mermaid', 'Pré-visualizar diagrama'] },
    ],
  },
  {
    id: 'conexoes',
    label: 'Conexões',
    groups: [
      { title: 'Links e tags', actions: ['Link interno', 'Link externo', 'Menção', 'Tag'] },
      { title: 'Grafo e consultas', actions: ['Backlinks', 'Grafo do cofre', 'Consulta Dataview'] },
      { title: 'Propriedades YAML', actions: ['Editar metadados', 'Ver propriedades'] },
      { title: 'Modelos e notas', actions: ['Inserir modelo', 'Nota diária', 'Zettelkasten'] },
    ],
  },
  {
    id: 'pagina',
    label: 'Página',
    groups: [
      { title: 'Arquivo e exportar', actions: ['Exportar', 'Compartilhar', 'Duplicar'] },
      { title: 'Design', actions: ['Tema', 'Plano de fundo', 'Marca d’água', 'Bordas'] },
      { title: 'Layout', actions: ['Margens', 'Orientação', 'Colunas', 'Visualização'] },
    ],
  },
  {
    id: 'referencias',
    label: 'Referências',
    groups: [
      { title: 'Sumário e notas', actions: ['Sumário', 'Navegar por títulos', 'Nota de rodapé'] },
      { title: 'Citações', actions: ['Inserir citação', 'Gerenciar referências'] },
      { title: 'Mala direta', actions: ['Campos de mesclagem', 'Pré-visualização', 'Envelope'] },
    ],
  },
  {
    id: 'revisao',
    label: 'Revisão',
    groups: [
      { title: 'Alterações e voz', actions: ['Controlar alterações', 'Aceitar', 'Rejeitar', 'Leitura em voz alta'] },
      { title: 'Exibir e zoom', actions: ['Modo leitura', 'Modo fonte', 'Régua', 'Marcas', 'Zoom'] },
    ],
  },
];

interface NativeEditorPrototypeProps {
  visible: boolean;
  onClose: () => void;
}

export default function NativeEditorPrototype({
  visible,
  onClose,
}: NativeEditorPrototypeProps) {
  const [activeTabId, setActiveTabId] = useState<EditorTabId>('texto');
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const activeTab = useMemo(
    () => TABS.find((tab) => tab.id === activeTabId) ?? TABS[0],
    [activeTabId]
  );

  const selectTab = (id: EditorTabId) => {
    setActiveTabId(id);
    setExpandedGroup(null);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent={false}
    >
      <View style={styles.root}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>NEXUS • EDITOR NATIVO</Text>
            <Text style={styles.heading}>Editor Unificado</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar protótipo do editor nativo"
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>Fechar</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {TABS.map((tab) => {
            const selected = tab.id === activeTabId;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => selectTab(tab.id)}
                style={[styles.tab, selected && styles.tabSelected]}
              >
                <Text style={[styles.tabText, selected && styles.tabTextSelected]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.groups}
        >
          {activeTab.groups.map((group) => {
            const selected = expandedGroup === group.title;
            return (
              <Pressable
                key={group.title}
                onPress={() => setExpandedGroup(selected ? null : group.title)}
                style={[styles.groupChip, selected && styles.groupChipSelected]}
              >
                <Text style={[styles.groupChipText, selected && styles.groupChipTextSelected]}>
                  {group.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {expandedGroup ? (
          <View style={styles.actionPanel}>
            <Text style={styles.panelTitle}>{expandedGroup}</Text>
            <View style={styles.actionGrid}>
              {activeTab.groups
                .find((group) => group.title === expandedGroup)
                ?.actions.map((action) => (
                  <View key={action} style={styles.actionItem}>
                    <Text style={styles.actionItemText}>{action}</Text>
                    <Text style={styles.actionStatus}>Em desenvolvimento</Text>
                  </View>
                ))}
            </View>
          </View>
        ) : null}

        <View style={styles.document}>
          <View style={styles.documentHeader}>
            <Text style={styles.documentTitle}>Área do documento</Text>
            <Text style={styles.documentHint}>Prévia da estrutura nativa</Text>
          </View>
          <View style={styles.emptyCanvas}>
            <Text style={styles.emptyIcon}>✎</Text>
            <Text style={styles.emptyTitle}>Base do editor nativo</Text>
            <Text style={styles.emptyDescription}>
              Esta primeira etapa valida a navegação das sete abas e dos grupos de ferramentas.
              A edição de conteúdo, formatação e salvamento ainda serão implementados e testados
              antes de esta versão substituir qualquer editor existente.
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.statusDot} />
          <Text style={styles.footerText}>
            Protótipo de navegação • Nenhum documento é alterado nesta tela
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F6F8' },
  header: {
    minHeight: 72,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: { gap: 3 },
  eyebrow: { color: '#64748B', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  heading: { color: '#111827', fontSize: 19, fontWeight: '800' },
  closeButton: {
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: '#EEF2F7',
  },
  closeText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  tabs: { paddingHorizontal: 10, paddingVertical: 10, gap: 7 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#E9EDF2',
  },
  tabSelected: { backgroundColor: '#172554' },
  tabText: { color: '#475569', fontSize: 13, fontWeight: '700' },
  tabTextSelected: { color: '#FFFFFF' },
  groups: { paddingHorizontal: 12, paddingBottom: 11, gap: 7 },
  groupChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
  },
  groupChipSelected: { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' },
  groupChipText: { color: '#475569', fontSize: 11, fontWeight: '600' },
  groupChipTextSelected: { color: '#1D4ED8' },
  actionPanel: {
    marginHorizontal: 12,
    marginBottom: 10,
    padding: 12,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  panelTitle: { color: '#0F172A', fontSize: 13, fontWeight: '800', marginBottom: 9 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  actionItem: {
    minWidth: '46%',
    flexGrow: 1,
    padding: 10,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionItemText: { color: '#1E293B', fontSize: 12, fontWeight: '700' },
  actionStatus: { color: '#94A3B8', fontSize: 10, marginTop: 4 },
  document: { flex: 1, margin: 12, borderRadius: 14, backgroundColor: '#FFFFFF', overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0' },
  documentHeader: { padding: 14, borderBottomWidth: 1, borderBottomColor: '#EEF2F6' },
  documentTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  documentHint: { color: '#94A3B8', fontSize: 11, marginTop: 3 },
  emptyCanvas: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyIcon: { color: '#94A3B8', fontSize: 38, marginBottom: 10 },
  emptyTitle: { color: '#1E293B', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyDescription: { color: '#64748B', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 9, maxWidth: 320 },
  footer: {
    minHeight: 38,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#D97706' },
  footerText: { color: '#64748B', fontSize: 10 },
});
