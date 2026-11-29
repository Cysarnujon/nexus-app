import React, { useMemo, useState } from 'react';
import {
  Alert, Platform, ScrollView, StatusBar as RNStatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { WebView } from 'react-native-webview';
import { getAppMeta, setAppMeta } from '../database/db';
import { EditorTheme } from '../editor/blocks';

export type OfficeTool = 'word' | 'excel' | 'slides' | 'pdf' | 'forms';

type SavedDoc = { id: string; title: string; body: string; updatedAt: number };
type SavedSheet = { id: string; title: string; cells: string[][]; updatedAt: number };
type Slide = { id: string; title: string; body: string };
type Deck = { id: string; title: string; slides: Slide[]; updatedAt: number };
type Question = { id: string; title: string; kind: 'text' | 'choice' | 'checkbox'; options: string };
type FormDef = { id: string; title: string; questions: Question[]; responses: Record<string, string>[]; updatedAt: number };

interface Props {
  theme: EditorTheme;
  initialTool?: OfficeTool;
  onBackHome: () => void;
  onOpenDrawer: () => void;
}

const uid = (prefix: string) => prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
const readList = <T,>(key: string): T[] => {
  try { const raw = getAppMeta(key); const value = raw ? JSON.parse(raw) : []; return Array.isArray(value) ? value as T[] : []; }
  catch { return []; }
};
const htmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pageHtml = (title: string, body: string) =>
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
  'body{font-family:Arial,sans-serif;color:#111;background:#fff;padding:32px;line-height:1.55}h1{font-size:26px}p{white-space:pre-wrap}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:7px;text-align:left}.slide{page-break-after:always;min-height:90vh;display:flex;flex-direction:column;justify-content:center}.muted{color:#555}</style></head><body><h1>' +
  htmlEscape(title) + '</h1>' + body + '</body></html>';

async function sharePdf(title: string, html: string) {
  const result = await Print.printToFileAsync({ html });
  const available = await Sharing.isAvailableAsync();
  if (available) await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', dialogTitle: title });
  else Alert.alert('PDF criado', 'Arquivo salvo em: ' + result.uri);
}

function cellIndex(address: string): [number, number] | null {
  const match = /^([A-Z]+)([1-9][0-9]*)$/i.exec(address.trim());
  if (!match) return null;
  let col = 0;
  for (const char of match[1].toUpperCase()) col = col * 26 + char.charCodeAt(0) - 64;
  return [Number(match[2]) - 1, col - 1];
}

function evaluateCell(cells: string[][], row: number, col: number, seen = new Set<string>()): number {
  const key = row + ':' + col;
  if (seen.has(key)) return 0;
  const nextSeen = new Set(seen); nextSeen.add(key);
  const raw = (cells[row] && cells[row][col] ? cells[row][col] : '').trim();
  if (!raw.startsWith('=')) { const n = Number(raw.replace(',', '.')); return Number.isFinite(n) ? n : 0; }
  const formula = raw.slice(1).trim().toUpperCase();
  const fn = /^(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]+[0-9]+):([A-Z]+[0-9]+)\)$/.exec(formula);
  if (fn) {
    const a = cellIndex(fn[2]); const b = cellIndex(fn[3]);
    if (!a || !b) return 0;
    const values: number[] = [];
    for (let r = Math.min(a[0], b[0]); r <= Math.max(a[0], b[0]); r++)
      for (let c = Math.min(a[1], b[1]); c <= Math.max(a[1], b[1]); c++)
        values.push(evaluateCell(cells, r, c, nextSeen));
    const nums = values.filter(v => Number.isFinite(v));
    if (fn[1] === 'SUM') return nums.reduce((s, v) => s + v, 0);
    if (fn[1] === 'AVERAGE') return nums.length ? nums.reduce((s, v) => s + v, 0) / nums.length : 0;
    if (fn[1] === 'MIN') return nums.length ? Math.min(...nums) : 0;
    if (fn[1] === 'MAX') return nums.length ? Math.max(...nums) : 0;
    return nums.length;
  }
  const simple = /^([A-Z]+[0-9]+)([+\-*\/])([A-Z]+[0-9]+|(?:[0-9]+(?:\.[0-9]+)?))$/.exec(formula);
  if (simple) {
    const leftCell = cellIndex(simple[1]);
    const left = leftCell ? evaluateCell(cells, leftCell[0], leftCell[1], nextSeen) : 0;
    const rightCell = cellIndex(simple[3]);
    const right = rightCell ? evaluateCell(cells, rightCell[0], rightCell[1], nextSeen) : Number(simple[3]);
    if (simple[2] === '+') return left + right;
    if (simple[2] === '-') return left - right;
    if (simple[2] === '*') return left * right;
    return right === 0 ? 0 : left / right;
  }
  return 0;
}

export default function OfficeView({ theme, initialTool, onBackHome, onOpenDrawer }: Props) {
  const [tool, setTool] = useState<OfficeTool | null>(initialTool ?? null);
  const [docs, setDocs] = useState<SavedDoc[]>(() => readList<SavedDoc>('office_word_docs'));
  const [docId, setDocId] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [sheets, setSheets] = useState<SavedSheet[]>(() => readList<SavedSheet>('office_sheets'));
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [sheetTitle, setSheetTitle] = useState('Minha planilha');
  const [cells, setCells] = useState<string[][]>(() => Array.from({ length: 12 }, () => Array(6).fill('')));
  const [decks, setDecks] = useState<Deck[]>(() => readList<Deck>('office_decks'));
  const [deckId, setDeckId] = useState<string | null>(null);
  const [deckTitle, setDeckTitle] = useState('Minha apresentação');
  const [slides, setSlides] = useState<Slide[]>([{ id: uid('slide'), title: 'Título da apresentação', body: 'Adicione aqui o conteúdo do slide.' }]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [forms, setForms] = useState<FormDef[]>(() => readList<FormDef>('office_forms'));
  const [formId, setFormId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('Novo formulário');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pdfUri, setPdfUri] = useState<string | null>(getAppMeta('office_pdf_uri'));
  const [pdfName, setPdfName] = useState(getAppMeta('office_pdf_name') || '');
  const [pdfTitle, setPdfTitle] = useState('Meu PDF');
  const [pdfBody, setPdfBody] = useState('Digite aqui o conteúdo que deseja transformar em PDF.');

  const c = {
    bg: theme.bg || '#FFFFFF', card: '#FFFFFF', border: theme.border || '#D1D5DB',
    text: '#000000', muted: '#444444', soft: '#F3F4F6', accent: '#000000',
  };
  const styles = useMemo(() => StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 28) + 6 : 14 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border },
    heading: { color: c.text, fontSize: 20, fontWeight: '800' },
    sub: { color: c.muted, fontSize: 12, marginTop: 2 },
    content: { padding: 15, paddingBottom: 34, gap: 12 },
    card: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 12, padding: 14, gap: 7 },
    cardTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
    text: { color: c.text, fontSize: 14 },
    input: { borderWidth: 1, borderColor: c.border, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 10, color: c.text, backgroundColor: '#FFFFFF', fontSize: 14 },
    multiline: { minHeight: 190, textAlignVertical: 'top' as const },
    btn: { backgroundColor: '#000000', borderRadius: 9, paddingVertical: 11, paddingHorizontal: 13, alignItems: 'center' as const },
    btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    secondary: { borderColor: c.border, borderWidth: 1, borderRadius: 9, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' as const },
    secondaryText: { color: c.text, fontWeight: '700', fontSize: 13 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    small: { color: c.muted, fontSize: 11 },
    cell: { width: 82, minHeight: 43, borderWidth: 1, borderColor: c.border, backgroundColor: '#FFFFFF', padding: 5, color: c.text, fontSize: 12 },
  }), [c.bg, c.border, c.muted, c.text]);

  const persistDocs = (next: SavedDoc[]) => { setDocs(next); setAppMeta('office_word_docs', JSON.stringify(next)); };
  const persistSheets = (next: SavedSheet[]) => { setSheets(next); setAppMeta('office_sheets', JSON.stringify(next)); };
  const persistDecks = (next: Deck[]) => { setDecks(next); setAppMeta('office_decks', JSON.stringify(next)); };
  const persistForms = (next: FormDef[]) => { setForms(next); setAppMeta('office_forms', JSON.stringify(next)); };
  const saveDoc = () => {
    if (!docTitle.trim()) { Alert.alert('Documento sem título', 'Digite um título para salvar.'); return; }
    const item: SavedDoc = { id: docId || uid('doc'), title: docTitle.trim(), body: docBody, updatedAt: Date.now() };
    persistDocs([item, ...docs.filter(d => d.id !== item.id)]);
    setDocId(item.id); Alert.alert('Salvo', 'Documento salvo no Nexus.');
  };
  const openDoc = (item: SavedDoc) => { setDocId(item.id); setDocTitle(item.title); setDocBody(item.body); };
  const newDoc = () => { setDocId(null); setDocTitle('Documento sem título'); setDocBody(''); };

  const saveSheet = () => {
    const item: SavedSheet = { id: sheetId || uid('sheet'), title: sheetTitle.trim() || 'Planilha', cells, updatedAt: Date.now() };
    persistSheets([item, ...sheets.filter(s => s.id !== item.id)]); setSheetId(item.id); Alert.alert('Salvo', 'Planilha salva no Nexus.');
  };
  const updateCell = (r: number, col: number, value: string) => setCells(old => old.map((line, ri) => ri === r ? line.map((v, ci) => ci === col ? value : v) : line));
  const exportCsv = async () => {
    try {
      const letters = ['A','B','C','D','E','F'];
      const csv = cells.map(row => row.map(v => '"' + v.replace(/"/g, '""') + '"').join(';')).join('\n');
      const uri = (FileSystem.cacheDirectory || FileSystem.documentDirectory || '') + 'nexus-planilha.csv';
      await FileSystem.writeAsStringAsync(uri, '\uFEFF' + csv);
      await Sharing.shareAsync(uri, { mimeType: 'text/csv', dialogTitle: 'Exportar planilha CSV' });
    } catch (error) { Alert.alert('Não foi possível exportar', String(error)); }
  };
  const exportDoc = () => sharePdf(docTitle || 'Documento', pageHtml(docTitle || 'Documento', '<p>' + htmlEscape(docBody).replace(/\n/g, '<br>') + '</p>'));

  const saveDeck = () => {
    const item: Deck = { id: deckId || uid('deck'), title: deckTitle.trim() || 'Apresentação', slides, updatedAt: Date.now() };
    persistDecks([item, ...decks.filter(d => d.id !== item.id)]); setDeckId(item.id); Alert.alert('Salvo', 'Apresentação salva no Nexus.');
  };
  const updateSlide = (patch: Partial<Slide>) => setSlides(old => old.map((s, i) => i === slideIndex ? { ...s, ...patch } : s));
  const addSlide = () => { const next = [...slides, { id: uid('slide'), title: 'Novo slide', body: '' }]; setSlides(next); setSlideIndex(next.length - 1); };
  const exportDeck = () => sharePdf(deckTitle || 'Apresentação', slides.map(s => '<section class="slide"><h1>' + htmlEscape(s.title) + '</h1><p>' + htmlEscape(s.body).replace(/\n/g, '<br>') + '</p></section>').join(''));

  const addQuestion = (kind: Question['kind']) => setQuestions(old => [...old, { id: uid('q'), title: 'Nova pergunta', kind, options: 'Opção 1, Opção 2' }]);
  const saveForm = () => {
    if (!formTitle.trim()) { Alert.alert('Formulário sem título', 'Digite um título.'); return; }
    const item: FormDef = { id: formId || uid('form'), title: formTitle.trim(), questions, responses: forms.find(f => f.id === formId)?.responses || [], updatedAt: Date.now() };
    persistForms([item, ...forms.filter(f => f.id !== item.id)]); setFormId(item.id); Alert.alert('Salvo', 'Formulário salvo no Nexus.');
  };
  const submitForm = () => {
    if (!questions.length) { Alert.alert('Sem perguntas', 'Adicione pelo menos uma pergunta.'); return; }
    const item: FormDef = { id: formId || uid('form'), title: formTitle.trim(), questions, responses: [...(forms.find(f => f.id === formId)?.responses || []), answers], updatedAt: Date.now() };
    persistForms([item, ...forms.filter(f => f.id !== item.id)]); setFormId(item.id); setAnswers({}); Alert.alert('Resposta registrada', 'A resposta foi salva neste dispositivo.');
  };

  const importPdf = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      let uri = asset.uri;
      if (FileSystem.documentDirectory) {
        const dest = FileSystem.documentDirectory + 'office-' + Date.now() + '.pdf';
        await FileSystem.copyAsync({ from: asset.uri, to: dest }); uri = dest;
      }
      setPdfUri(uri); setPdfName(asset.name || 'Documento PDF');
      setAppMeta('office_pdf_uri', uri); setAppMeta('office_pdf_name', asset.name || 'Documento PDF');
    } catch (error) { Alert.alert('Erro ao abrir PDF', String(error)); }
  };
  const createPdf = async () => {
    try {
      const title = pdfTitle.trim() || 'Documento PDF';
      const result = await Print.printToFileAsync({ html: pageHtml(title, '<p>' + htmlEscape(pdfBody).replace(/\n/g, '<br>') + '</p>') });
      setPdfUri(result.uri); setPdfName('PDF criado no Nexus.pdf');
      setAppMeta('office_pdf_uri', result.uri); setAppMeta('office_pdf_name', 'PDF criado no Nexus.pdf');
      Alert.alert('PDF criado', 'O documento foi gerado e está pronto para compartilhar.');
    } catch (error) { Alert.alert('Erro ao criar PDF', String(error)); }
  };

  const toolInfo: { id: OfficeTool; title: string; icon: string; desc: string }[] = [
    { id: 'word', title: 'Word', icon: '📝', desc: 'Criar e editar documentos de texto' },
    { id: 'excel', title: 'Excel', icon: '📊', desc: 'Planilhas, cálculos e exportação CSV' },
    { id: 'slides', title: 'Slides', icon: '📽️', desc: 'Montar apresentações e exportar PDF' },
    { id: 'pdf', title: 'PDF', icon: '📄', desc: 'Abrir, visualizar e criar PDFs' },
    { id: 'forms', title: 'Formulários', icon: '📋', desc: 'Criar perguntas e registrar respostas' },
  ];

  const header = (title: string, subtitle: string) => (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => tool ? setTool(null) : onBackHome()}><Text style={styles.text}>← Voltar</Text></TouchableOpacity>
      <View style={{ flex: 1, alignItems: 'center' }}><Text style={styles.heading}>{title}</Text><Text style={styles.sub}>{subtitle}</Text></View>
      <TouchableOpacity onPress={onOpenDrawer}><Text style={styles.text}>☰</Text></TouchableOpacity>
    </View>
  );

  const renderWord = () => (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={newDoc}><Text style={styles.secondaryText}>+ Novo</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={saveDoc}><Text style={styles.btnText}>Salvar</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={exportDoc}><Text style={styles.secondaryText}>PDF</Text></TouchableOpacity>
      </View>
      <TextInput style={styles.input} value={docTitle} onChangeText={setDocTitle} placeholder="Título do documento" placeholderTextColor="#777" />
      <View style={styles.row}>
        <TouchableOpacity style={styles.secondary} onPress={() => setDocBody(v => v + '\n# Título\n')}><Text style={styles.secondaryText}>Título</Text></TouchableOpacity>
        <TouchableOpacity style={styles.secondary} onPress={() => setDocBody(v => v + '\n**negrito** ')}><Text style={styles.secondaryText}>Negrito</Text></TouchableOpacity>
        <TouchableOpacity style={styles.secondary} onPress={() => setDocBody(v => v + '\n• ')}><Text style={styles.secondaryText}>Lista</Text></TouchableOpacity>
      </View>
      <TextInput style={[styles.input, styles.multiline]} multiline value={docBody} onChangeText={setDocBody} placeholder="Comece a escrever seu documento..." placeholderTextColor="#777" />
      <Text style={styles.cardTitle}>Documentos salvos</Text>
      {docs.map(item => <TouchableOpacity key={item.id} style={styles.card} onPress={() => openDoc(item)}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.small}>{new Date(item.updatedAt).toLocaleString('pt-BR')}</Text></TouchableOpacity>)}
    </ScrollView>
  );

  const renderExcel = () => {
    const letters = ['A','B','C','D','E','F'];
    return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TextInput style={styles.input} value={sheetTitle} onChangeText={setSheetTitle} placeholder="Nome da planilha" placeholderTextColor="#777" />
      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={saveSheet}><Text style={styles.btnText}>Salvar planilha</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={exportCsv}><Text style={styles.secondaryText}>Exportar CSV</Text></TouchableOpacity>
      </View>
      <Text style={styles.small}>Digite valores ou fórmulas. Exemplos: =SUM(A1:A5), =AVERAGE(B1:B4), =A1+B1.</Text>
      <ScrollView horizontal>
        <View>
          <View style={styles.row}><View style={[styles.cell, { backgroundColor: c.soft }]} /><>{letters.map(l => <View key={l} style={[styles.cell, { backgroundColor: c.soft, justifyContent: 'center' }]}><Text style={styles.text}>{l}</Text></View>)}</></View>
          {cells.map((row, r) => <View key={r} style={styles.row}>
            <View style={[styles.cell, { backgroundColor: c.soft, justifyContent: 'center' }]}><Text style={styles.text}>{r + 1}</Text></View>
            {row.map((value, col) => <View key={col} style={{ gap: 2 }}>
              <TextInput style={styles.cell} value={value} onChangeText={v => updateCell(r, col, v)} placeholder="" placeholderTextColor="#888" />
              {value.startsWith('=') && <Text style={styles.small}>= {evaluateCell(cells, r, col).toLocaleString('pt-BR')}</Text>}
            </View>)}
          </View>)}
        </View>
      </ScrollView>
      <Text style={styles.cardTitle}>Planilhas salvas</Text>
      {sheets.map(item => <TouchableOpacity key={item.id} style={styles.card} onPress={() => { setSheetId(item.id); setSheetTitle(item.title); setCells(item.cells); }}><Text style={styles.cardTitle}>{item.title}</Text></TouchableOpacity>)}
    </ScrollView>;
  };

  const renderSlides = () => {
    const slide = slides[slideIndex];
    return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TextInput style={styles.input} value={deckTitle} onChangeText={setDeckTitle} placeholder="Nome da apresentação" placeholderTextColor="#777" />
      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={saveDeck}><Text style={styles.btnText}>Salvar</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={exportDeck}><Text style={styles.secondaryText}>Exportar PDF</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => setPresenting(v => !v)}><Text style={styles.secondaryText}>{presenting ? 'Editar' : 'Apresentar'}</Text></TouchableOpacity>
      </View>
      {slide && <View style={[styles.card, { minHeight: 260, justifyContent: 'center' }]}>
        {presenting ? <><Text style={[styles.heading, { textAlign: 'center', fontSize: 27 }]}>{slide.title}</Text><Text style={[styles.text, { textAlign: 'center', marginTop: 18 }]}>{slide.body}</Text></> : <>
          <Text style={styles.small}>SLIDE {slideIndex + 1} DE {slides.length}</Text>
          <TextInput style={styles.input} value={slide.title} onChangeText={v => updateSlide({ title: v })} placeholder="Título do slide" placeholderTextColor="#777" />
          <TextInput style={[styles.input, styles.multiline]} multiline value={slide.body} onChangeText={v => updateSlide({ body: v })} placeholder="Conteúdo do slide" placeholderTextColor="#777" />
        </>}
      </View>}
      <View style={styles.row}>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => setSlideIndex(i => Math.max(0, i - 1))}><Text style={styles.secondaryText}>Anterior</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => setSlideIndex(i => Math.min(slides.length - 1, i + 1))}><Text style={styles.secondaryText}>Próximo</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={addSlide}><Text style={styles.btnText}>+ Slide</Text></TouchableOpacity>
      </View>
      <Text style={styles.cardTitle}>Apresentações salvas</Text>
      {decks.map(item => <TouchableOpacity key={item.id} style={styles.card} onPress={() => { setDeckId(item.id); setDeckTitle(item.title); setSlides(item.slides); setSlideIndex(0); }}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.small}>{item.slides.length} slide(s)</Text></TouchableOpacity>)}
    </ScrollView>;
  };

  const renderPdf = () => <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={importPdf}><Text style={styles.btnText}>Abrir PDF</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={createPdf}><Text style={styles.secondaryText}>Criar PDF</Text></TouchableOpacity>
        {pdfUri && <TouchableOpacity style={styles.secondary} onPress={() => Sharing.shareAsync(pdfUri, { mimeType: 'application/pdf' }).catch(e => Alert.alert('Erro', String(e)))}><Text style={styles.secondaryText}>Compartilhar</Text></TouchableOpacity>}
      </View>
      <TextInput style={styles.input} value={pdfTitle} onChangeText={setPdfTitle} placeholder="Título do novo PDF" placeholderTextColor="#777" />
      <TextInput style={[styles.input, styles.multiline]} multiline value={pdfBody} onChangeText={setPdfBody} placeholder="Conteúdo do PDF" placeholderTextColor="#777" />
      <Text style={styles.small}>{pdfName || 'Nenhum PDF selecionado'}</Text>
    </ScrollView>
    {pdfUri ? <WebView source={{ uri: pdfUri }} originWhitelist={['*']} allowFileAccess allowUniversalAccessFromFileURLs style={{ flex: 1, backgroundColor: '#FFFFFF' }} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 25 }}><Text style={styles.text}>Abra um arquivo PDF do dispositivo ou crie um novo.</Text></View>}
  </View>;

  const renderForms = () => <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <TextInput style={styles.input} value={formTitle} onChangeText={setFormTitle} placeholder="Nome do formulário" placeholderTextColor="#777" />
    <View style={styles.row}>
      <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => addQuestion('text')}><Text style={styles.secondaryText}>+ Texto</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => addQuestion('choice')}><Text style={styles.secondaryText}>+ Múltipla escolha</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={() => addQuestion('checkbox')}><Text style={styles.secondaryText}>+ Caixa</Text></TouchableOpacity>
    </View>
    <TouchableOpacity style={styles.btn} onPress={saveForm}><Text style={styles.btnText}>Salvar formulário</Text></TouchableOpacity>
    {questions.map((q, index) => <View key={q.id} style={styles.card}>
      <Text style={styles.small}>PERGUNTA {index + 1} • {q.kind === 'text' ? 'TEXTO' : q.kind === 'choice' ? 'MÚLTIPLA ESCOLHA' : 'CAIXA DE SELEÇÃO'}</Text>
      <TextInput style={styles.input} value={q.title} onChangeText={v => setQuestions(old => old.map(x => x.id === q.id ? { ...x, title: v } : x))} placeholder="Digite a pergunta" placeholderTextColor="#777" />
      {q.kind !== 'text' && <TextInput style={styles.input} value={q.options} onChangeText={v => setQuestions(old => old.map(x => x.id === q.id ? { ...x, options: v } : x))} placeholder="Opções separadas por vírgula" placeholderTextColor="#777" />}
      <TouchableOpacity onPress={() => setQuestions(old => old.filter(x => x.id !== q.id))}><Text style={styles.small}>Remover pergunta</Text></TouchableOpacity>
    </View>)}
    <Text style={styles.cardTitle}>Prévia e respostas</Text>
    {questions.map(q => <View key={'answer-' + q.id} style={styles.card}>
      <Text style={styles.cardTitle}>{q.title}</Text>
      {q.kind === 'text' ? <TextInput style={styles.input} value={answers[q.id] || ''} onChangeText={v => setAnswers(old => ({ ...old, [q.id]: v }))} placeholder="Sua resposta" placeholderTextColor="#777" /> :
        (q.options || '').split(',').map(option => option.trim()).filter(Boolean).map(option => <TouchableOpacity key={option} style={styles.row} onPress={() => setAnswers(old => ({ ...old, [q.id]: q.kind === 'checkbox' ? (old[q.id] ? old[q.id] + ', ' + option : option) : option }))}><Text style={styles.text}>{answers[q.id] === option ? '☑' : '○'} {option}</Text></TouchableOpacity>)}
    </View>)}
    <TouchableOpacity style={styles.btn} onPress={submitForm}><Text style={styles.btnText}>Enviar resposta</Text></TouchableOpacity>
    <Text style={styles.cardTitle}>Formulários salvos</Text>
    {forms.map(item => <TouchableOpacity key={item.id} style={styles.card} onPress={() => { setFormId(item.id); setFormTitle(item.title); setQuestions(item.questions); setAnswers({}); }}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.small}>{item.questions.length} pergunta(s) • {item.responses.length} resposta(s)</Text></TouchableOpacity>)}
  </ScrollView>;

  return <View style={styles.root}>
    {header(tool ? toolInfo.find(x => x.id === tool)?.title || 'Office' : 'Office', tool ? 'Ferramentas de documentos' : 'Documentos, planilhas e formulários')}
    {!tool ? <ScrollView contentContainerStyle={styles.content}>
      {toolInfo.map(item => <TouchableOpacity key={item.id} style={styles.card} onPress={() => setTool(item.id)}>
        <View style={styles.row}><Text style={{ fontSize: 25 }}>{item.icon}</Text><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.small}>{item.desc}</Text></View><Text style={styles.text}>›</Text></View>
      </TouchableOpacity>)}
    </ScrollView> : tool === 'word' ? renderWord() : tool === 'excel' ? renderExcel() : tool === 'slides' ? renderSlides() : tool === 'pdf' ? renderPdf() : renderForms()}
  </View>;
}
