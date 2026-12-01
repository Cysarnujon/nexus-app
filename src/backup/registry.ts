import type { BackupModuleAdapter } from './contracts';

const adapters = new Map<string, BackupModuleAdapter>();

export function registerBackupModule(adapter: BackupModuleAdapter): void {
  if (!adapter.id || !/^[a-z0-9][a-z0-9._-]*$/.test(adapter.id)) {
    throw new Error('Identificador inválido para módulo de backup.');
  }
  if (!Number.isInteger(adapter.version) || adapter.version < 1) {
    throw new Error('Versão inválida para módulo de backup: ' + adapter.id);
  }
  if (adapters.has(adapter.id)) throw new Error('Módulo de backup duplicado: ' + adapter.id);
  adapters.set(adapter.id, adapter);
}

export function getBackupModules(): BackupModuleAdapter[] {
  return Array.from(adapters.values()).sort((a, b) => a.id.localeCompare(b.id));
}
