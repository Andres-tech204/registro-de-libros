import type { StoreData } from '../store/in-memory-store.js';
import { ClientError } from './library-client.js';

/** Versión actual del formato guardado en el dispositivo. */
export const FORMAT_VERSION = 1;

/** Lo que se guarda en el dispositivo. */
export interface StoredData extends StoreData {
  formatVersion: number;
}

export const STORAGE_MESSAGES = {
  failed: 'No se pudieron guardar o leer los datos en este dispositivo. Comprueba que hay espacio libre y vuelve a intentarlo.',
  damaged: 'Los datos guardados están dañados.',
  tooNew: 'Estos datos son de una versión más nueva de la app. Actualízala para verlos.',
} as const;

export const storageError = (message: string = STORAGE_MESSAGES.failed) => new ClientError('STORAGE_ERROR', message);

/** Migración de la versión `n` a la `n + 1`. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migraciones por versión de origen. Al cambiar el modelo: subir FORMAT_VERSION y
 * añadir aquí la función que convierte los datos de la versión anterior.
 */
export const MIGRATIONS: Record<number, Migration> = {};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Convierte lo leído del dispositivo a la versión actual. Sin datos → vacío.
 * Rechaza con STORAGE_ERROR los datos dañados y los de una versión más nueva.
 */
export function migrate(raw: unknown, migrations: Record<number, Migration> = MIGRATIONS, current = FORMAT_VERSION): StoreData {
  if (raw === undefined || raw === null) return { books: [], sagas: [] };
  if (!isRecord(raw) || !Number.isInteger(raw.formatVersion) || (raw.formatVersion as number) < 1) {
    throw storageError(STORAGE_MESSAGES.damaged);
  }
  let version = raw.formatVersion as number;
  if (version > current) throw storageError(STORAGE_MESSAGES.tooNew);
  let data: Record<string, unknown> = raw;
  while (version < current) {
    const step = migrations[version];
    if (!step) throw storageError(STORAGE_MESSAGES.damaged);
    data = step(data);
    version += 1;
  }
  if (!Array.isArray(data.books) || !Array.isArray(data.sagas)) throw storageError(STORAGE_MESSAGES.damaged);
  return { books: data.books, sagas: data.sagas } as StoreData;
}

export const toStored = (data: StoreData): StoredData => ({ formatVersion: FORMAT_VERSION, ...data });
