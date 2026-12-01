export interface BackupModuleAdapter {
  /** Stable identifier. Never change it after release. */
  id: string;
  /** Increment when the module's exported data contract changes. */
  version: number;
  required?: boolean;
  exportData(): unknown | Promise<unknown>;
  validateData(data: unknown, version: number): boolean | Promise<boolean>;
  migrateData?(data: unknown, fromVersion: number): unknown | Promise<unknown>;
  importData(data: unknown, version: number): unknown | Promise<unknown>;
}

export interface NexusBackupPayload {
  format: 'nexus-backup';
  schemaVersion: 1;
  app: 'Nexus';
  exportedAt: number;
  modules: Record<string, { version: number; data: unknown }>;
}
