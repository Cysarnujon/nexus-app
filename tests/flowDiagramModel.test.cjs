const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/flow/flowDiagramModel');

test('creates an empty versioned flow document', () => {
  const doc = model.createEmptyDocument('d1', 'Processo');
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.id, 'd1');
  assert.deepEqual(doc.nodes, []);
  assert.deepEqual(doc.edges, []);
});

test('normalizes malformed data and drops invalid edges', () => {
  const doc = model.normalizeDocument({ id: 'd', nodes: [{ id: 'a', x: 'bad', type: 'alien' }, { id: 'a' }], edges: [{ id: 'e', from: 'a', to: 'missing' }] });
  assert.equal(doc.nodes.length, 1);
  assert.equal(doc.nodes[0].type, 'process');
  assert.equal(doc.nodes[0].x, 80);
  assert.equal(doc.edges.length, 0);
});

test('adds and updates a node without changing its identity', () => {
  const doc = model.addNode(model.createEmptyDocument('d'), { id: 'n1', text: 'Início', type: 'start' });
  const changed = model.updateNode(doc, 'n1', { text: 'Começar', id: 'spoof' });
  assert.equal(changed.nodes[0].id, 'n1');
  assert.equal(changed.nodes[0].text, 'Começar');
});

test('rejects duplicate node ids', () => {
  const doc = model.addNode(model.createEmptyDocument('d'), { id: 'n1' });
  assert.throws(() => model.addNode(doc, { id: 'n1' }), /already exists/);
});

test('adds valid edges and rejects missing or identical endpoints', () => {
  let doc = model.addNode(model.createEmptyDocument('d'), { id: 'a' });
  doc = model.addNode(doc, { id: 'b' });
  doc = model.addEdge(doc, { id: 'e1', from: 'a', to: 'b', label: 'Sim' });
  assert.equal(doc.edges[0].label, 'Sim');
  assert.throws(() => model.addEdge(doc, { id: 'e2', from: 'a', to: 'missing' }), /endpoints/);
  assert.throws(() => model.addEdge(doc, { id: 'e3', from: 'a', to: 'a' }), /endpoints/);
});

test('removing a node also removes connected edges', () => {
  let doc = model.addNode(model.createEmptyDocument('d'), { id: 'a' });
  doc = model.addNode(doc, { id: 'b' });
  doc = model.addEdge(doc, { id: 'e1', from: 'a', to: 'b' });
  const changed = model.removeNode(doc, 'a');
  assert.equal(changed.nodes.length, 1);
  assert.equal(changed.edges.length, 0);
});

test('serializes a normalized JSON document', () => {
  const doc = model.createEmptyDocument('d');
  assert.deepEqual(JSON.parse(model.serializeDocument(doc)), doc);
});

const { createHistory } = require('../src/flow/flowDiagramHistory');

test('undo restores the state captured before moving or resizing a node', () => {
  const history = createHistory(50);
  const before = { nodes: [{ id: 'n1', x: 10, y: 20, width: 156, height: 72 }] };
  history.checkpoint(before);
  const after = { nodes: [{ id: 'n1', x: 90, y: 120, width: 240, height: 110 }] };
  assert.deepEqual(history.undo(after), before);
});

test('redo restores the geometry after undo', () => {
  const history = createHistory(50);
  const before = { nodes: [{ id: 'n1', x: 10, y: 20 }] };
  const after = { nodes: [{ id: 'n1', x: 90, y: 120 }] };
  history.checkpoint(before);
  assert.deepEqual(history.undo(after), before);
  assert.deepEqual(history.redo(before), after);
});

test('new edits clear redo and undo history stays within its configured limit', () => {
  const history = createHistory(2);
  history.checkpoint({ value: 1 });
  history.checkpoint({ value: 2 });
  history.checkpoint({ value: 3 });
  assert.deepEqual(history.undo({ value: 4 }), { value: 3 });
  assert.deepEqual(history.undo({ value: 3 }), { value: 2 });
  assert.equal(history.undo({ value: 2 }), null);
  history.checkpoint({ value: 8 });
  assert.equal(history.redo({ value: 8 }), null);
});
