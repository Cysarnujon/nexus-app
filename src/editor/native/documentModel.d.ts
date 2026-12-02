export type UnifiedEditorNote = Record<string, unknown> & {
  id: string;
  title: string;
  content: string;
};

export const UNIFIED_EDITOR_SCHEMA_VERSION: number;
export function isUnifiedEditorNote(value: unknown): value is UnifiedEditorNote;
export function cloneUnifiedEditorVault(value: unknown): UnifiedEditorNote[];
export function parseUnifiedEditorVault(serialized: string): UnifiedEditorNote[];
export function serializeUnifiedEditorVault(notes: unknown): string;
export function createUnifiedEditorExport(notes: unknown, exportedAt?: number): {
  schemaVersion: number;
  exportedAt: number;
  notes: UnifiedEditorNote[];
};
export function importUnifiedEditorData(input: unknown): UnifiedEditorNote[];
export function areUnifiedEditorVaultsEqual(left: unknown, right: unknown): boolean;
