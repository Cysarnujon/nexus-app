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
  assert.equal(doc.edges[0].routing, 'curve');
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


test('imports a multi-document Nexus backup and preserves the active document', () => {
  const result = model.normalizeWorkspace({
    schemaVersion: 1,
    activeDocumentId: 'd2',
    documents: [
      { id: 'd1', title: 'Primeiro', nodes: [{ id: 'a' }], edges: [] },
      { id: 'd2', title: 'Segundo', nodes: [{ id: 'b' }], edges: [] },
    ],
  });
  assert.equal(result.documents.length, 2);
  assert.equal(result.activeDocumentId, 'd2');
  assert.equal(result.documents[1].title, 'Segundo');
});

test('imports a single FlowDocument as a one-document workspace', () => {
  const result = model.normalizeWorkspace(JSON.stringify({ id: 'single', title: 'Único', nodes: [], edges: [] }));
  assert.equal(result.documents.length, 1);
  assert.equal(result.activeDocumentId, 'single');
});

test('rejects invalid JSON and unsupported backup structures', () => {
  assert.throws(() => model.normalizeWorkspace('{"hello":"world"}'), /diagrama|backup/i);
  assert.throws(() => model.normalizeWorkspace('{bad json'), /JSON/i);
  assert.throws(() => model.normalizeWorkspace({ schemaVersion: 99, documents: [{ id: 'd' }] }), /Versão/);
});

test('drops duplicate document identifiers while keeping the first', () => {
  const result = model.normalizeWorkspace({ documents: [
    { id: 'same', title: 'Original', nodes: [], edges: [] },
    { id: 'same', title: 'Duplicado', nodes: [], edges: [] },
  ] });
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].title, 'Original');
});

test('merges imported diagrams without replacing existing Nexus documents', () => {
  const current = { schemaVersion: 1, activeDocumentId: 'local', documents: [{ id: 'local', title: 'Meu trabalho', nodes: [], edges: [] }] };
  const incoming = { schemaVersion: 1, activeDocumentId: 'remote', documents: [{ id: 'remote', title: 'Importado', nodes: [], edges: [] }] };
  const result = model.mergeWorkspaces(current, incoming);
  assert.equal(result.documents.length, 2);
  assert.equal(result.documents[0].id, 'local');
  assert.equal(result.activeDocumentId, 'remote');
});

test('renames imported document ids that collide with local documents', () => {
  const current = { documents: [{ id: 'same', title: 'Local', nodes: [], edges: [] }] };
  const incoming = { documents: [{ id: 'same', title: 'Backup', nodes: [], edges: [] }] };
  const result = model.mergeWorkspaces(current, incoming);
  assert.equal(result.documents.length, 2);
  assert.equal(result.documents[0].id, 'same');
  assert.notEqual(result.documents[1].id, 'same');
  assert.equal(result.documents[1].title, 'Backup');
});


test('keeps the imported backup active document selected after merging', () => {
  const current = { documents: [{ id: 'local', title: 'Local', nodes: [], edges: [] }] };
  const incoming = { activeDocumentId: 'remote-2', documents: [
    { id: 'remote-1', title: 'Primeiro', nodes: [], edges: [] },
    { id: 'remote-2', title: 'Segundo', nodes: [], edges: [] },
  ] };
  const result = model.mergeWorkspaces(current, incoming);
  assert.equal(result.activeDocumentId, 'remote-2');
});


test('loading an imported workspace cancels pending autosave before replacing state', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  const loadStart = source.indexOf('window.NexusFlow={load:function(raw){');
  assert.notEqual(loadStart, -1);
  const loadBody = source.slice(loadStart, source.indexOf('try{', loadStart));
  const cancel = loadBody.indexOf('clearTimeout(saveTimer)');
  const resetHistory = loadBody.indexOf('history.clear()');
  assert.ok(cancel >= 0, 'pending autosave should be cancelled');
  assert.ok(resetHistory > cancel, 'history should reset after pending save is cancelled');
});


test('accepts valid PNG and JPEG raster export payloads', () => {
  const png = model.normalizeRasterExport({ title: 'Meu fluxo', mimeType: 'image/png', base64: 'iVBORw0KGgo=' });
  const jpg = model.normalizeRasterExport({ title: 'Foto', mimeType: 'image/jpeg', base64: '/9j/4AAQSkZJRg==' });
  assert.equal(png.extension, 'png');
  assert.equal(jpg.extension, 'jpg');
  assert.equal(jpg.mimeType, 'image/jpeg');
});

test('rejects unsupported MIME types and malformed raster base64', () => {
  assert.throws(() => model.normalizeRasterExport({ mimeType: 'image/svg+xml', base64: 'PHN2Zz4=' }), /formato/i);
  assert.throws(() => model.normalizeRasterExport({ mimeType: 'image/png', base64: 'not base64!' }), /inválido/i);
  assert.throws(() => model.normalizeRasterExport({ mimeType: 'image/png', base64: '' }), /inválido/i);
});


const operations = require('../src/flow/flowDiagramOperations');

test('aligns selected nodes to all six edges and centers', () => {
  const nodes = [
    { id: 'a', x: 10, y: 20, width: 100, height: 40 },
    { id: 'b', x: 180, y: 100, width: 60, height: 80 },
  ];
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'left').map(n => n.x), [10, 10]);
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'centerX').map(n => n.x), [75, 95]);
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'right').map(n => n.x), [140, 180]);
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'top').map(n => n.y), [20, 20]);
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'centerY').map(n => n.y), [80, 60]);
  assert.deepEqual(operations.alignNodes(nodes, ['a', 'b'], 'bottom').map(n => n.y), [140, 100]);
});

test('distributes selected nodes evenly without moving the outer bounds', () => {
  const nodes = [
    { id: 'a', x: 0, y: 0, width: 40, height: 20 },
    { id: 'b', x: 70, y: 80, width: 20, height: 20 },
    { id: 'c', x: 160, y: 160, width: 40, height: 20 },
    { id: 'd', x: 300, y: 240, width: 20, height: 20 },
  ];
  const horizontal = operations.distributeNodes(nodes, ['a', 'b', 'c', 'd'], 'horizontal');
  assert.deepEqual(horizontal.map(n => n.x), [0, 106.66666666666667, 193.33333333333334, 300]);
  const vertical = operations.distributeNodes(nodes, ['a', 'b', 'c', 'd'], 'vertical');
  assert.deepEqual(vertical.map(n => n.y), [0, 80, 160, 240]);
});

test('translates only selected nodes and clamps positions at zero', () => {
  const nodes = [{ id: 'a', x: 10, y: 20 }, { id: 'b', x: 50, y: 60 }, { id: 'c', x: 90, y: 100 }];
  const moved = operations.translateNodes(nodes, ['a', 'c'], -30, 15);
  assert.deepEqual(moved.map(n => [n.x, n.y]), [[0, 35], [50, 60], [60, 115]]);
});

test('clones selected nodes and remaps only edges fully inside the selection', () => {
  const document = {
    id: 'd', title: 'Flow', nodes: [
      { id: 'a', type: 'start', x: 10, y: 20, width: 100, height: 40, text: 'A' },
      { id: 'b', type: 'process', x: 150, y: 20, width: 100, height: 40, text: 'B' },
      { id: 'c', type: 'process', x: 300, y: 20, width: 100, height: 40, text: 'C' },
    ],
    edges: [
      { id: 'ab', from: 'a', to: 'b', label: 'Sim' },
      { id: 'bc', from: 'b', to: 'c', label: 'Não' },
    ],
  };
  let id = 0;
  const result = operations.cloneSelection(document, ['a', 'b'], { x: 24, y: 24 }, () => 'copy-' + (++id));
  assert.equal(result.document.nodes.length, 5);
  assert.equal(result.document.edges.length, 3);
  assert.deepEqual(result.clonedNodeIds, ['copy-1', 'copy-2']);
  assert.equal(result.document.edges[2].from, 'copy-1');
  assert.equal(result.document.edges[2].to, 'copy-2');
  assert.equal(result.document.edges[2].label, 'Sim');
  assert.equal(result.document.nodes[3].x, 34);
  assert.equal(result.document.nodes[3].y, 44);
});


test('editor exposes multi-selection, area selection, batch actions and keyboard safeguards', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  for (const control of ['multiSelect', 'areaSelect', 'alignLeft', 'alignCenterX', 'alignRight', 'alignTop', 'alignCenterY', 'alignBottom', 'distributeH', 'distributeV', 'duplicate', 'copy', 'paste']) {
    assert.ok(source.includes('id="' + control + '"'), 'missing editor control: ' + control);
  }
  assert.ok(source.includes('drag.positions.forEach'), 'multi-selection drag should move each selected node');
  assert.ok(source.includes('function pasteSelection()'), 'paste action should be wired');
  assert.ok(source.includes("tag==='input'||tag==='textarea'||tag==='select'"), 'keyboard shortcuts must not intercept editable fields');
  assert.ok(source.includes('selectedIds.clear()'), 'selection should be reset when changing documents or loading templates');
});

test('rejects unknown alignment and distribution modes', () => {
  const nodes = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 100 }];
  assert.throws(() => operations.alignNodes(nodes, ['a', 'b'], 'diagonal'), /alignment/i);
  assert.throws(() => operations.distributeNodes(nodes, ['a', 'b'], 'diagonal'), /axis/i);
});


test('area selection disables touch panning and pointer cancellation cleans up gestures', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  assert.ok(source.includes('.board.area-select-mode{touch-action:none}'));
  assert.ok(source.includes("window.addEventListener('pointercancel'"));
  assert.ok(source.includes("$('board').classList.toggle('area-select-mode',areaSelectMode)"));
});


test('normalizes configurable connector anchors and routing styles', () => {
  const configured = model.normalizeDocument({ id: 'routes', nodes: [{ id: 'a' }, { id: 'b' }], edges: [
    { id: 'e1', from: 'a', to: 'b', fromPort: 'left', toPort: 'right', routing: 'orthogonal' },
    { id: 'e2', from: 'a', to: 'b', fromPort: 'invalid', toPort: 'bad', routing: 'invalid' },
  ] });
  assert.deepEqual([configured.edges[0].fromPort, configured.edges[0].toPort, configured.edges[0].routing], ['left', 'right', 'orthogonal']);
  assert.deepEqual([configured.edges[1].fromPort, configured.edges[1].toPort, configured.edges[1].routing], ['bottom', 'top', 'curve']);
});

test('editor exposes manual connection anchors and three routing styles', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  for (const control of ['fromAnchor', 'toAnchor', 'edgeRouting', 'toggleRoute']) {
    assert.ok(source.includes('id="' + control + '"'), 'missing connector control: ' + control);
  }
  assert.ok(source.includes('function nearestPort('));
  assert.ok(source.includes("edge.routing==='orthogonal'"));
  assert.ok(source.includes("edge.routing==='straight'"));
});


test('connection mode resets when switching documents or replacing a workspace', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  assert.ok(source.includes("connectMode=false;connectSource=null;$('connect').classList.remove('active')"));
});


test('deleting or restoring nodes cannot leave a stale connector source selected', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  assert.ok(source.includes("if(connectSource&&ids.has(connectSource)){connectSource=null;connectMode=false;$('connect').classList.remove('active')}"));
  assert.ok(source.includes("workspace=previous;connectMode=false;connectSource=null"));
  assert.ok(source.includes("workspace=next;connectMode=false;connectSource=null"));
});


test('normalizes and persists lanes, lock state and lane membership', () => {
  const doc = model.normalizeDocument({ id: 'lanes', nodes: [
    { id: 'a', locked: true, laneId: 'lane-a' },
    { id: 'b', locked: false, laneId: 'missing' },
  ], lanes: [{ id: 'lane-a', title: 'Atendimento', x: 20, y: 40, width: 900, height: 180 }] });
  assert.equal(doc.nodes[0].locked, true);
  assert.equal(doc.nodes[0].laneId, 'lane-a');
  assert.equal(doc.nodes[1].laneId, null);
  assert.equal(doc.lanes[0].title, 'Atendimento');
});

test('creates and removes lanes without deleting their nodes', () => {
  let doc = model.normalizeDocument({ id: 'lanes', nodes: [{ id: 'a', laneId: 'lane-1' }] });
  doc = model.createLane(doc, { id: 'lane-1', title: 'Operação' });
  assert.equal(doc.lanes.length, 1);
  assert.equal(doc.lanes[0].title, 'Operação');
  doc = model.removeLane(doc, 'lane-1');
  assert.equal(doc.lanes.length, 0);
  assert.equal(doc.nodes[0].laneId, null);
});

test('locks and assigns only selected nodes to valid lanes', () => {
  let doc = model.normalizeDocument({ id: 'lanes', nodes: [{ id: 'a' }, { id: 'b' }], lanes: [{ id: 'lane-1' }] });
  doc = model.setNodesLocked(doc, ['a'], true);
  doc = model.assignNodesToLane(doc, ['b'], 'lane-1');
  assert.equal(doc.nodes[0].locked, true);
  assert.equal(doc.nodes[0].laneId, null);
  assert.equal(doc.nodes[1].laneId, 'lane-1');
  assert.ok(doc.nodes[1].y >= doc.lanes[0].y + 36 && doc.nodes[1].y <= doc.lanes[0].y + doc.lanes[0].height - doc.nodes[1].height - 10);
  assert.throws(() => model.assignNodesToLane(doc, ['a'], 'missing'), /Lane/);
});

test('editor exposes lane and lock controls and protects locked shapes', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  for (const control of ['lockSelection', 'unlockSelection', 'createLane', 'assignLane', 'removeLane']) {
    assert.ok(source.includes('id="' + control + '"'));
  }
  assert.ok(source.includes("if(n.locked){e.preventDefault();e.stopPropagation();status('Forma bloqueada."));
  assert.ok(source.includes('function lockSelection(value)'));
  assert.ok(source.includes("class','lane'"));
});


test('locked nodes remain selectable for unlocking and cannot be dragged or deleted', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  assert.ok(source.includes("if(!n.locked)drag={ids:Array.from(selectedIds)"));
  assert.ok(source.includes("var ids=new Set(d.nodes.filter(function(n){return selectedIds.has(n.id)&&!n.locked})"));
  assert.ok(source.includes("Desbloqueie para redimensionar."));
  assert.ok(source.includes("Desbloqueie as formas antes de duplicar"));
});


test('assigning selected nodes to a lane moves them inside its visible bounds', () => {
  const doc = model.normalizeDocument({ id: 'lane-bounds', nodes: [{ id: 'a', x: 2100, y: 900, width: 156, height: 72 }], lanes: [{ id: 'lane-a', x: 40, y: 80, width: 900, height: 190 }] });
  const assigned = model.assignNodesToLane(doc, ['a'], 'lane-a');
  assert.ok(assigned.nodes[0].x >= 52 && assigned.nodes[0].x + assigned.nodes[0].width <= 928);
  assert.ok(assigned.nodes[0].y >= 116 && assigned.nodes[0].y + assigned.nodes[0].height <= 260);
});


test('new empty documents initialize an empty lanes collection', () => {
  const doc = model.createEmptyDocument('empty-lanes');
  assert.deepEqual(doc.lanes, []);
});


test('embedded WebView defines lane and lock helpers without relying on native module scope', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../src/components/FlowDiagramDocument.ts'), 'utf8');
  for (const helper of ['function createLane(doc,lane)', 'function setNodesLocked(doc,ids,locked)', 'function assignNodesToLane(doc,ids,laneId)', 'function removeLane(doc,laneId)']) {
    assert.ok(source.includes(helper), 'missing WebView helper: ' + helper);
  }
  assert.ok(!source.includes("import { createLane, setNodesLocked, assignNodesToLane, removeLane }"));
});
