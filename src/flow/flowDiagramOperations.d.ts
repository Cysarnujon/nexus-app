export type FlowAlignmentMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type FlowDistributionAxis = 'horizontal' | 'vertical';
export function alignNodes<T extends { id: string; x: number; y: number; width?: number; height?: number }>(nodes: T[], ids: string[], mode: FlowAlignmentMode): T[];
export function distributeNodes<T extends { id: string; x: number; y: number; width?: number; height?: number }>(nodes: T[], ids: string[], axis: FlowDistributionAxis): T[];
export function translateNodes<T extends { id: string; x: number; y: number }>(nodes: T[], ids: string[], dx: number, dy: number): T[];
export function cloneSelection<T extends { id: string; nodes: any[]; edges: any[] }>(document: T, ids: string[], offset?: { x: number; y: number }, idFactory?: (kind: 'node' | 'edge', oldId: string, sequence: number) => string): { document: T; clonedNodeIds: string[] };

export function dimensions(node: { width?: number; height?: number }): { width: number; height: number };
export function selectedIndexes(nodes: Array<{ id: string }>, ids: string[]): number[];
