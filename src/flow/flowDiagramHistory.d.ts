export interface FlowHistory {
  checkpoint(value: unknown): void;
  undo<T>(current: T): T | null;
  redo<T>(current: T): T | null;
  clear(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}
export function createHistory(limit?: number): FlowHistory;
