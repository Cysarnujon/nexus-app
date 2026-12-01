import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { BackupModuleAdapter } from '../backup/contracts';
import type { NexusBackupPayload } from '../backup/contracts';
import { getBackupModules } from '../backup/registry';
import { nexusBackupNative } from '../backup/native';
import '../backup/adapters';

const BACKUP_DIR = (FileSystem.documentDirectory ?? '') + 'NexusBackups/';
const AUTO_BACKUP_INTERVAL = 24 * 60 * 60 * 1000;

async function collectBackupPayload(): Promise<NexusBackupPayload> {
  const modules: NexusBackupPayload['modules'] = {};
  for (const adapter of getBackupModules()) {
    modules[adapter.id] = {
      version: adapter.version,
      data: await adapter.exportData(),
    };
  }
  return {
    format: 'nexus-backup',
    schemaVersion: 1,
    app: 'Nexus',
    exportedAt: Date.now(),
    modules,
  };
}

export async function createNexusBackup(password: string): Promise<string> {
  const cleanPassword = password.trim();
  if (cleanPassword.length < 8) {
    throw new Error('Crie uma senha com pelo menos 8 caracteres para proteger o backup.');
  }
  const payload = await collectBackupPayload();
  return nexusBackupNative.createEncryptedBackup(JSON.stringify(payload), cleanPassword);
}

/**
 * Local automatic copies are encrypted with a key held by Android Keystore.
 * They are device-bound; portable backups always require the user's password.
 */
export async function createAutomaticNexusBackup(): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const marker = BACKUP_DIR + 'last-auto.txt';
  const markerInfo = await FileSystem.getInfoAsync(marker);
  if (markerInfo.exists) {
    const last = Number(await FileSystem.readAsStringAsync(marker));
    if (Number.isFinite(last) && Date.now() - last < AUTO_BACKUP_INTERVAL) return;
  }

  const payload = await collectBackupPayload();
  await nexusBackupNative.createAutomaticBackup(JSON.stringify(payload));
  const directoryInfo = await FileSystem.getInfoAsync(BACKUP_DIR);
  if (!directoryInfo.exists) {
    await FileSystem.makeDirectoryAsync(BACKUP_DIR, { intermediates: true });
  }
  await FileSystem.writeAsStringAsync(marker, String(Date.now()));
}

export async function shareNexusBackup(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Compartilhamento não disponível neste aparelho.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/octet-stream',
    dialogTitle: 'Salvar backup criptografado do Nexus',
  });
}

async function parseAndValidatePayload(payloadJson: string): Promise<{
  restorePlan: Array<{ adapter: BackupModuleAdapter; data: unknown; version: number }>;
}> {
  let payload: NexusBackupPayload;
  try { payload = JSON.parse(payloadJson) as NexusBackupPayload; }
  catch { throw new Error('O conteúdo descriptografado do backup não é válido.'); }
  if (!payload || payload.format !== 'nexus-backup' || payload.schemaVersion !== 1 ||
    !payload.modules || typeof payload.modules !== 'object' || Array.isArray(payload.modules)) throw new Error('Formato ou versão do backup não reconhecido.');
  const adapters = getBackupModules();
  const adapterById = new Map(adapters.map((adapter) => [adapter.id, adapter]));
  const unknown = Object.keys(payload.modules).filter((id) => !adapterById.has(id));
  if (unknown.length) throw new Error('Módulos ainda não disponíveis: ' + unknown.join(', '));
  const missing = adapters.filter((adapter) => adapter.required && !payload.modules[adapter.id]);
  if (missing.length) throw new Error('Backup incompleto. Módulos obrigatórios ausentes: ' + missing.map((item) => item.id).join(', '));
  const restorePlan: Array<{ adapter: BackupModuleAdapter; data: unknown; version: number }> = [];
  for (const adapter of adapters) {
    const saved = payload.modules[adapter.id];
    if (!saved) continue;
    if (!Number.isInteger(saved.version) || saved.version < 1 || saved.version > adapter.version) throw new Error('Versão incompatível do módulo ' + adapter.id + '.');
    let data = saved.data;
    if (saved.version < adapter.version) {
      if (!adapter.migrateData) throw new Error('O módulo ' + adapter.id + ' ainda não possui migração.');
      data = await adapter.migrateData(saved.data, saved.version);
    }
    if (!(await adapter.validateData(data, adapter.version))) throw new Error('Os dados do módulo ' + adapter.id + ' não passaram na validação.');
    restorePlan.push({ adapter, data, version: adapter.version });
  }
  return { restorePlan };
}

async function applyRestorePlan(extractedPath: string, plan: Array<{ adapter: BackupModuleAdapter; data: unknown; version: number }>): Promise<number> {
  await nexusBackupNative.applyRestoredBackup(extractedPath);
  const ordered = [...plan].sort((a, b) => a.adapter.id === 'nexus.sqlite' ? -1 : b.adapter.id === 'nexus.sqlite' ? 1 : a.adapter.id.localeCompare(b.adapter.id));
  let count = 0;
  for (const item of ordered) {
    const result = await item.adapter.importData(item.data, item.version);
    if (typeof result === 'number') count = result;
  }
  return count;
}

async function rollbackFromAutomaticBackup(uri: string): Promise<void> {
  const prepared = await nexusBackupNative.restoreAutomaticBackup(uri);
  const { restorePlan } = await parseAndValidatePayload(prepared.payloadJson);
  await applyRestorePlan(prepared.extractedPath, restorePlan);
}

export async function restoreNexusBackup(uri: string, password: string): Promise<number> {
  const cleanPassword = password.trim();
  if (cleanPassword.length < 8) throw new Error('Informe a senha do backup (mínimo de 8 caracteres).');
  const prepared = await nexusBackupNative.restoreEncryptedBackup(uri, cleanPassword);
  const { restorePlan } = await parseAndValidatePayload(prepared.payloadJson);
  const safetyPayload = await collectBackupPayload();
  const safetyUri = await nexusBackupNative.createAutomaticBackup(JSON.stringify(safetyPayload));
  try {
    return await applyRestorePlan(prepared.extractedPath, restorePlan);
  } catch (restoreError) {
    try { await rollbackFromAutomaticBackup(safetyUri); }
    catch (rollbackError) {
      throw new Error('A restauração falhou e a recuperação automática também falhou. Preserve o arquivo .nxb. Erro original: ' + String(restoreError) + ' | Erro na recuperação: ' + String(rollbackError));
    }
    throw new Error('A restauração foi cancelada. Os dados anteriores foram recuperados: ' + String(restoreError));
  }
}
