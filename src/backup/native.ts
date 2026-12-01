import { requireNativeModule } from 'expo-modules-core';

export interface NexusMediaBackupNative {
  exportMediaPreferences(): Promise<string>;
  importMediaPreferences(rawJson: string): Promise<boolean>;
  createEncryptedBackup(payloadJson: string, password: string): Promise<string>;
  createAutomaticBackup(payloadJson: string): Promise<string>;
  restoreAutomaticBackup(uri: string): Promise<{ payloadJson: string; extractedPath: string }>;
  restoreEncryptedBackup(uri: string, password: string): Promise<{
    payloadJson: string;
    extractedPath: string;
  }>;
  applyRestoredBackup(extractedPath: string): Promise<boolean>;
}

export const nexusBackupNative =
  requireNativeModule<NexusMediaBackupNative>('NexusMediaNative');
