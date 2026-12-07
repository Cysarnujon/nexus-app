'use strict';

function dimensions(node) {
  return {
    width: Number.isFinite(node.width) ? node.width : 156,
    height: Number.isFinite(node.height) ? node.height : 72,
  };
}

function selectedIndexes(nodes, ids) {
  const selected = new Set(Array.isArray(ids) ? ids : []);
  return nodes.map((node, index) => selected.has(node.id) ? index : -1).filter(index => index >= 0);
}

function alignNodes(nodes, ids, mode) {
  const indexes = selectedIndexes(nodes, ids);
  if (indexes.length < 2) return nodes.map(node => ({ ...node }));
  const bounds = indexes.map(index => {
    const node = nodes[index], size = dimensions(node);
    return { left: node.x, top: node.y, right: node.x + size.width, bottom: node.y + size.height };
  });
  const minLeft = Math.min(...bounds.map(item => item.left));
  const maxRight = Math.max(...bounds.map(item => item.right));
  const minTop = Math.min(...bounds.map(item => item.top));
  const maxBottom = Math.max(...bounds.map(item => item.bottom));
  const centerX = (minLeft + maxRight) / 2;
  const centerY = (minTop + maxBottom) / 2;
  if (!['left', 'centerX', 'right', 'top', 'centerY', 'bottom'].includes(mode)) {
    throw new TypeError('Unsupported alignment mode');
  }
  const result = nodes.map(node => ({ ...node }));
  indexes.forEach(index => {
    const node = result[index], size = dimensions(node);
    if (mode === 'left') node.x = minLeft;
    else if (mode === 'centerX') node.x = centerX - size.width / 2;
    else if (mode === 'right') node.x = maxRight - size.width;
    else if (mode === 'top') node.y = minTop;
    else if (mode === 'centerY') node.y = centerY - size.height / 2;
    else if (mode === 'bottom') node.y = maxBottom - size.height;
  });
  return result;
}

function distributeNodes(nodes, ids, axis) {
  if (axis !== 'horizontal' && axis !== 'vertical') throw new TypeError('Unsupported distribution axis');
  const indexes = selectedIndexes(nodes, ids);
  if (indexes.length < 3) return nodes.map(node => ({ ...node }));
  const ordered = indexes.slice().sort((a, b) => axis === 'horizontal' ? nodes[a].x - nodes[b].x : nodes[a].y - nodes[b].y);
  const first = nodes[ordered[0]], last = nodes[ordered[ordered.length - 1]];
  const dimension = axis === 'horizontal' ? 'width' : 'height';
  const position = axis === 'horizontal' ? 'x' : 'y';
  const start = first[position], end = last[position] + dimensions(last)[dimension];
  const total = ordered.reduce((sum, index) => sum + dimensions(nodes[index])[dimension], 0);
  const gap = (end - start - total) / (ordered.length - 1);
  const result = nodes.map(node => ({ ...node }));
  let cursor = start;
  ordered.forEach(index => {
    result[index][position] = cursor;
    cursor += dimensions(result[index])[dimension] + gap;
  });
  return result;
}

function translateNodes(nodes, ids, dx, dy) {
  const selected = new Set(Array.isArray(ids) ? ids : []);
  const deltaX = Number.isFinite(dx) ? dx : 0;
  const deltaY = Number.isFinite(dy) ? dy : 0;
  return nodes.map(node => selected.has(node.id)
    ? {
        ...node,
        x: Math.max(0, (Number.isFinite(node.x) ? node.x : 0) + deltaX),
        y: Math.max(0, (Number.isFinite(node.y) ? node.y : 0) + deltaY),
      }
    : { ...node });
}

function cloneSelection(document, ids, offset = { x: 24, y: 24 }, idFactory) {
  const source = document && typeof document === 'object' ? document : {};
  const selected = new Set(Array.isArray(ids) ? ids : []);
  const nodes = Array.isArray(source.nodes) ? source.nodes : [];
  const edges = Array.isArray(source.edges) ? source.edges : [];
  const chosen = nodes.filter(node => selected.has(node.id));
  if (chosen.length === 0) {
    return { document: { ...source, nodes: nodes.slice(), edges: edges.slice() }, clonedNodeIds: [] };
  }
  let sequence = 0;
  const makeId = typeof idFactory === 'function'
    ? idFactory
    : kind => kind + '-copy-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const used = new Set(nodes.map(node => node.id).concat(edges.map(edge => edge.id)));
  const nextId = (kind, oldId) => {
    let id = String(makeId(kind, oldId, sequence++));
    let suffix = 1;
    while (!id || used.has(id)) id = String(makeId(kind, oldId, sequence++)) + '-' + suffix++;
    used.add(id);
    return id;
  };
  const idMap = new Map();
  const dx = Number.isFinite(offset && offset.x) ? offset.x : 24;
  const dy = Number.isFinite(offset && offset.y) ? offset.y : 24;
  const clonedNodes = chosen.map(node => {
    const id = nextId('node', node.id);
    idMap.set(node.id, id);
    return {
      ...node,
      id,
      x: Math.max(0, (Number.isFinite(node.x) ? node.x : 0) + dx),
      y: Math.max(0, (Number.isFinite(node.y) ? node.y : 0) + dy),
    };
  });
  const clonedEdges = edges
    .filter(edge => idMap.has(edge.from) && idMap.has(edge.to))
    .map(edge => ({
      ...edge,
      id: nextId('edge', edge.id),
      from: idMap.get(edge.from),
      to: idMap.get(edge.to),
    }));
  return {
    document: { ...source, nodes: nodes.concat(clonedNodes), edges: edges.concat(clonedEdges) },
    clonedNodeIds: clonedNodes.map(node => node.id),
  };
}

module.exports = { dimensions, selectedIndexes, alignNodes, distributeNodes, translateNodes, cloneSelection };
