import { makeId } from '../editor/blocks';

export type MapLayoutMode =
  | 'radial'
  | 'tree_right'
  | 'org_down'
  | 'balanced'
  | 'timeline'
  | 'fishbone'
  | 'spiral'
  | 'orbit'
  | 'manual'
  | 'tree_left'
  | 'org_right'
  | 'grid'
  | 'concentric';

export type MapThemeKey =
  | 'obsidian'
  | 'ocean'
  | 'forest'
  | 'sunset'
  | 'neon'
  | 'paper'
  | 'royal'
  | 'minimal';

export type NodeShape =
  | 'rounded'
  | 'ellipse'
  | 'diamond'
  | 'hexagon'
  | 'cloud'
  | 'star'
  | 'heart'
  | 'underline'
  | 'rectangle';

export type LineStyle =
  | 'curved'
  | 'tapered'
  | 'straight'
  | 'dashed'
  | 'animated';

export interface NodeTodo {
  id: string;
  text: string;
  done: boolean;
}

export interface MindMapChartItem {
  id: string;
  label: string;
  value: number;
}

export interface MindMapNode {
  id: string;
  parentId: string | null;
  title: string;
  emoji?: string;
  shape: NodeShape;
  fillColor: string;
  textColor: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  x: number;
  y: number;
  collapsed?: boolean;
  notes?: string;
  todos?: NodeTodo[];
  imageUri?: string;
  audioUri?: string;
  videoUri?: string;
  attachmentUri?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  tableData?: string[][];
  chartData?: MindMapChartItem[];
  chartType?: 'bar' | 'progress' | 'list';
  url?: string;
  connLabel?: string;
  summary?: string;
  tags?: string[];
  marker?: 'star' | 'important' | 'warning' | 'done';
  linkedMapId?: string;
}

export interface MindMapConnection {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  label?: string;
  color?: string;
  style?: 'solid' | 'dashed';
  arrow?: boolean;
  width?: number;
  route?: 'curved' | 'straight' | 'angular';
}

export interface MindMapNodeGroup {
  id: string;
  name: string;
  color: string;
  collapsed?: boolean;
  /** Original per-node collapse flags, restored when the group is expanded. */
  previousCollapsedStates?: Record<string, boolean>;
}

export interface MindMapZone {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface MindMapDoc {
  id: string;
  title: string;
  theme: MapThemeKey;
  layout: MapLayoutMode;
  lineStyle: LineStyle;
  nodes: MindMapNode[];
  connections?: MindMapConnection[];
  nodeGroups?: MindMapNodeGroup[];
  nodeFavorites?: string[];
  zones?: MindMapZone[];
  updatedAt: number;
}

export const MAP_THEMES: Record<
  MapThemeKey,
  {
    label: string;
    canvasBg: string;
    gridColor: string;
    lineColor: string;
    rootFill: string;
    branchColors: string[];
    defaultText: string;
  }
> = {
  obsidian: {
    label: 'Obsidian Dark',
    canvasBg: '#090D16',
    gridColor: '#1E293B',
    lineColor: '#6366F1',
    rootFill: '#4F46E5',
    branchColors: ['#0284C7', '#059669', '#D97706', '#9333EA', '#E11D48'],
    defaultText: '#FFFFFF',
  },
  ocean: {
    label: 'Oceano Profundo',
    canvasBg: '#061A2E',
    gridColor: '#123456',
    lineColor: '#38BDF8',
    rootFill: '#0284C7',
    branchColors: ['#0EA5E9', '#06B6D4', '#14B8A6', '#3B82F6', '#6366F1'],
    defaultText: '#FFFFFF',
  },
  forest: {
    label: 'Floresta Zen',
    canvasBg: '#061F18',
    gridColor: '#123D30',
    lineColor: '#34D399',
    rootFill: '#059669',
    branchColors: ['#10B981', '#14B8A6', '#84CC16', '#0D9488', '#22C55E'],
    defaultText: '#FFFFFF',
  },
  sunset: {
    label: 'Pôr do Sol',
    canvasBg: '#1E1118',
    gridColor: '#3B202E',
    lineColor: '#FB923C',
    rootFill: '#EA580C',
    branchColors: ['#F97316', '#EC4899', '#F59E0B', '#EF4444', '#A855F7'],
    defaultText: '#FFFFFF',
  },
  neon: {
    label: 'Neon Cyber',
    canvasBg: '#05050A',
    gridColor: '#1C1B33',
    lineColor: '#E879F9',
    rootFill: '#A21CAF',
    branchColors: ['#06B6D4', '#EC4899', '#8B5CF6', '#22D3EE', '#F43F5E'],
    defaultText: '#FFFFFF',
  },
  paper: {
    label: 'Papel Claro',
    canvasBg: '#F8FAFC',
    gridColor: '#CBD5E1',
    lineColor: '#4F46E5',
    rootFill: '#4F46E5',
    branchColors: ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DC2626'],
    defaultText: '#FFFFFF',
  },
  royal: {
    label: 'Roxo Real',
    canvasBg: '#160B29',
    gridColor: '#2E1854',
    lineColor: '#C084FC',
    rootFill: '#7C3AED',
    branchColors: ['#9333EA', '#6366F1', '#EC4899', '#A855F7', '#3B82F6'],
    defaultText: '#FFFFFF',
  },
  minimal: {
    label: 'Minimal Mono',
    canvasBg: '#18181B',
    gridColor: '#27272A',
    lineColor: '#A1A1AA',
    rootFill: '#3F3F46',
    branchColors: ['#52525B', '#71717A', '#3F3F46', '#52525B', '#71717A'],
    defaultText: '#FFFFFF',
  },
};

export const NODE_SHAPES: { key: NodeShape; label: string; icon: string }[] = [
  { key: 'rounded', label: 'Retângulo', icon: '▭' },
  { key: 'ellipse', label: 'Elipse', icon: '⬭' },
  { key: 'diamond', label: 'Losango', icon: '◆' },
  { key: 'hexagon', label: 'Hexágono', icon: '⬡' },
  { key: 'cloud', label: 'Nuvem', icon: '☁' },
  { key: 'star', label: 'Estrela', icon: '★' },
  { key: 'heart', label: 'Coração', icon: '♥' },
  { key: 'underline', label: 'Ramo', icon: '▁' },
];

export const LINE_STYLES: { key: LineStyle; label: string }[] = [
  { key: 'curved', label: 'Curva Bézier' },
  { key: 'tapered', label: 'Orgânica Afilada' },
  { key: 'straight', label: 'Linha Reta' },
  { key: 'dashed', label: 'Tracejada' },
  { key: 'animated', label: 'Animada ⚡' },
];

export const LAYOUT_MODES: { key: MapLayoutMode; label: string }[] = [
  { key: 'radial', label: 'Radial 360°' },
  { key: 'orbit', label: 'Órbita' },
  { key: 'spiral', label: 'Espiral' },
  { key: 'balanced', label: 'Balanceado' },
  { key: 'tree_right', label: 'Árvore Direita' },
  { key: 'org_down', label: 'Organograma' },
  { key: 'timeline', label: 'Linha do tempo' },
  { key: 'fishbone', label: 'Espinha de peixe' },
  { key: 'manual', label: 'Manual Livre' },
  { key: 'tree_left', label: 'Árvore Esquerda' },
  { key: 'org_right', label: 'Organograma Horizontal' },
  { key: 'grid', label: 'Grade Hierárquica' },
  { key: 'concentric', label: 'Círculos Concêntricos' },
];

export const COLOR_SWATCHES = [
  '#4F46E5',
  '#0284C7',
  '#059669',
  '#D97706',
  '#DC2626',
  '#9333EA',
  '#EC4899',
  '#334155',
];

export const EMOJI_PRESETS = ['💡', '🎯', '🚀', '📚', '💰', '🔥', '✅', '🧠', '🎨', '⚡'];

export function toggleMindMapGroupCollapsed(
  nodes: MindMapNode[],
  groups: MindMapNodeGroup[],
  groupId: string,
): { nodes: MindMapNode[]; groups: MindMapNodeGroup[] } {
  const group = groups.find((item) => item.id === groupId);
  if (!group) return { nodes, groups };
  const memberIds = new Set(nodes
    .filter((node) => (node as MindMapNode & { groupId?: string }).groupId === groupId)
    .map((node) => node.id));
  if (!memberIds.size) return { nodes, groups };
  const expanding = !!group.collapsed;
  const previous = group.previousCollapsedStates ?? {};
  const nextNodes = nodes.map((node) => {
    if (!memberIds.has(node.id)) return node;
    if (!expanding) return { ...node, collapsed: true };
    return { ...node, collapsed: previous[node.id] ?? false };
  });
  const nextGroups = groups.map((item) => {
    if (item.id !== groupId) return item;
    if (expanding) {
      const { previousCollapsedStates: _saved, ...rest } = item;
      return { ...rest, collapsed: false };
    }
    return {
      ...item,
      collapsed: true,
      previousCollapsedStates: Object.fromEntries(
        nodes.filter((node) => memberIds.has(node.id)).map((node) => [node.id, !!node.collapsed])
      ),
    };
  });
  return { nodes: nextNodes, groups: nextGroups };
}

export function getVisibleNodeIds(nodes: MindMapNode[]): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const visible = new Set<string>();
  for (const n of nodes) {
    let ok = true;
    let cur: MindMapNode | undefined = n;
    const guard = new Set<string>();
    while (cur && cur.parentId) {
      if (guard.has(cur.id)) { ok = false; break; }
      guard.add(cur.id);
      const p = byId.get(cur.parentId);
      if (!p || p.collapsed) { ok = false; break; }
      cur = p;
    }
    if (ok) visible.add(n.id);
  }
  return visible;
}

export function getDescendantNodeIds(nodes: MindMapNode[], nodeId: string): Set<string> {
  const children = new Map<string, string[]>();
  nodes.forEach((node) => {
    if (!node.parentId) return;
    const list = children.get(node.parentId) ?? [];
    list.push(node.id);
    children.set(node.parentId, list);
  });
  const visited = new Set<string>([nodeId]);
  const descendants = new Set<string>();
  const queue = [...(children.get(nodeId) ?? [])];
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    descendants.add(id);
    (children.get(id) ?? []).forEach((childId) => queue.push(childId));
  }
  return descendants;
}

export function canReparentMindMapNode(nodes: MindMapNode[], nodeId: string, nextParentId: string): boolean {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node || node.parentId === null || nodeId === nextParentId) return false;
  if (!nodes.some((item) => item.id === nextParentId)) return false;
  return !getDescendantNodeIds(nodes, nodeId).has(nextParentId);
}

function depthOfNode(node: MindMapNode, nodes: MindMapNode[]): number {
  const byId = new Map(nodes.map((item) => [item.id, item]));
  let depth = 0;
  let current: MindMapNode | undefined = node;
  const seen = new Set<string>();
  while (current?.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    current = byId.get(current.parentId);
    if (current) depth += 1;
  }
  return depth;
}

export function computeAutoLayout(
  rawNodes: MindMapNode[],
  layout: MapLayoutMode
): MindMapNode[] {
  if (layout === 'manual' || rawNodes.length === 0) return rawNodes;

  const nodes = rawNodes.map((n) => ({ ...n }));
  const visibleSet = getVisibleNodeIds(nodes);
  const root = nodes.find((n) => n.parentId === null) ?? nodes[0];
  if (!root) return nodes;

  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) {
    if (n.parentId && visibleSet.has(n.id)) {
      const list = childrenMap.get(n.parentId) ?? [];
      list.push(n);
      childrenMap.set(n.parentId, list);
    }
  }

  const weightMemo = new Map<string, number>();
  const getWeight = (id: string, visiting = new Set<string>()): number => {
    if (weightMemo.has(id)) return weightMemo.get(id)!;
    if (visiting.has(id)) return 1;
    const next = new Set(visiting); next.add(id);
    const ch = childrenMap.get(id) ?? [];
    if (ch.length === 0) { weightMemo.set(id, 1); return 1; }
    const sum = ch.reduce((acc, c) => acc + getWeight(c.id, next), 0);
    weightMemo.set(id, sum);
    return sum;
  };

  root.x = 0;
  root.y = 0;

  if (layout === 'radial') {
    const radialVisited = new Set<string>();
    const placeRadial = (
      node: MindMapNode,
      startAngle: number,
      endAngle: number,
      depth: number
    ) => {
      if (radialVisited.has(node.id)) return;
      radialVisited.add(node.id);
      const ch = childrenMap.get(node.id) ?? [];
      if (ch.length === 0) return;
      const totalW = ch.reduce((acc, c) => acc + getWeight(c.id), 0);
      const radius = depth === 1 ? 210 : 170 + depth * 125;
      let cursor = startAngle;

      for (const child of ch) {
        const w = getWeight(child.id);
        const span = ((endAngle - startAngle) * w) / Math.max(1, totalW);
        const midAngle = cursor + span / 2;
        child.x = Math.round(radius * Math.cos(midAngle));
        child.y = Math.round(radius * Math.sin(midAngle));
        placeRadial(child, cursor, cursor + span, depth + 1);
        cursor += span;
      }
    };
    placeRadial(root, -Math.PI, Math.PI, 1);
  } else if (layout === 'tree_right') {
    const stepX = 215;
    const stepY = 74;
    const rightVisited = new Set<string>();
    const placeRight = (node: MindMapNode, depth: number, topY: number): number => {
      if (rightVisited.has(node.id)) return stepY;
      rightVisited.add(node.id);
      const ch = childrenMap.get(node.id) ?? [];
      if (ch.length === 0) {
        node.x = depth * stepX;
        node.y = topY;
        return stepY;
      }
      let curY = topY;
      const childYs: number[] = [];
      for (const child of ch) {
        const h = placeRight(child, depth + 1, curY);
        childYs.push(child.y);
        curY += h;
      }
      node.x = depth * stepX;
      node.y = Math.round((childYs[0] + childYs[childYs.length - 1]) / 2);
      return curY - topY;
    };
    placeRight(root, 0, -((getWeight(root.id) * stepY) / 2));
  } else if (layout === 'org_down') {
    const stepX = 165;
    const stepY = 125;
    const downVisited = new Set<string>();
    const placeDown = (node: MindMapNode, depth: number, leftX: number): number => {
      if (downVisited.has(node.id)) return stepX;
      downVisited.add(node.id);
      const ch = childrenMap.get(node.id) ?? [];
      if (ch.length === 0) {
        node.x = leftX;
        node.y = depth * stepY;
        return stepX;
      }
      let curX = leftX;
      const childXs: number[] = [];
      for (const child of ch) {
        const w = placeDown(child, depth + 1, curX);
        childXs.push(child.x);
        curX += w;
      }
      node.x = Math.round((childXs[0] + childXs[childXs.length - 1]) / 2);
      node.y = depth * stepY;
      return curX - leftX;
    };
    placeDown(root, 0, -((getWeight(root.id) * stepX) / 2));
  } else if (layout === 'balanced') {
    const topChildren = childrenMap.get(root.id) ?? [];
    const rightList: MindMapNode[] = [];
    const leftList: MindMapNode[] = [];
    topChildren.forEach((c, i) => {
      if (i % 2 === 0) rightList.push(c);
      else leftList.push(c);
    });

    const stepX = 210;
    const stepY = 74;

    const balancedVisited = new Set<string>();
    const placeSide = (
      list: MindMapNode[],
      dir: 1 | -1,
      depth: number,
      startY: number
    ): number => {
      let curY = startY;
      for (const item of list) {
        if (balancedVisited.has(item.id)) continue;
        balancedVisited.add(item.id);
        const ch = childrenMap.get(item.id) ?? [];
        if (ch.length === 0) {
          item.x = dir * depth * stepX;
          item.y = curY;
          curY += stepY;
        } else {
          const beforeY = curY;
          const subH = placeSide(ch, dir, depth + 1, curY);
          item.x = dir * depth * stepX;
          item.y = Math.round((ch[0].y + ch[ch.length - 1].y) / 2);
          curY = beforeY + subH;
        }
      }
      return curY - startY;
    };

    const rightWeight = rightList.reduce((a, c) => a + getWeight(c.id), 0);
    const leftWeight = leftList.reduce((a, c) => a + getWeight(c.id), 0);
    placeSide(rightList, 1, 1, -((rightWeight * stepY) / 2));
    placeSide(leftList, -1, 1, -((leftWeight * stepY) / 2));
  } else if (layout === 'timeline' || layout === 'fishbone') {
    const topChildren = childrenMap.get(root.id) ?? [];
    const visited = new Set<string>([root.id]);
    root.x = layout === 'timeline' ? 0 : -240;
    root.y = 0;
    const placeBranch = (node: MindMapNode, depth: number, direction: number) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const children = childrenMap.get(node.id) ?? [];
      children.forEach((child, index) => {
        if (visited.has(child.id)) return;
        const nextDirection = layout === 'timeline'
          ? direction
          : (index % 2 === 0 ? direction : -direction);
        if (layout === 'timeline') {
          child.x = node.x + 230;
          child.y = node.y + (depth === 0 ? (index % 2 === 0 ? -150 : 150) : direction * 105);
        } else {
          child.x = node.x + 190;
          child.y = node.y + nextDirection * (125 + depth * 35);
        }
        placeBranch(child, depth + 1, nextDirection);
      });
    };
    topChildren.forEach((child, index) => {
      if (layout === 'timeline') {
        child.x = (index - (topChildren.length - 1) / 2) * 250;
        child.y = index % 2 === 0 ? -145 : 145;
        placeBranch(child, 1, index % 2 === 0 ? -1 : 1);
      } else {
        child.x = 0;
        child.y = index % 2 === 0 ? -150 : 150;
        placeBranch(child, 1, index % 2 === 0 ? -1 : 1);
      }
    });
  } else if (layout === 'tree_left' || layout === 'org_right' || layout === 'grid' || layout === 'concentric') {
    const visibleNodes = nodes.filter((node) => visibleSet.has(node.id));
    if (layout === 'concentric') {
      const byDepth = new Map<string, number>();
      const depthOf = (node: MindMapNode, seen = new Set<string>()): number => {
        if (!node.parentId || seen.has(node.id)) return 0;
        seen.add(node.id);
        const parent = nodes.find((item) => item.id === node.parentId);
        return parent ? depthOf(parent, seen) + 1 : 0;
      };
      visibleNodes.forEach((node) => byDepth.set(node.id, depthOf(node)));
      const levels = Math.max(1, ...Array.from(byDepth.values()));
      for (let depth = 1; depth <= levels; depth += 1) {
        const ring = visibleNodes.filter((node) => byDepth.get(node.id) === depth);
        ring.forEach((node, index) => {
          const angle = (Math.PI * 2 * index) / Math.max(1, ring.length) - Math.PI / 2;
          const radius = 170 + depth * 135;
          node.x = Math.round(Math.cos(angle) * radius);
          node.y = Math.round(Math.sin(angle) * radius);
        });
      }
    } else if (layout === 'grid') {
      const levels = new Map<number, MindMapNode[]>();
      visibleNodes.forEach((node) => {
        const depth = depthOfNode(node, nodes);
        const items = levels.get(depth) ?? [];
        items.push(node);
        levels.set(depth, items);
      });
      levels.forEach((items, depth) => items.forEach((node, index) => {
        node.x = (index - (items.length - 1) / 2) * 190;
        node.y = depth * 150;
      }));
    } else {
      const horizontal = layout === 'org_right';
      const stepPrimary = horizontal ? 230 : 190;
      const stepSecondary = horizontal ? 145 : 125;
      const visited = new Set<string>();
      const place = (node: MindMapNode, depth: number, offset: number): number => {
        if (visited.has(node.id)) return stepSecondary;
        visited.add(node.id);
        const children = childrenMap.get(node.id) ?? [];
        if (!children.length) {
          node.x = horizontal ? depth * stepPrimary : offset;
          node.y = horizontal ? offset : depth * stepPrimary;
          return stepSecondary;
        }
        let cursor = offset;
        const positions: number[] = [];
        children.forEach((child) => {
          const span = place(child, depth + 1, cursor);
          positions.push(horizontal ? child.y : child.x);
          cursor += span;
        });
        const middle = (positions[0] + positions[positions.length - 1]) / 2;
        node.x = horizontal ? depth * stepPrimary : middle;
        node.y = horizontal ? middle : depth * stepPrimary;
        return cursor - offset;
      };
      place(root, 0, -((getWeight(root.id) * stepSecondary) / 2));
      if (layout === 'tree_left') nodes.forEach((node) => { if (node.id !== root.id) node.x *= -1; });
    }
  } else if (layout === 'spiral' || layout === 'orbit') {
    const visited = new Set<string>([root.id]);
    const placePolar = (node: MindMapNode, depth: number, startAngle: number, span: number) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const children = childrenMap.get(node.id) ?? [];
      if (!children.length) return;
      const step = span / Math.max(1, children.length);
      children.forEach((child, index) => {
        if (visited.has(child.id)) return;
        const angle = startAngle + step * (index + 0.5);
        const radius = layout === 'spiral'
          ? 155 + depth * 115 + index * 18
          : (depth === 0 ? 255 : 125 + depth * 65);
        child.x = Math.round(node.x + Math.cos(angle) * radius);
        child.y = Math.round(node.y + Math.sin(angle) * radius);
        const childSpan = layout === 'spiral' ? Math.PI * 1.35 : Math.PI * 1.55;
        placePolar(child, depth + 1, angle - childSpan / 2, childSpan);
      });
    };
    const first = childrenMap.get(root.id) ?? [];
    const span = (Math.PI * 2) / Math.max(1, first.length);
    first.forEach((child, index) => {
      if (visited.has(child.id)) return;
      const angle = -Math.PI / 2 + span * (index + 0.5);
      const radius = layout === 'spiral' ? 205 + index * 20 : 255;
      child.x = Math.round(Math.cos(angle) * radius);
      child.y = Math.round(Math.sin(angle) * radius);
      placePolar(child, 1, angle - Math.PI * 0.7, Math.PI * 1.4);
    });
  }

  return nodes;
}


/**
 * Applies a deterministic spacing pass after the selected layout.
 * Keeps the root anchored and ignores descendants hidden by collapsed nodes.
 */
export function optimizeMindMapLayout(
  rawNodes: MindMapNode[],
  layout: MapLayoutMode,
  gap = 34
): MindMapNode[] {
  const nodes = computeAutoLayout(rawNodes, layout);
  if (layout === 'manual' || nodes.length < 2) return nodes;
  const visible = getVisibleNodeIds(nodes);
  const root = nodes.find((node) => node.parentId === null) ?? nodes[0];
  const bounds = (node: MindMapNode) => {
    const fontSize = node.fontSize || 13;
    const label = (node.emoji ? node.emoji + ' ' : '') + (node.title || 'Nó');
    const maxChars = Math.max(8, Math.min(28, Math.floor(260 / (fontSize * 0.58))));
    const lines = Math.max(1, Math.ceil(label.length / Math.max(1, maxChars - 3)));
    const width = Math.max(112, Math.min(300, Math.min(label.length, maxChars) * (fontSize * 0.58) + 38));
    const baseHeight = node.shape === 'diamond' ? 68 : node.shape === 'star' ? 76 : node.shape === 'heart' ? 74 : node.shape === 'cloud' ? 64 : 46;
    const height = baseHeight + Math.max(0, lines - 1) * Math.ceil(fontSize * 1.25) + ((node.tags?.length ?? 0) ? 12 : 0);
    return { halfW: width / 2, halfH: height / 2 };
  };
  const movable = nodes.filter((node) => visible.has(node.id) && node.id !== root.id);
  const sizes = new Map(nodes.map((node) => [node.id, bounds(node)]));
  for (let pass = 0; pass < 48; pass += 1) {
    let collisions = 0;
    for (let i = 0; i < movable.length; i += 1) {
      for (let j = i + 1; j < movable.length; j += 1) {
        const a = movable[i], b = movable[j];
        const sa = sizes.get(a.id)!, sb = sizes.get(b.id)!;
        const dx = b.x - a.x, dy = b.y - a.y;
        const overlapX = sa.halfW + sb.halfW + gap - Math.abs(dx);
        const overlapY = sa.halfH + sb.halfH + gap - Math.abs(dy);
        if (overlapX <= 0 || overlapY <= 0) continue;
        collisions += 1;
        const dirX = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
        const dirY = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy);
        if (overlapX < overlapY) {
          const shift = overlapX / 2 + 1;
          a.x -= dirX * shift; b.x += dirX * shift;
        } else {
          const shift = overlapY / 2 + 1;
          a.y -= dirY * shift; b.y += dirY * shift;
        }
      }
    }
    if (collisions === 0) break;
  }
  return nodes;
}

export function createTemplateDoc(
  templateId: 'blank' | 'study' | 'project' | 'brainstorm' | 'org' | 'business' | 'personal' | 'course' | 'decision',
  themeKey: MapThemeKey = 'paper'
): MindMapDoc {
  const th = MAP_THEMES[themeKey];
  const rootId = makeId('mm');
  let nodes: MindMapNode[] = [];
  let layout: MapLayoutMode = templateId === 'blank' ? 'manual' : 'radial';
  let title = templateId === 'blank' ? 'Mapa em Branco' : 'Novo Mapa Mental';

  if (templateId === 'blank') {
    nodes = [];
  } else if (templateId === 'study') {
    title = 'Plano de Estudos';
    layout = 'balanced';
    const b1 = makeId('mm');
    const b2 = makeId('mm');
    const b3 = makeId('mm');
    nodes = [
      { id: rootId, parentId: null, title: 'Tema de Estudo', emoji: '📚', shape: 'ellipse', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: b1, parentId: rootId, title: 'Conceitos-Chave', emoji: '💡', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: b1, title: 'Definição 1', shape: 'underline', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: b2, parentId: rootId, title: 'Prática & Exercícios', emoji: '⚡', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0, todos: [{ id: makeId('t'), text: 'Fazer resumo', done: false }] },
      { id: b3, parentId: rootId, title: 'Revisão', emoji: '🔄', shape: 'hexagon', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'project') {
    title = 'Plano de Projeto';
    layout = 'tree_right';
    const p1 = makeId('mm');
    const p2 = makeId('mm');
    nodes = [
      { id: rootId, parentId: null, title: 'Meu Projeto', emoji: '🚀', shape: 'rounded', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: p1, parentId: rootId, title: 'Objetivo & Escopo', emoji: '🎯', shape: 'diamond', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: p2, parentId: rootId, title: 'Entregas', emoji: '📦', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: p2, title: 'Protótipo', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: p2, title: 'Lançamento', shape: 'star', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'brainstorm') {
    title = 'Brainstorming';
    layout = 'radial';
    nodes = [
      { id: rootId, parentId: null, title: 'Ideia Central', emoji: '🧠', shape: 'cloud', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Oportunidade', emoji: '✨', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Público', emoji: '👥', shape: 'ellipse', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Diferencial', emoji: '🔥', shape: 'star', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Riscos', emoji: '⚠️', shape: 'diamond', fillColor: th.branchColors[3], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'org') {
    title = 'Organograma';
    layout = 'org_down';
    const d1 = makeId('mm');
    const d2 = makeId('mm');
    nodes = [
      { id: rootId, parentId: null, title: 'Direção Geral', emoji: '👑', shape: 'rounded', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: d1, parentId: rootId, title: 'Produto & Criação', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: d2, parentId: rootId, title: 'Marketing & Vendas', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: d1, title: 'Design', shape: 'ellipse', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: d2, title: 'Conteúdo', shape: 'ellipse', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'business') {
    title = 'Plano de Negócio';
    layout = 'tree_right';
    const product = makeId('mm');
    const market = makeId('mm');
    const operations = makeId('mm');
    nodes = [
      { id: rootId, parentId: null, title: 'Meu Negócio', emoji: '🏢', shape: 'rounded', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: product, parentId: rootId, title: 'Produto ou Serviço', emoji: '🛠️', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: product, title: 'Proposta de valor', shape: 'underline', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: market, parentId: rootId, title: 'Mercado e Clientes', emoji: '🎯', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: market, title: 'Público-alvo', shape: 'ellipse', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: operations, parentId: rootId, title: 'Operação e Custos', emoji: '⚙️', shape: 'rounded', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: operations, title: 'Recursos necessários', shape: 'rounded', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Marketing e Vendas', emoji: '📣', shape: 'rounded', fillColor: th.branchColors[3], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'personal') {
    title = 'Planejamento Pessoal';
    layout = 'balanced';
    nodes = [
      { id: rootId, parentId: null, title: 'Minha Vida', emoji: '🌱', shape: 'ellipse', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Saúde', emoji: '💪', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0, todos: [{ id: makeId('t'), text: 'Definir uma meta', done: false }] },
      { id: makeId('mm'), parentId: rootId, title: 'Família e Relações', emoji: '❤️', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Carreira e Estudos', emoji: '📚', shape: 'rounded', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Finanças', emoji: '💰', shape: 'rounded', fillColor: th.branchColors[3], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Lazer e Propósito', emoji: '✨', shape: 'rounded', fillColor: th.branchColors[4], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'course') {
    title = 'Estrutura de Curso';
    layout = 'tree_right';
    const module1 = makeId('mm');
    const module2 = makeId('mm');
    nodes = [
      { id: rootId, parentId: null, title: 'Nome do Curso', emoji: '🎓', shape: 'rounded', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: module1, parentId: rootId, title: 'Módulo 1 — Fundamentos', emoji: '📘', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: module1, title: 'Aula 1', shape: 'underline', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: module1, title: 'Exercício prático', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: module2, parentId: rootId, title: 'Módulo 2 — Prática', emoji: '🎧', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: module2, title: 'Aula 2', shape: 'underline', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Materiais e Recursos', emoji: '📎', shape: 'rounded', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Revisão e Avaliação', emoji: '✅', shape: 'rounded', fillColor: th.branchColors[3], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else if (templateId === 'decision') {
    title = 'Análise de Decisão';
    layout = 'radial';
    nodes = [
      { id: rootId, parentId: null, title: 'Decisão a Tomar', emoji: '⚖️', shape: 'ellipse', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Opção A', emoji: '🅰️', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Opção B', emoji: '🅱️', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Benefícios', emoji: '👍', shape: 'rounded', fillColor: th.branchColors[2], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Riscos e Custos', emoji: '⚠️', shape: 'diamond', fillColor: th.branchColors[3], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Critérios de Escolha', emoji: '📋', shape: 'rounded', fillColor: th.branchColors[4], textColor: '#FFF', x: 0, y: 0 },
    ];
  } else {
    title = 'Mapa Mental';
    layout = 'radial';
    nodes = [
      { id: rootId, parentId: null, title: 'Ideia Central', emoji: '💡', shape: 'rounded', fillColor: th.rootFill, textColor: '#FFF', bold: true, fontSize: 15, x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Tópico 1', shape: 'rounded', fillColor: th.branchColors[0], textColor: '#FFF', x: 0, y: 0 },
      { id: makeId('mm'), parentId: rootId, title: 'Tópico 2', shape: 'rounded', fillColor: th.branchColors[1], textColor: '#FFF', x: 0, y: 0 },
    ];
  }

  return {
    id: makeId('doc'),
    title,
    theme: themeKey,
    layout,
    lineStyle: 'curved',
    nodes: computeAutoLayout(nodes, layout),
    updatedAt: Date.now(),
  };
}

export const MINDMAP_SHELL_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; user-select: none; -webkit-user-select: none; }
    html, body { width: 100%; height: 100%; overflow: hidden; touch-action: none; font-family: -apple-system, Roboto, sans-serif; }
    svg { width: 100%; height: 100%; display: block; }
    @keyframes dashFlow { to { stroke-dashoffset: -28; } }
    .anim-line { stroke-dasharray: 9 5; animation: dashFlow 0.9s linear infinite; }
    .node-g { cursor: pointer; }
  </style>
</head>
<body>
  <svg id="svg" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#000" flood-opacity="0.35"/>
      </filter>
    </defs>
    <g id="world"><g id="zones"></g><g id="edges"></g><g id="nodes"></g></g>
  </svg>
  <script>
    var svg = document.getElementById('svg');
    var world = document.getElementById('world');
    var zonesLayer = document.getElementById('zones');
    var edgesLayer = document.getElementById('edges');
    var nodesLayer = document.getElementById('nodes');
    var cam = { x: window.innerWidth / 2, y: window.innerHeight / 2, scale: 0.92 };
    var curData = null;

    function applyCam() {
      world.setAttribute('transform', 'translate(' + cam.x + ',' + cam.y + ') scale(' + cam.scale + ')');
    }
    function send(msg) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }
    window.zoomBy = function(factor) {
      var next = Math.max(0.35, Math.min(2.4, cam.scale * factor));
      var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      cam.x = cx - (cx - cam.x) * (next / cam.scale);
      cam.y = cy - (cy - cam.y) * (next / cam.scale);
      cam.scale = next;
      applyCam();
    };
    window.focusNode = function(nodeId) {
      if (!curData) return;
      var n = curData.nodes.find(function(x) { return x.id === nodeId; });
      if (!n) return;
      cam.x = window.innerWidth / 2 - n.x * cam.scale;
      cam.y = window.innerHeight / 2 - n.y * cam.scale;
      applyCam();
    };
    window.resetView = function() {
      cam.scale = 0.92;
      cam.x = window.innerWidth / 2;
      cam.y = window.innerHeight / 2;
      applyCam();
    };
    function createSvgEl(tag, attrs) {
      var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    }
    function wrapNodeText(text, maxChars) {
      var words = String(text || 'Nó').split(/\s+/), lines = [], line = '';
      words.forEach(function(word) {
        if (word.length > maxChars) {
          if (line) { lines.push(line); line = ''; }
          for (var i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
          return;
        }
        var next = line ? line + ' ' + word : word;
        if (next.length > maxChars && line) { lines.push(line); line = word; }
        else line = next;
      });
      if (line) lines.push(line);
      return lines.length ? lines : ['Nó'];
    }
    function nodeDim(n) {
      var fs = n.fontSize || 13;
      var label = (n.emoji ? n.emoji + ' ' : '') + (n.title || 'Nó');
      var maxChars = Math.max(8, Math.min(28, Math.floor(260 / (fs * 0.58))));
      var lines = wrapNodeText(label, maxChars);
      var longest = lines.reduce(function(max, line) { return Math.max(max, line.length); }, 0);
      var tagText = (n.tags || []).slice(0, 2).join('  ');
      var w = Math.max(112, Math.min(300, Math.max(longest * (fs * 0.58) + 38, tagText.length * 6 + 34)));
      var h = (n.shape === 'diamond' ? 68 : n.shape === 'star' ? 76 : n.shape === 'heart' ? 74 : n.shape === 'cloud' ? 64 : 46) + Math.max(0, lines.length - 1) * Math.ceil(fs * 1.25);
      if (n.todos && n.todos.length) h += 10;
      if (n.tags && n.tags.length) h += 12;
      return { w: w, h: h, lines: lines };
    }
    function buildShapeEl(n, w, h) {
      var s = n.shape || 'rounded', hw = w / 2, hh = h / 2;
      if (s === 'ellipse') return createSvgEl('ellipse', { cx: 0, cy: 0, rx: hw, ry: hh });
      if (s === 'diamond') return createSvgEl('polygon', { points: '0,' + (-hh) + ' ' + hw + ',0 0,' + hh + ' ' + (-hw) + ',0' });
      if (s === 'hexagon') {
        var off = Math.min(20, hw * 0.35);
        return createSvgEl('polygon', { points: (-hw + off) + ',' + (-hh) + ' ' + (hw - off) + ',' + (-hh) + ' ' + hw + ',0 ' + (hw - off) + ',' + hh + ' ' + (-hw + off) + ',' + hh + ' ' + (-hw) + ',0' });
      }
      if (s === 'cloud') {
        var d = 'M ' + (-hw * 0.6) + ',' + (hh * 0.6) + ' C ' + (-hw) + ',' + (hh * 0.6) + ' ' + (-hw) + ',' + (-hh * 0.4) + ' ' + (-hw * 0.45) + ',' + (-hh * 0.45) + ' C ' + (-hw * 0.25) + ',' + (-hh) + ' ' + (hw * 0.35) + ',' + (-hh) + ' ' + (hw * 0.5) + ',' + (-hh * 0.4) + ' C ' + (hw) + ',' + (-hh * 0.35) + ' ' + (hw) + ',' + (hh * 0.6) + ' ' + (hw * 0.55) + ',' + (hh * 0.6) + ' Z';
        return createSvgEl('path', { d: d });
      }
      if (s === 'star') {
        var pts = [];
        for (var i = 0; i < 10; i++) {
          var ang = (Math.PI / 5) * i - Math.PI / 2;
          var rx = (i % 2 === 0) ? hw : hw * 0.58;
          var ry = (i % 2 === 0) ? hh : hh * 0.58;
          pts.push(Math.round(rx * Math.cos(ang)) + ',' + Math.round(ry * Math.sin(ang)));
        }
        return createSvgEl('polygon', { points: pts.join(' ') });
      }
      if (s === 'heart') {
        var d2 = 'M 0,' + (hh * 0.85) + ' C ' + (-hw * 1.1) + ',' + (hh * 0.15) + ' ' + (-hw * 0.9) + ',' + (-hh * 0.95) + ' 0,' + (-hh * 0.25) + ' C ' + (hw * 0.9) + ',' + (-hh * 0.95) + ' ' + (hw * 1.1) + ',' + (hh * 0.15) + ' 0,' + (hh * 0.85) + ' Z';
        return createSvgEl('path', { d: d2 });
      }
      if (s === 'underline') return createSvgEl('line', { x1: -hw, y1: hh * 0.65, x2: hw, y2: hh * 0.65, 'stroke-width': 3.5 });
      return createSvgEl('rect', { x: -hw, y: -hh, width: w, height: h, rx: 14, ry: 14 });
    }
    window.renderMap = function(data) {
      curData = data;
      document.body.style.background = data.theme.canvasBg;
      zonesLayer.innerHTML = '';
      edgesLayer.innerHTML = '';
      nodesLayer.innerHTML = '';
      (data.zones || []).forEach(function(zone) {
        var rect = createSvgEl('rect', { x: zone.x, y: zone.y, width: zone.width, height: zone.height, rx: 18, ry: 18, fill: zone.color || '#64748B', 'fill-opacity': '0.10', stroke: zone.color || '#64748B', 'stroke-width': '2', 'stroke-dasharray': '8 5' });
        zonesLayer.appendChild(rect);
        var label = createSvgEl('text', { x: zone.x + 14, y: zone.y + 24, fill: zone.color || '#94A3B8', 'font-size': '13', 'font-weight': '800' });
        label.textContent = zone.title || 'Área';
        zonesLayer.appendChild(label);
      });
      var nodeMap = {};
      data.nodes.forEach(function(n) { nodeMap[n.id] = n; });
      (data.connections || []).forEach(function(connection) {
        var source = nodeMap[connection.sourceNodeId], target = nodeMap[connection.targetNodeId];
        if (!source || !target || source.id === target.id) return;
        var mx = (source.x + target.x) / 2, my = (source.y + target.y) / 2;
        var d = connection.route === 'straight'
          ? 'M ' + source.x + ',' + source.y + ' L ' + target.x + ',' + target.y
          : connection.route === 'angular'
            ? 'M ' + source.x + ',' + source.y + ' L ' + mx + ',' + source.y + ' L ' + mx + ',' + target.y + ' L ' + target.x + ',' + target.y
            : 'M ' + source.x + ',' + source.y + ' Q ' + (mx + 18) + ',' + (my - 18) + ' ' + target.x + ',' + target.y;
        var attrs = { d: d, fill: 'none', stroke: connection.color || data.theme.lineColor, 'stroke-width': String(Math.max(1, Math.min(6, Number(connection.width) || 2))), opacity: '0.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        if (connection.style !== 'solid') attrs['stroke-dasharray'] = '6 5';
        edgesLayer.appendChild(createSvgEl('path', attrs));
        if (connection.arrow) {
          var angle = Math.atan2(target.y - source.y, target.x - source.x);
          var tipX = target.x - Math.cos(angle) * 22, tipY = target.y - Math.sin(angle) * 22;
          var baseX = tipX - Math.cos(angle) * 10, baseY = tipY - Math.sin(angle) * 10;
          var sideX = Math.sin(angle) * 5, sideY = -Math.cos(angle) * 5;
          edgesLayer.appendChild(createSvgEl('polygon', { points: tipX + ',' + tipY + ' ' + (baseX + sideX) + ',' + (baseY + sideY) + ' ' + (baseX - sideX) + ',' + (baseY - sideY), fill: connection.color || data.theme.lineColor }));
        }
        if (connection.label) {
          var label = createSvgEl('text', { x: mx + 18, y: my - 22, 'text-anchor': 'middle', fill: data.theme.canvasBg === '#F8FAFC' ? '#334155' : '#cbd5e1', 'font-size': '10', 'font-weight': '700' });
          label.textContent = connection.label;
          edgesLayer.appendChild(label);
        }
      });
      data.nodes.forEach(function(n) {
        if (!n.parentId || !nodeMap[n.parentId]) return;
        var p = nodeMap[n.parentId], x1 = p.x, y1 = p.y, x2 = n.x, y2 = n.y;
        var dx = x2 - x1, dy = y2 - y1, lineColor = n.fillColor || data.theme.lineColor, style = data.lineStyle || 'curved';
        if (style === 'tapered') {
          var len = Math.max(1, Math.hypot(dx, dy)), nx = -dy / len, ny = dx / len;
          var r1 = p.parentId === null ? 6.5 : 4, r2 = 1.4, cx1 = x1 + dx * 0.45, cy1 = y1;
          var d = 'M ' + (x1 + nx * r1) + ',' + (y1 + ny * r1) + ' Q ' + (cx1 + nx * 2.5) + ',' + (cy1 + ny * 2.5) + ' ' + (x2 + nx * r2) + ',' + (y2 + ny * r2) + ' L ' + (x2 - nx * r2) + ',' + (y2 - ny * r2) + ' Q ' + (cx1 - nx * 2.5) + ',' + (cy1 - ny * 2.5) + ' ' + (x1 - nx * r1) + ',' + (y1 - ny * r1) + ' Z';
          edgesLayer.appendChild(createSvgEl('path', { d: d, fill: lineColor, opacity: '0.78' }));
        } else {
          var cx = (x1 + x2) / 2;
          var pathD = style === 'straight' ? ('M ' + x1 + ',' + y1 + ' L ' + x2 + ',' + y2) : ('M ' + x1 + ',' + y1 + ' C ' + cx + ',' + y1 + ' ' + cx + ',' + y2 + ' ' + x2 + ',' + y2);
          var attrs = { d: pathD, fill: 'none', stroke: lineColor, 'stroke-width': p.parentId === null ? '3' : '2.2', opacity: '0.85', 'stroke-linecap': 'round' };
          if (style === 'dashed') attrs['stroke-dasharray'] = '7 5';
          var pEl = createSvgEl('path', attrs);
          if (style === 'animated') pEl.setAttribute('class', 'anim-line');
          edgesLayer.appendChild(pEl);
        }
        if (n.connLabel) {
          var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          var lbl = createSvgEl('text', { x: mx, y: my - 5, 'text-anchor': 'middle', fill: data.theme.canvasBg === '#F8FAFC' ? '#334155' : '#cbd5e1', 'font-size': '10', 'font-weight': '700' });
          lbl.textContent = n.connLabel;
          edgesLayer.appendChild(lbl);
        }
      });
      data.nodes.forEach(function(n) {
        var dim = nodeDim(n);
        var g = createSvgEl('g', { transform: 'translate(' + n.x + ',' + n.y + ')', 'data-id': n.id, class: 'node-g' });
        var isSelected = data.selectedIds.indexOf(n.id) !== -1, isMatch = data.highlightId === n.id;
        if (isSelected || isMatch) {
          g.appendChild(createSvgEl('rect', { x: -dim.w / 2 - 5, y: -dim.h / 2 - 5, width: dim.w + 10, height: dim.h + 10, rx: 18, ry: 18, fill: 'none', stroke: isMatch ? '#FACC15' : '#38BDF8', 'stroke-width': '2.5', 'stroke-dasharray': isSelected ? '' : '4 3' }));
        }
        var shapeEl = buildShapeEl(n, dim.w, dim.h);
        if (n.shape === 'underline') shapeEl.setAttribute('stroke', n.fillColor || data.theme.lineColor);
        else {
          shapeEl.setAttribute('fill', n.fillColor || data.theme.rootFill);
          shapeEl.setAttribute('stroke', isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.22)');
          shapeEl.setAttribute('stroke-width', isSelected ? '2' : '1.2');
          shapeEl.setAttribute('filter', 'url(#shadow)');
        }
        g.appendChild(shapeEl);
        var fs = n.fontSize || 13;
        var titleText = (n.emoji ? n.emoji + ' ' : '') + (n.title || 'Nó');
        var textLines = dim.lines || wrapNodeText(titleText, 20);
        var lineHeight = Math.ceil(fs * 1.25);
        var firstY = -((textLines.length - 1) * lineHeight) / 2 + (n.todos && n.todos.length ? -5 : 1);
        var txt = createSvgEl('text', { x: 0, y: firstY, 'text-anchor': 'middle', fill: n.shape === 'underline' ? (data.theme.canvasBg === '#F8FAFC' ? '#0f172a' : '#f8fafc') : (n.textColor || '#FFFFFF'), 'font-size': String(fs), 'font-weight': n.bold ? '800' : '600', 'font-style': n.italic ? 'italic' : 'normal' });
        textLines.forEach(function(line, index) {
          var span = createSvgEl('tspan', { x: 0, dy: index === 0 ? 0 : lineHeight });
          span.textContent = line;
          txt.appendChild(span);
        });
        g.appendChild(txt);
        var badges = [];
        if (n.marker === 'star') badges.push('★');
        else if (n.marker === 'important') badges.push('⚑');
        else if (n.marker === 'warning') badges.push('⚠');
        else if (n.marker === 'done') badges.push('✓');
        if (n.imageUri) badges.push('🖼️');
        if (n.audioUri) badges.push('🎙');
        if (n.videoUri) badges.push('🎬');
        if (n.url) badges.push('🔗');
        if (n.notes) badges.push('📝');
        if (n.todos && n.todos.length) badges.push('☑' + n.todos.filter(function(t) { return t.done; }).length + '/' + n.todos.length);
        if (n.hiddenCount > 0) badges.push('+' + n.hiddenCount);
        if (badges.length > 0) {
          var bTxt = createSvgEl('text', { x: 0, y: dim.h / 2 - 6, 'text-anchor': 'middle', fill: '#E2E8F0', 'font-size': '10', 'font-weight': '700' });
          bTxt.textContent = badges.join(' ');
          g.appendChild(bTxt);
        }
        nodesLayer.appendChild(g);
      });
      applyCam();
    };
    var mode = 'none', activeNodeId = null, activeGroupIds = [], startGroupPositions = [], startTouch = { x: 0, y: 0 }, startCam = { x: 0, y: 0, scale: 1 }, startNodePos = { x: 0, y: 0 }, movedDist = 0, pinchStartDist = 0;
    var longPressTimer = null, longPressTriggered = false, lastTapAt = 0;
    function clearLongPress() { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } }
    var renderFramePending = false, renderFrameId = null;
    function scheduleMapRender() {
      if (renderFramePending) return;
      renderFramePending = true;
      renderFrameId = requestAnimationFrame(function() {
        renderFramePending = false;
        renderFrameId = null;
        if (curData && window.renderMap) window.renderMap(curData);
      });
    }
    svg.addEventListener('touchstart', function(e) {
      if (e.touches.length === 2) {
        mode = 'pinch';
        pinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        startCam = { x: cam.x, y: cam.y, scale: cam.scale };
        return;
      }
      if (e.touches.length !== 1) return;
      var t = e.touches[0];
      startTouch = { x: t.clientX, y: t.clientY };
      movedDist = 0;
      var target = e.target;
      while (target && target !== svg) {
        if (target.getAttribute && target.getAttribute('data-id')) { activeNodeId = target.getAttribute('data-id'); break; }
        target = target.parentNode;
      }
      if (activeNodeId && curData) {
        var found = curData.nodes.find(function(n) { return n.id === activeNodeId; });
        if (found) {
          activeGroupIds = found.groupId
            ? curData.nodes.filter(function(item) { return item.groupId === found.groupId; }).map(function(item) { return item.id; })
            : [];
          startGroupPositions = activeGroupIds.length > 1
            ? curData.nodes.filter(function(item) { return activeGroupIds.indexOf(item.id) !== -1; }).map(function(item) { return { id: item.id, x: item.x, y: item.y }; })
            : [];
          mode = startGroupPositions.length > 1 ? 'dragGroup' : 'dragNode';
          startNodePos = { x: found.x, y: found.y };
          longPressTriggered = false;
          var previewId = activeNodeId;
          longPressTimer = setTimeout(function() {
            if (movedDist <= 7 && activeNodeId === previewId) {
              longPressTriggered = true; mode = 'preview';
              send({ type: 'PREVIEW_NODE', id: previewId });
            }
          }, 480);
          return;
        }
      }
      mode = 'pan'; activeNodeId = null; startCam = { x: cam.x, y: cam.y, scale: cam.scale };
    }, { passive: false });
    svg.addEventListener('touchmove', function(e) {
      e.preventDefault();
      if (mode === 'pinch' && e.touches.length === 2) {
        var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinchStartDist > 10) {
          var nextScale = Math.max(0.35, Math.min(2.4, startCam.scale * (d / pinchStartDist)));
          var cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
          cam.x = cx - (cx - startCam.x) * (nextScale / startCam.scale);
          cam.y = cy - (cy - startCam.y) * (nextScale / startCam.scale);
          cam.scale = nextScale;
          applyCam();
        }
        return;
      }
      if (e.touches.length !== 1) return;
      var t = e.touches[0], dx = t.clientX - startTouch.x, dy = t.clientY - startTouch.y;
      movedDist = Math.hypot(dx, dy);
      if (movedDist > 7) clearLongPress();
      if (mode === 'pan') { cam.x = startCam.x + dx; cam.y = startCam.y + dy; applyCam(); }
      else if (mode === 'dragNode' && activeNodeId && movedDist > 5) {
        var nd = curData.nodes.find(function(n) { return n.id === activeNodeId; });
        if (nd) { nd.x = Math.round(startNodePos.x + dx / cam.scale); nd.y = Math.round(startNodePos.y + dy / cam.scale); scheduleMapRender(); }
      } else if (mode === 'dragGroup' && startGroupPositions.length > 1 && movedDist > 5) {
        var offsetX = dx / cam.scale, offsetY = dy / cam.scale;
        startGroupPositions.forEach(function(position) {
          var member = curData.nodes.find(function(item) { return item.id === position.id; });
          if (member) { member.x = Math.round(position.x + offsetX); member.y = Math.round(position.y + offsetY); }
        });
        scheduleMapRender();
      }
    }, { passive: false });
    svg.addEventListener('touchend', function() {
      clearLongPress();
      if ((mode === 'dragNode' || mode === 'dragGroup') && activeNodeId && !longPressTriggered) {
        if (movedDist <= 7) {
          var now = Date.now();
          if (now - lastTapAt < 320) { window.focusNode(activeNodeId); lastTapAt = 0; }
          else {
            var selectedForAnchor = curData.nodes.find(function(n) { return n.id === activeNodeId; });
            send({
              type: 'SELECT_NODE',
              id: activeNodeId,
              screenX: selectedForAnchor ? cam.x + selectedForAnchor.x * cam.scale : startTouch.x,
              screenY: selectedForAnchor ? cam.y + selectedForAnchor.y * cam.scale : startTouch.y
            });
            lastTapAt = now;
          }
        } else if (mode === 'dragGroup' && startGroupPositions.length > 1) {
          var movedPositions = startGroupPositions.map(function(position) {
            var member = curData.nodes.find(function(item) { return item.id === position.id; });
            return member ? { id: member.id, x: member.x, y: member.y } : null;
          }).filter(Boolean);
          send({ type: 'MOVE_GROUP', positions: movedPositions });
        } else {
          var nd = curData.nodes.find(function(n) { return n.id === activeNodeId; });
          if (nd) send({ type: 'MOVE_NODE', id: activeNodeId, x: nd.x, y: nd.y });
        }
      } else if (mode === 'pan' && movedDist <= 7) {
        send({ type: 'DESELECT_NODE' });
      }
      mode = 'none'; activeNodeId = null; activeGroupIds = []; startGroupPositions = []; longPressTriggered = false;
    });
    svg.addEventListener('touchcancel', function() {
      clearLongPress();
      if (mode === 'dragNode' && curData && activeNodeId) {
        var cancelledNode = curData.nodes.find(function(node) { return node.id === activeNodeId; });
        if (cancelledNode) { cancelledNode.x = startNodePos.x; cancelledNode.y = startNodePos.y; }
      } else if (mode === 'dragGroup' && curData) {
        startGroupPositions.forEach(function(position) {
          var member = curData.nodes.find(function(node) { return node.id === position.id; });
          if (member) { member.x = position.x; member.y = position.y; }
        });
      }
      if (renderFramePending && renderFrameId !== null) cancelAnimationFrame(renderFrameId);
      renderFramePending = false;
      renderFrameId = null;
      if (curData && window.renderMap) window.renderMap(curData);
      mode = 'none';
      activeNodeId = null;
      activeGroupIds = [];
      startGroupPositions = [];
      longPressTriggered = false;
      movedDist = 0;
    });
  </script>
</body>
</html>`;
