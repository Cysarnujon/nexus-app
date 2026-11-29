import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { exportBackupJson } from '../database/db';

const BACKUP_DIR = `${FileSystem.documentDirectory ?? ''}NexusBackups/`;
const MEDIA_DIR = `${FileSystem.documentDirectory ?? ''}nexus_media/`;
const AUTO_BACKUP_INTERVAL = 24 * 60 * 60 * 1000;
const MAX_BACKUPS = 5;

async function ensureDirectory(uri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
}

async function copyDirectory(source: string, destination: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(source);
  if (!info.exists || !info.isDirectory) return;
  await ensureDirectory(destination);
  for (const entry of await FileSystem.readDirectoryAsync(source)) {
    const from = `${source}${entry}`;
    const to = `${destination}${entry}`;
    const child = await FileSystem.getInfoAsync(from);
    if (child.isDirectory) await copyDirectory(`${from}/`, `${to}/`);
    else await FileSystem.copyAsync({ from, to });
  }
}

async function trimOldBackups(): Promise<void> {
  const entries = await FileSystem.readDirectoryAsync(BACKUP_DIR);
  const folders: Array<{ name: string; modified: number }> = [];
  for (const name of entries) {
    if (!name.startsWith('backup-')) continue;
    const info = await FileSystem.getInfoAsync(`${BACKUP_DIR}${name}/`);
    if (info.exists && info.isDirectory) folders.push({ name, modified: info.modificationTime ?? 0 });
  }
  folders.sort((a, b) => b.modified - a.modified);
  for (const old of folders.slice(MAX_BACKUPS)) {
    await FileSystem.deleteAsync(`${BACKUP_DIR}${old.name}/`, { idempotent: true });
  }
}

export async function createNexusBackup(automatic = false): Promise<string> {
  if (!FileSystem.documentDirectory) throw new Error('Armazenamento interno indisponível.');
  await ensureDirectory(BACKUP_DIR);
  const marker = `${BACKUP_DIR}last-auto.txt`;
  if (automatic && (await FileSystem.getInfoAsync(marker)).exists) {
    const last = Number(await FileSystem.readAsStringAsync(marker));
    if (Number.isFinite(last) && Date.now() - last < AUTO_BACKUP_INTERVAL) {
      const existing = (await FileSystem.readDirectoryAsync(BACKUP_DIR)).filter((name) => name.startsWith('backup-')).sort().pop();
      if (existing) return `${BACKUP_DIR}${existing}/backup.json`;
    }
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const folder = `${BACKUP_DIR}backup-${stamp}/`;
  await ensureDirectory(folder);
  const jsonUri = `${folder}backup.json`;
  await FileSystem.writeAsStringAsync(jsonUri, exportBackupJson());
  await copyDirectory(MEDIA_DIR, `${folder}nexus_media/`);
  if (automatic) await FileSystem.writeAsStringAsync(marker, String(Date.now()));
  await trimOldBackups();
  return jsonUri;
}

export async function createAutomaticNexusBackup(): Promise<void> {
  await createNexusBackup(true);
}

export async function shareNexusBackup(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhamento não disponível neste aparelho.');
  await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Salvar backup do Nexus', UTI: 'public.json' });
}