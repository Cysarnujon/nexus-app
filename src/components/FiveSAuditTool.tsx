import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getAppMeta, setAppMeta } from '../database/db';
import { EditorTheme } from '../editor/blocks';

type Status = 0 | 1 | 2 | 3;
type AuditItem = { id: string; question: string; options: string[]; status?: Status; note?: string; action?: string };
type AuditData = { mode: string; area: string; items: AuditItem[]; updatedAt: string };

const SENSES = [
  { id: 'seiri', name: '1. Seiri', subtitle: 'Utilização', color: '#EF4444', questions: [
    'Existem materiais, objetos ou arquivos sem utilidade neste ambiente?',
    'Há itens quebrados, vencidos, duplicados ou em excesso?',
    'Os itens necessários estão separados dos desnecessários?',
  ], options: ['Descartar corretamente', 'Doar ou compartilhar', 'Vender', 'Reparar', 'Realocar para outro local', 'Manter e identificar'] },
  { id: 'seiton', name: '2. Seiton', subtitle: 'Ordenação', color: '#F59E0B', questions: [
    'Cada item possui um local definido e identificado?',
    'Os itens mais utilizados estão acessíveis e próximos do ponto de uso?',
    'É fácil encontrar e devolver cada coisa ao lugar correto?',
  ], options: ['Criar local definido', 'Etiquetar e identificar', 'Organizar por frequência de uso', 'Criar divisórias ou suportes', 'Definir padrão visual'] },
  { id: 'seiso', name: '3. Seiso', subtitle: 'Limpeza', color: '#10B981', questions: [
    'O ambiente, superfícies e equipamentos estão limpos?',
    'Existem fontes de sujeira, vazamentos ou resíduos recorrentes?',
    'Há uma rotina e responsáveis pela limpeza?',
  ], options: ['Limpar agora', 'Eliminar a fonte de sujeira', 'Criar rotina de limpeza', 'Definir responsável', 'Providenciar material adequado'] },
  { id: 'seiketsu', name: '4. Seiketsu', subtitle: 'Padronização', color: '#3B82F6', questions: [
    'Existem padrões visuais para organização e limpeza?',
    'Os padrões são conhecidos e fáceis de seguir?',
    'A condição adequada é mantida ao longo do tempo?',
  ], options: ['Criar checklist', 'Criar padrão visual/foto', 'Definir frequência', 'Documentar procedimento', 'Treinar os envolvidos'] },
  { id: 'shitsuke', name: '5. Shitsuke', subtitle: 'Disciplina', color: '#8B5CF6', questions: [
    'As pessoas seguem os padrões sem depender de cobranças constantes?',
    'As auditorias ou revisões são realizadas periodicamente?',
    'As ações combinadas são concluídas e verificadas?',
  ], options: ['Criar lembrete recorrente', 'Definir responsável', 'Agendar auditoria', 'Acompanhar plano de ação', 'Realizar orientação/treinamento'] },
];

const AREAS: Record<string, string[]> = {
  'Pessoal': ['Casa', 'Quarto', 'Cozinha', 'Banheiro', 'Sala', 'Garagem', 'Guarda-roupa', 'Documentos pessoais', 'Celular e computador', 'Finanças pessoais'],
  'Profissional': ['Escritório', 'Produção', 'Estoque / Almoxarifado', 'Ferramentas e equipamentos', 'Área de atendimento', 'Copa / Refeitório', 'Veículos', 'Documentos e arquivos'],
  'Digital': ['Arquivos do computador', 'Pastas e documentos', 'E-mail', 'Aplicativos', 'Fotos e vídeos', 'Nuvem / Backup'],
  'Outro': ['Outro ambiente'],
};

export default function FiveSAuditTool({ theme }: { theme: EditorTheme }) {
  const load = (): AuditData => {
    try {
      const raw = getAppMeta('flow_5s_audit_v1');
      if (raw) return JSON.parse(raw) as AuditData;
    } catch {}
    return { mode: 'Pessoal', area: 'Casa', items: SENSES.flatMap(s => s.questions.map((q, i) => ({ id: s.id + '-' + i, question: q }))), updatedAt: '' };
  };
  const [data, setData] = useState<AuditData>(load);
  const [sense, setSense] = useState('seiri');
  const [customArea, setCustomArea] = useState('');
  const [actionFilter, setActionFilter] = useState(false);

  const persist = (next: AuditData) => { setData(next); setAppMeta('flow_5s_audit_v1', JSON.stringify(next)); };
  const activeSense = SENSES.find(s => s.id === sense) ?? SENSES[0];
  const score = useMemo(() => {
    const rated = data.items.filter(i => i.status !== undefined);
    return rated.length ? Math.round(rated.reduce((sum, i) => sum + (i.status ?? 0), 0) / (rated.length * 3) * 100) : 0;
  }, [data.items]);
  const updateItem = (id: string, patch: Partial<AuditItem>) => persist({ ...data, items: data.items.map(i => i.id === id ? { ...i, ...patch } : i), updatedAt: new Date().toISOString() });
  const currentItems = data.items.filter(i => i.id.startsWith(activeSense.id + '-'));
  const ratedCount = data.items.filter(i => i.status !== undefined).length;
  const totalCount = data.items.length;
  const card = { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 } as const;
  const text = { color: theme.text } as const;
  const muted = { color: theme.textDim } as const;

  return <ScrollView style={{ flex: 1, padding: 14 }} keyboardShouldPersistTaps="handled">
    <View style={[card, { borderColor: '#10B981' }]}>
      <Text style={[text, { fontSize: 19, fontWeight: '900' }]}>♻ Auditoria 5S</Text>
      <Text style={[muted, { fontSize: 12, marginTop: 4 }]}>Avalie, registre oportunidades e transforme problemas em ações de melhoria.</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {Object.keys(AREAS).map(m => <TouchableOpacity key={m} onPress={() => { const nextArea = AREAS[m][0]; persist({ ...data, mode: m, area: nextArea, items: SENSES.flatMap(s => s.questions.map((q, i) => ({ id: s.id + '-' + i, question: q }))) }); }} style={{ flex: 1, padding: 8, borderRadius: 9, backgroundColor: data.mode === m ? '#10B981' : theme.bg, borderWidth: 1, borderColor: data.mode === m ? '#10B981' : theme.border }}><Text style={{ color: data.mode === m ? '#FFF' : theme.text, textAlign: 'center', fontSize: 11, fontWeight: '700' }}>{m}</Text></TouchableOpacity>)}
      </View>
      <Text style={[muted, { fontSize: 11, marginTop: 12, marginBottom: 5 }]}>AMBIENTE / LOCAL AUDITADO</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(AREAS[data.mode] ?? AREAS.Outro).map(a => <TouchableOpacity key={a} onPress={() => persist({ ...data, area: a })} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: data.area === a ? theme.accent : theme.bg, borderWidth: 1, borderColor: data.area === a ? theme.accent : theme.border }}><Text style={{ color: data.area === a ? '#FFF' : theme.text, fontSize: 11 }}>{a}</Text></TouchableOpacity>)}
      </View>
      <TextInput value={customArea} onChangeText={setCustomArea} placeholder="Ou digite outro ambiente..." placeholderTextColor={theme.textDim} style={{ marginTop: 9, borderWidth: 1, borderColor: theme.border, borderRadius: 9, padding: 9, color: theme.text, backgroundColor: theme.bg }} />
      <TouchableOpacity onPress={() => { if (!customArea.trim()) return; persist({ ...data, area: customArea.trim() }); setCustomArea(''); }} style={{ marginTop: 6, alignSelf: 'flex-start', backgroundColor: theme.surfaceAlt, padding: 8, borderRadius: 8 }}><Text style={text}>Usar ambiente digitado</Text></TouchableOpacity>
    </View>

    <View style={[card, { backgroundColor: theme.surfaceAlt }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View><Text style={[muted, { fontSize: 11, fontWeight: '800' }]}>RESULTADO DA AUDITORIA</Text><Text style={[text, { fontSize: 28, fontWeight: '900' }]}>{score}%</Text></View>
        <View style={{ alignItems: 'flex-end' }}><Text style={[text, { fontWeight: '800' }]}>{ratedCount}/{totalCount} itens avaliados</Text><Text style={muted}>{score >= 85 ? 'Ótimo resultado' : score >= 60 ? 'Em desenvolvimento' : ratedCount ? 'Precisa de melhorias' : 'Comece a avaliação'}</Text></View>
      </View>
      <View style={{ height: 9, borderRadius: 8, backgroundColor: theme.border, overflow: 'hidden', marginTop: 10 }}><View style={{ width: score + '%', height: 9, backgroundColor: score >= 85 ? '#10B981' : score >= 60 ? '#F59E0B' : '#EF4444' }} /></View>
    </View>

    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', gap: 7 }}>{SENSES.map(s => <TouchableOpacity key={s.id} onPress={() => setSense(s.id)} style={{ padding: 10, borderRadius: 10, backgroundColor: sense === s.id ? s.color : theme.surface, borderWidth: 1, borderColor: sense === s.id ? s.color : theme.border }}><Text style={{ color: sense === s.id ? '#FFF' : theme.text, fontWeight: '800', fontSize: 12 }}>{s.name}</Text><Text style={{ color: sense === s.id ? '#FFF' : theme.textDim, fontSize: 10 }}>{s.subtitle}</Text></TouchableOpacity>)}</View>
    </ScrollView>

    <View style={[card, { borderLeftWidth: 4, borderLeftColor: activeSense.color }]}>
      <Text style={[text, { fontSize: 16, fontWeight: '900' }]}>{activeSense.name} — {activeSense.subtitle}</Text>
      <Text style={[muted, { fontSize: 11, marginTop: 3 }]}>Avalie cada item: 0 = não atende, 1 = baixo, 2 = parcial, 3 = atende.</Text>
    </View>
    {currentItems.map((item, index) => <View key={item.id} style={card}>
      <Text style={[text, { fontWeight: '800', marginBottom: 9 }]}>{index + 1}. {item.question}</Text>
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {([0, 1, 2, 3] as Status[]).map(v => <TouchableOpacity key={v} onPress={() => updateItem(item.id, { status: v })} style={{ flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', backgroundColor: item.status === v ? (v === 0 ? '#EF4444' : v === 1 ? '#F97316' : v === 2 ? '#EAB308' : '#10B981') : theme.bg, borderWidth: 1, borderColor: item.status === v ? 'transparent' : theme.border }}><Text style={{ color: item.status === v ? '#FFF' : theme.text, fontWeight: '900' }}>{v}</Text></TouchableOpacity>)}
      </View>
      <TextInput value={item.note ?? ''} onChangeText={v => updateItem(item.id, { note: v })} placeholder="Observação / problema encontrado..." placeholderTextColor={theme.textDim} multiline style={{ marginTop: 9, minHeight: 48, borderWidth: 1, borderColor: theme.border, borderRadius: 8, padding: 9, color: theme.text, backgroundColor: theme.bg, textAlignVertical: 'top' }} />
      {item.status !== undefined && item.status < 3 && <>
        <Text style={[muted, { fontSize: 10, fontWeight: '800', marginTop: 10, marginBottom: 5 }]}>O QUE FAZER?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{activeSense.options.map(opt => <TouchableOpacity key={opt} onPress={() => updateItem(item.id, { action: opt })} style={{ padding: 7, borderRadius: 8, backgroundColor: item.action === opt ? activeSense.color : theme.bg, borderWidth: 1, borderColor: item.action === opt ? activeSense.color : theme.border }}><Text style={{ color: item.action === opt ? '#FFF' : theme.text, fontSize: 10 }}>{opt}</Text></TouchableOpacity>)}</View>
        <TextInput value={item.action && !activeSense.options.includes(item.action) ? item.action : ''} onChangeText={v => updateItem(item.id, { action: v })} placeholder="Descreva uma ação específica..." placeholderTextColor={theme.textDim} style={{ marginTop: 7, borderWidth: 1, borderColor: theme.border, borderRadius: 8, padding: 8, color: theme.text, backgroundColor: theme.bg }} />
      </>}
    </View>)}

    <View style={card}>
      <Text style={[text, { fontWeight: '900', fontSize: 15 }]}>📋 Plano de ação gerado</Text>
      <Text style={[muted, { fontSize: 11, marginTop: 3, marginBottom: 8 }]}>Itens abaixo de 3 pontos que já possuem ação definida.</Text>
      {data.items.filter(i => i.status !== undefined && i.status < 3).map(i => <View key={i.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }}><Text style={[text, { fontWeight: '700', fontSize: 12 }]}>{i.question}</Text><Text style={{ color: '#10B981', fontSize: 11, marginTop: 3 }}>Ação: {i.action || 'Definir ação'}{i.note ? ' • ' + i.note : ''}</Text></View>)}
      {data.items.every(i => i.status === undefined || i.status === 3) && <Text style={muted}>Avalie os itens para montar seu plano de ação.</Text>}
    </View>
    <TouchableOpacity onPress={() => Alert.alert('Auditoria salva', 'Os dados desta auditoria ficam salvos no Nexus neste dispositivo.')} style={{ backgroundColor: '#10B981', padding: 13, borderRadius: 11, alignItems: 'center', marginBottom: 28 }}><Text style={{ color: '#FFF', fontWeight: '900' }}>✓ Salvar auditoria</Text></TouchableOpacity>
  </ScrollView>;
}
