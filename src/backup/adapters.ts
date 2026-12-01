import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../auth/AuthProvider';
import {
  exportDatabaseSnapshot,
  restoreDatabaseSnapshot,
  validateDatabaseSnapshot,
} from '../database/db';
import { registerBackupModule } from './registry';
import { nexusBackupNative } from './native';

function mapStrings(value: unknown, mapper: (text: string) => string): unknown {
  if (typeof value === 'string') return mapper(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, mapper));
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      output[key] = mapStrings(item, mapper);
    }
    return output;
  }
  return value;
}

function toPortableUris(value: unknown): unknown {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) return value;
  return mapStrings(value, (text) => text.split(documentDirectory).join('nexusdoc://'));
}

function toLocalUris(value: unknown): unknown {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) throw new Error('Diretório de documentos indisponível para restaurar arquivos.');
  return mapStrings(value, (text) => text.split('nexusdoc://').join(documentDirectory));
}

registerBackupModule({
  id: 'nexus.sqlite',
  version: 1,
  required: true,
  exportData: () => toPortableUris(exportDatabaseSnapshot()),
  validateData: (data) => validateDatabaseSnapshot(data),
  importData: (data) => restoreDatabaseSnapshot(toLocalUris(data)),
});

registerBackupModule({
  id: 'nexus.media.native.preferences',
  version: 1,
  required: true,
  exportData: () => nexusBackupNative.exportMediaPreferences(),
  validateData: (data) => {
    if (typeof data !== 'string') return false;
    try {
      const parsed = JSON.parse(data);
      return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
    } catch {
      return false;
    }
  },
  importData: (data) => {
    if (typeof data !== 'string') throw new Error('Preferências nativas inválidas.');
    return nexusBackupNative.importMediaPreferences(data);
  },
});


registerBackupModule({
  id: 'nexus.async-storage',
  version: 1,
  required: true,
  exportData: async () => {
    const keys = await AsyncStorage.getAllKeys();
    const entries = await AsyncStorage.multiGet(keys);
    return entries.map(([key, value]) => ({ key, value }));
  },
  validateData: (data) =>
    Array.isArray(data) &&
    data.every((entry) =>
      !!entry &&
      typeof entry === 'object' &&
      typeof entry.key === 'string' &&
      (typeof entry.value === 'string' || entry.value === null)
    ),
  importData: async (data) => {
    if (!Array.isArray(data)) throw new Error('Dados de armazenamento local inválidos.');
    const entries = data as Array<{ key: string; value: string | null }>;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (!entry || typeof entry.key !== 'string' || !entry.key || seen.has(entry.key) ||
        (entry.value !== null && typeof entry.value !== 'string')) throw new Error('Backup AsyncStorage contém chaves inválidas ou duplicadas.');
      seen.add(entry.key);
    }
    const values = entries.filter((entry) => typeof entry.value === 'string')
      .map((entry) => [entry.key, entry.value as string] as [string, string]);
    const authEntry = values.find(([key]) => key.endsWith('-auth-token'));
    let savedSession: { access_token: string; refresh_token: string } | null = null;
    if (authEntry) {
      let parsed: unknown;
      try { parsed = JSON.parse(authEntry[1]); } catch { throw new Error('Sessão salva no backup não contém JSON válido.'); }
      if (!parsed || typeof parsed !== 'object') throw new Error('Sessão salva no backup inválida.');
      const candidate = parsed as Record<string, unknown>;
      if (typeof candidate.access_token !== 'string' || !candidate.access_token ||
        typeof candidate.refresh_token !== 'string' || !candidate.refresh_token) throw new Error('Sessão salva no backup não possui tokens válidos.');
      savedSession = { access_token: candidate.access_token, refresh_token: candidate.refresh_token };
    }
    const previousKeys = await AsyncStorage.getAllKeys();
    const previousEntries = await AsyncStorage.multiGet(previousKeys);
    const previousAuth = previousEntries.find(([key, value]) => key.endsWith('-auth-token') && value);
    let previousSession: { access_token: string; refresh_token: string } | null = null;
    if (previousAuth?.[1]) {
      try {
        const parsed = JSON.parse(previousAuth[1]) as Record<string, unknown>;
        if (typeof parsed.access_token === 'string' && typeof parsed.refresh_token === 'string') previousSession = { access_token: parsed.access_token, refresh_token: parsed.refresh_token };
      } catch { /* Preserve malformed stored value verbatim on rollback. */ }
    }
    try {
      if (savedSession) {
        const { error } = await supabase.auth.setSession(savedSession);
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
      if (previousKeys.length) await AsyncStorage.multiRemove(previousKeys);
      if (values.length) await AsyncStorage.multiSet(values);
      return values.length;
    } catch (error) {
      const currentKeys = await AsyncStorage.getAllKeys();
      if (currentKeys.length) await AsyncStorage.multiRemove(currentKeys);
      const previousValues = previousEntries.filter((entry): entry is [string, string] => typeof entry[1] === 'string');
      if (previousValues.length) await AsyncStorage.multiSet(previousValues);
      if (previousSession) await supabase.auth.setSession(previousSession);
      else await supabase.auth.signOut();
      throw error;
    }
  }
});
