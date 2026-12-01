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
  exportData: () => toPortableUris(exportDatabaseSnapshot()),
  validateData: (data) => validateDatabaseSnapshot(data),
  importData: (data) => restoreDatabaseSnapshot(toLocalUris(data)),
});

registerBackupModule({
  id: 'nexus.media.native.preferences',
  version: 1,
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
    const existingKeys = await AsyncStorage.getAllKeys();
    if (existingKeys.length) await AsyncStorage.multiRemove(existingKeys);
    const values = entries
      .filter((entry) => typeof entry.key === 'string' && typeof entry.value === 'string')
      .map((entry) => [entry.key, entry.value as string] as [string, string]);
    if (values.length) await AsyncStorage.multiSet(values);

    const authEntry = values.find(([key]) => key.endsWith('-auth-token'));
    if (authEntry?.[1]) {
      const savedSession = JSON.parse(authEntry[1]) as {
        access_token?: string;
        refresh_token?: string;
      };
      if (savedSession.access_token && savedSession.refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token: savedSession.access_token,
          refresh_token: savedSession.refresh_token,
        });
        if (error) throw error;
      }
    } else {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    return values.length;
  },
});
