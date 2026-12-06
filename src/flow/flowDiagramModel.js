'use strict';

const NODE_TYPES = new Set(['start', 'process', 'decision', 'input', 'document', 'database', 'connector', 'note']);
const DEFAULT_SIZE = { width: 156, height: 72 };

function createEmptyDocument(id = `flow-${Date.now()}`, title = 'Novo fluxograma') {
  return { schemaVersion: 1, id, title, updatedAt: Date.now(), nodes: [], edges: [] };
}

function safeText(value, fallback = '') {
  return typeof value === 'string' ? value.slice(0, 500) : fallback;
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
    const type = NODE_TYPES.has(item.type) ? item.type : 'process';
    nodes.push({
      id,
      type,
      x: finite(item.x, 80),
      y: finite(item.y, 80),
      width: Math.max(88, Math.min(420, finite(item.width, DEFAULT_SIZE.width))),
      height: Math.max(48, Math.min(260, finite(item.height, DEFAULT_SIZE.height))),
      text: safeText(item.text, 'Etapa'),
    });
  }
  const edgeIds = new Set();
  const edges = [];
  for (const item of Array.isArray(source.edges) ? source.edges : []) {
    if (!item || typeof item !== 'object') continue;
    const id = safeText(item.id);
    const from = safeText(item.from);
    const to = safeText(item.to);
    if (!id || edgeIds.has(id) || !ids.has(from) || !ids.has(to) || from === to) continue;
    edgeIds.add(id);
    edges.push({
      id,
      from,
      to,
      fromPort: safeText(item.fromPort, 'bottom'),
      toPort: safeText(item.toPort, 'top'),
      label: safeText(item.label),
    });
  }
  return {
    schemaVersion: 1,
    id: safeText(source.id, `flow-${Date.now()}`),
    title: safeText(source.title, 'Novo fluxograma'),
    updatedAt: finite(source.updatedAt, Date.now()),
    nodes,
    edges,
  };
}

function finite(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function addNode(document, node) {
  const doc = normalizeDocument(document);
  if (!node || typeof node.id !== 'string' || !node.id.trim()) throw new TypeError('Node id is required');
  if (doc.nodes.some((item) => item.id === node.id)) throw new TypeError('Node id already exists');
  return normalizeDocument({ ...doc, nodes: [...doc.nodes, { ...DEFAULT_SIZE, x: 80, y: 80, type: 'process', text: 'Etapa', ...node }] });
}

function updateNode(document, id, patch) {
  const doc = normalizeDocument(document);
  if (!doc.nodes.some((node) => node.id === id)) return doc;
  return normalizeDocument({
    ...doc,
    nodes: doc.nodes.map((node) => node.id === id ? { ...node, ...patch, id: node.id } : node),
  });
}

function removeNode(document, id) {
  const doc = normalizeDocument(document);
  return normalizeDocument({
    ...doc,
    nodes: doc.nodes.filter((node) => node.id !== id),
    edges: doc.edges.filter((edge) => edge.from !== id && edge.to !== id),
  });
}

function addEdge(document, edge) {
  const doc = normalizeDocument(document);
  if (!edge || typeof edge.id !== 'string' || !edge.id.trim()) throw new TypeError('Edge id is required');
  if (doc.edges.some((item) => item.id === edge.id)) throw new TypeError('Edge id already exists');
  if (edge.from === edge.to || !doc.nodes.some((node) => node.id === edge.from) || !doc.nodes.some((node) => node.id === edge.to)) {
    throw new TypeError('Edge endpoints must be two different existing nodes');
  }
  return normalizeDocument({ ...doc, edges: [...doc.edges, { fromPort: 'bottom', toPort: 'top', label: '', ...edge }] });
}

function removeEdge(document, id) {
  const doc = normalizeDocument(document);
  return normalizeDocument({ ...doc, edges: doc.edges.filter((edge) => edge.id !== id) });
}

function serializeDocument(document) {
  return JSON.stringify(normalizeDocument(document));
}

module.exports = { NODE_TYPES: [...NODE_TYPES], createEmptyDocument, normalizeDocument, addNode, updateNode, removeNode, addEdge, removeEdge, serializeDocument };
