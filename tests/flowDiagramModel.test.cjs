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
