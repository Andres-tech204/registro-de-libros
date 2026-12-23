/// <reference lib="dom" />
import type { StoreData } from '../store/in-memory-store.js';
import { ClientError } from './library-client.js';
import { migrate, storageError, toStored } from './stored-data.js';

/** Dónde guarda sus datos el cliente local. */
export interface LibraryStorage {
  /** Datos guardados, ya migrados a la versión actual (vacío si no hay). */
  load(): Promise<StoreData>;
  save(data: StoreData): Promise<void>;
}

const STORE = 'data';
const KEY = 'library';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Un único registro `{ formatVersion, books, sagas }` en IndexedDB. */
export class IndexedDbStorage implements LibraryStorage {
  private db: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly name = 'mis-libros',
    private readonly factory: () => IDBFactory = () => globalThis.indexedDB,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (!this.db) {
      this.db = new Promise<IDBDatabase>((resolve, reject) => {
        const req = this.factory().open(this.name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB bloqueada'));
      });
      // Si falla al abrir, el siguiente intento vuelve a probar.
      this.db.catch(() => {
        this.db = null;
      });
    }
    return this.db;
  }

  async load(): Promise<StoreData> {
    let raw: unknown;
    try {
      const db = await this.open();
      raw = await request(db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY));
    } catch {
      throw storageError();
    }
    return migrate(raw);
  }

  async save(data: StoreData): Promise<void> {
    try {
      const db = await this.open();
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(toStored(data), KEY);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('Transacción cancelada'));
      });
    } catch (error) {
      throw error instanceof ClientError ? error : storageError();
    }
  }
}
