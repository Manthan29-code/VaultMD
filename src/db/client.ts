import { drizzle } from 'drizzle-orm/expo-sqlite';
import { Paths } from 'expo-file-system';
import { openDatabaseSync } from 'expo-sqlite';
import { Platform } from 'react-native';
import * as schema from './schema';

const dbDirectory = Platform.OS === 'web' ? undefined : Paths.document.uri;

export const expoDb = openDatabaseSync(
  'vault.db',
  { enableChangeListener: true },
  dbDirectory,
);

expoDb.execSync('PRAGMA foreign_keys = ON;');
expoDb.execSync('PRAGMA journal_mode = WAL;');

export const db = drizzle(expoDb, { schema });
export type VaultDb = typeof db;
