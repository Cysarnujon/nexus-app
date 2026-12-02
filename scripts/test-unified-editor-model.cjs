const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cloneUnifiedEditorVault,
  parseUnifiedEditorVault,
  serializeUnifiedEditorVault,
  createUnifiedEditorExport,
  importUnifiedEditorData,
  areUnifiedEditorVaultsEqual,
} = require('../src/editor/native/documentModel.js');

test('preserva HTML rico sem reescrever o conteúdo', () => {
  const html = '<h1 style="color:red">Título</h1><table><tr><td>célula</td></tr></table>';
  const notes = [{ id: 'n1', title: 'Documento', content: html }];
  assert.equal(parseUnifiedEditorVault(JSON.stringify(notes))[0].content, html);
});

test('preserva propriedades desconhecidas da nota', () => {
  const note = {
    id: 'n1',
    title: 'Nota',
    content: '<p>Olá</p>',
    customPluginData: { color: 'violet', nested: [1, 2, 3] },
  };
  assert.deepEqual(cloneUnifiedEditorVault([note])[0], note);
});

test('faz round-trip do formato legado array', () => {
  const notes = [{ id: 'a', title: 'A', content: '<p>A</p>', updatedAt: 123 }];
  assert.deepEqual(parseUnifiedEditorVault(serializeUnifiedEditorVault(notes)), notes);
});

test('exporta envelope versionado e importa sem perda', () => {
  const notes = [{ id: 'a', title: 'A', content: '<p>A</p>', plugin: 'x' }];
  const envelope = createUnifiedEditorExport(notes, 456);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.exportedAt, 456);
  assert.deepEqual(importUnifiedEditorData(envelope), notes);
  assert.deepEqual(importUnifiedEditorData(notes), notes);
});

test('rejeita notas inválidas e IDs duplicados', () => {
  assert.throws(() => cloneUnifiedEditorVault([{ id: 'x', title: 'Sem conteúdo' }]), /estrutura inválida/);
  assert.throws(() => cloneUnifiedEditorVault([
    { id: 'x', title: 'A', content: '' },
    { id: 'x', title: 'B', content: '' },
  ]), /duplicado/);
});

test('compara snapshots validados', () => {
  const notes = [{ id: 'a', title: 'A', content: '<p>Oi</p>' }];
  assert.equal(areUnifiedEditorVaultsEqual(notes, JSON.parse(JSON.stringify(notes))), true);
  assert.equal(areUnifiedEditorVaultsEqual(notes, [{ ...notes[0], content: '<p>Tchau</p>' }]), false);
});
