'use strict';

const NODE_TYPES = new Set(['start', 'process', 'decision', 'input', 'document', 'database', 'connector', 'note']);
const PORTS = new Set(['top', 'right', 'bottom', 'left']);
const ROUTINGS = new Set(['curve', 'orthogonal', 'straight']);
const LANE_DEFAULTS = { x: 40, y: 80, width: 2200, height: 190 };
const DEFAULT_SIZE = { width: 156, height: 72 };

function finite(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function safeText(value, fallback = '') {
  return typeof value === 'string' ? value.slice(0, 500) : fallback;
}
function createEmptyDocument(id = `flow-${Date.now()}`, title = 'Novo fluxograma') {
  return { schemaVersion: 1, id, title, updatedAt: Date.now(), nodes: [], edges: [], lanes: [] };
}
function normalizeDocument(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const nodes = [];
  const ids = new Set();
  for (const item of Array.isArray(source.nodes) ? source.nodes : []) {
    if (!item || typeof item !== 'object') continue;
    const id = safeText(item.id);
    if (!id || ids.has(id)) continue;
    ids.add(id);
    nodes.push({
      id,
      type: NODE_TYPES.has(item.type) ? item.type : 'process',
      x: finite(item.x, 80),
      y: finite(item.y, 80),
      width: Math.max(88, Math.min(420, finite(item.width, DEFAULT_SIZE.width))),
      height: Math.max(48, Math.min(260, finite(item.height, DEFAULT_SIZE.height))),
      text: safeText(item.text, 'Etapa'),
      locked: item.locked === true,
      laneId: typeof item.laneId === 'string' ? item.laneId : null,
    });
  }
  const edgeIds = new Set();
  const edges = [];
  for (const item of Array.isArray(source.edges) ? source.edges : []) {
    if (!item || typeof item !== 'object') continue;
    const id = safeText(item.id), from = safeText(item.from), to = safeText(item.to);
    if (!id || edgeIds.has(id) || !ids.has(from) || !ids.has(to) || from === to) continue;
    edgeIds.add(id);
    edges.push({ id, from, to, fromPort: PORTS.has(item.fromPort) ? item.fromPort : 'bottom', toPort: PORTS.has(item.toPort) ? item.toPort : 'top', routing: ROUTINGS.has(item.routing) ? item.routing : 'curve', label: safeText(item.label) });
  }
  const laneIds = new Set();
  const lanes = (Array.isArray(source.lanes) ? source.lanes : []).filter((lane) => lane && typeof lane.id === 'string' && lane.id && !laneIds.has(lane.id) && (laneIds.add(lane.id), true)).map((lane) => ({ id: lane.id.slice(0, 120), title: safeText(lane.title, 'Raia').slice(0, 80) || 'Raia', x: Math.max(0, finite(lane.x, LANE_DEFAULTS.x)), y: Math.max(0, finite(lane.y, LANE_DEFAULTS.y)), width: Math.max(400, Math.min(5000, finite(lane.width, LANE_DEFAULTS.width))), height: Math.max(100, Math.min(1000, finite(lane.height, LANE_DEFAULTS.height))) }));
  const validLaneIds = new Set(lanes.map((lane) => lane.id));
  nodes.forEach((node) => { if (!validLaneIds.has(node.laneId)) node.laneId = null; });
  return { schemaVersion: 1, id: safeText(source.id, `flow-${Date.now()}`), title: safeText(source.title, 'Novo fluxograma'), updatedAt: finite(source.updatedAt, Date.now()), nodes, edges, lanes };
}
function addNode(document, node) {
  const doc = normalizeDocument(document);
  if (!node || typeof node.id !== 'string' || !node.id.trim()) throw new TypeError('Node id is required');
  if (doc.nodes.some((item) => item.id === node.id)) throw new TypeError('Node id already exists');
  return normalizeDocument({ ...doc, nodes: [...doc.nodes, { ...DEFAULT_SIZE, x: 80, y: 80, type: 'process', text: 'Etapa', ...node }] });
}
function updateNode(document, id, patch) {
  const doc = normalizeDocument(document);
  return normalizeDocument({ ...doc, nodes: doc.nodes.map((node) => node.id === id ? { ...node, ...patch, id: node.id } : node) });
}
function removeNode(document, id) {
  const doc = normalizeDocument(document);
  return normalizeDocument({ ...doc, nodes: doc.nodes.filter((node) => node.id !== id), edges: doc.edges.filter((edge) => edge.from !== id && edge.to !== id) });
}
function addEdge(document, edge) {
  const doc = normalizeDocument(document);
  if (!edge || typeof edge.id !== 'string' || !edge.id.trim()) throw new TypeError('Edge id is required');
  if (doc.edges.some((item) => item.id === edge.id)) throw new TypeError('Edge id already exists');
  if (edge.from === edge.to || !doc.nodes.some((node) => node.id === edge.from) || !doc.nodes.some((node) => node.id === edge.to)) throw new TypeError('Edge endpoints must be two different existing nodes');
  return normalizeDocument({ ...doc, edges: [...doc.edges, { fromPort: 'bottom', toPort: 'top', routing: 'curve', label: '', ...edge }] });
}
function removeEdge(document, id) {
  const doc = normalizeDocument(document);
  return normalizeDocument({ ...doc, edges: doc.edges.filter((edge) => edge.id !== id) });
}
function normalizeWorkspace(raw) {
  let source = raw;
  if (typeof source === 'string') {
    try { source = JSON.parse(source); }
    catch { throw new TypeError('Arquivo JSON inválido'); }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new TypeError('Arquivo não contém um diagrama ou backup Nexus Flow');
  }
  if (source.schemaVersion !== undefined && source.schemaVersion !== 1) {
    throw new TypeError('Versão de backup não suportada');
  }
  const inputDocuments = Array.isArray(source.documents)
    ? source.documents
    : Array.isArray(source.nodes) ? [source] : null;
  if (!inputDocuments || inputDocuments.length === 0) {
    throw new TypeError('Arquivo não contém um diagrama ou backup Nexus Flow');
  }
  const seen = new Set();
  const documents = inputDocuments.map(normalizeDocument).filter((doc) => {
    if (seen.has(doc.id)) return false;
    seen.add(doc.id);
    return true;
  });
  if (documents.length === 0) {
    throw new TypeError('Backup não contém documentos válidos');
  }
  const activeDocumentId = documents.some((doc) => doc.id === source.activeDocumentId)
    ? source.activeDocumentId
    : documents[0].id;
  return { schemaVersion: 1, activeDocumentId, documents };
}

function mergeWorkspaces(currentRaw, importedRaw) {
  const current = normalizeWorkspace(currentRaw);
  const imported = normalizeWorkspace(importedRaw);
  const usedIds = new Set(current.documents.map((doc) => doc.id));
  const importedIdMap = new Map();
  const importedDocuments = imported.documents.map((doc, index) => {
    let id = doc.id;
    if (usedIds.has(id)) {
      id = `flow-import-${Date.now()}-${index}`;
      while (usedIds.has(id)) id += '-copy';
    }
    usedIds.add(id);
    importedIdMap.set(doc.id, id);
    return id === doc.id ? doc : { ...doc, id };
  });
  return {
    schemaVersion: 1,
    activeDocumentId: importedIdMap.get(imported.activeDocumentId) || importedDocuments[0].id,
    documents: [...current.documents, ...importedDocuments],
  };
}

function normalizeRasterExport(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new TypeError('Dados de exportação inválidos');
  }
  const mimeType = payload.mimeType;
  if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') {
    throw new TypeError('Formato de imagem não suportado');
  }
  const base64 = payload.base64;
  const pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (typeof base64 !== 'string' || base64.length === 0 || !pattern.test(base64)) {
    throw new TypeError('Conteúdo de imagem inválido');
  }
  return {
    title: safeText(payload.title, 'fluxograma') || 'fluxograma',
    mimeType,
    base64,
    extension: mimeType === 'image/jpeg' ? 'jpg' : 'png',
  };
}

function serializeDocument(document) {
  return JSON.stringify(normalizeDocument(document));
}
function createLane(document, lane) {
  const doc = normalizeDocument(document);
  if (!lane || typeof lane.id !== 'string' || !lane.id.trim()) throw new TypeError('Lane id is required');
  if (doc.lanes.some((item) => item.id === lane.id)) throw new TypeError('Lane id already exists');
  const index = doc.lanes.length;
  return normalizeDocument({ ...doc, lanes: [...doc.lanes, { ...LANE_DEFAULTS, title: `Raia ${index + 1}`, ...lane, y: LANE_DEFAULTS.y + index * (LANE_DEFAULTS.height + 18) }] });
}
function setNodesLocked(document, ids, locked) {
  const doc = normalizeDocument(document), selected = new Set(ids);
  return normalizeDocument({ ...doc, nodes: doc.nodes.map((node) => selected.has(node.id) ? { ...node, locked: Boolean(locked) } : node) });
}
function assignNodesToLane(document, ids, laneId) {
  const doc = normalizeDocument(document);
  if (laneId !== null && !doc.lanes.some((lane) => lane.id === laneId)) throw new TypeError('Lane does not exist');
  const selected = new Set(ids);
  const lane = laneId === null ? null : doc.lanes.find((item) => item.id === laneId);
  return normalizeDocument({ ...doc, nodes: doc.nodes.map((node) => {
    if (!selected.has(node.id)) return node;
    if (!lane) return { ...node, laneId: null };
    const width = node.width || DEFAULT_SIZE.width, height = node.height || DEFAULT_SIZE.height;
    return { ...node, laneId, x: Math.max(lane.x + 12, Math.min(lane.x + lane.width - width - 12, node.x)), y: Math.max(lane.y + 36, Math.min(lane.y + lane.height - height - 10, node.y)) };
  }) });
}
function removeLane(document, laneId) {
  const doc = normalizeDocument(document);
  return normalizeDocument({ ...doc, lanes: doc.lanes.filter((lane) => lane.id !== laneId), nodes: doc.nodes.map((node) => node.laneId === laneId ? { ...node, laneId: null } : node) });
}
module.exports = { NODE_TYPES: [...NODE_TYPES], createEmptyDocument, normalizeDocument, normalizeWorkspace, mergeWorkspaces, normalizeRasterExport, addNode, updateNode, removeNode, addEdge, removeEdge, createLane, setNodesLocked, assignNodesToLane, removeLane, serializeDocument };
