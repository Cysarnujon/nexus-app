export type FlowNodeType = 'start' | 'process' | 'decision' | 'input' | 'document' | 'database' | 'connector' | 'note';
export interface FlowNode { id: string; type: FlowNodeType; x: number; y: number; width: number; height: number; text: string; locked?: boolean; laneId?: string | null; }
export interface FlowLane { id: string; title: string; x: number; y: number; width: number; height: number; }
export type FlowPort = 'top' | 'right' | 'bottom' | 'left';
export type FlowRouting = 'curve' | 'orthogonal' | 'straight';
export interface FlowEdge { id: string; from: string; to: string; fromPort: FlowPort; toPort: FlowPort; routing: FlowRouting; label: string; }
export interface FlowDocument { schemaVersion: 1; id: string; title: string; updatedAt: number; nodes: FlowNode[]; edges: FlowEdge[]; lanes: FlowLane[]; }
export function createEmptyDocument(id?: string, title?: string): FlowDocument;
export function normalizeDocument(raw: unknown): FlowDocument;
export function addNode(document: FlowDocument, node: Partial<FlowNode> & { id: string }): FlowDocument;
export function updateNode(document: FlowDocument, id: string, patch: Partial<FlowNode>): FlowDocument;
export function removeNode(document: FlowDocument, id: string): FlowDocument;
export function addEdge(document: FlowDocument, edge: Partial<FlowEdge> & { id: string; from: string; to: string }): FlowDocument;
export function removeEdge(document: FlowDocument, id: string): FlowDocument;
export function serializeDocument(document: FlowDocument): string;

export interface FlowWorkspace {
  schemaVersion: 1;
  activeDocumentId: string;
  documents: FlowDocument[];
}
export function normalizeWorkspace(raw: unknown): FlowWorkspace;
export function mergeWorkspaces(current: FlowWorkspace, imported: unknown): FlowWorkspace;

export interface FlowRasterExport {
  title: string;
  mimeType: 'image/png' | 'image/jpeg';
  base64: string;
  extension: 'png' | 'jpg';
}
export function normalizeRasterExport(payload: unknown): FlowRasterExport;

export function createLane(document: FlowDocument, lane: Partial<FlowLane> & { id: string }): FlowDocument;
export function setNodesLocked(document: FlowDocument, ids: string[], locked: boolean): FlowDocument;
export function assignNodesToLane(document: FlowDocument, ids: string[], laneId: string | null): FlowDocument;
export function removeLane(document: FlowDocument, laneId: string): FlowDocument;
