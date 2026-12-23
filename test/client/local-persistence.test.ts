import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDbStorage, type LibraryStorage } from '../../src/client/indexeddb-storage.js';
import { ClientError } from '../../src/client/library-client.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { FORMAT_VERSION, STORAGE_MESSAGES } from '../../src/client/stored-data.js';
import type { StoreData } from '../../src/store/in-memory-store.js';

let n = 0;
const dbName = () => `persistencia-${++n}`;

async function rejection(promise: Promise<unknown>): Promise<ClientError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ClientError);
    return error as ClientError;
  }
  throw new Error('se esperaba que la operación fallara');
}

/** Lee el registro guardado tal cual, sin pasar por el cliente. */
function rawRecord(name: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('data');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction('data').objectStore('data').get('library');
      get.onsuccess = () => {
        open.result.close();
        resolve(get.result);
      };
      get.onerror = () => reject(get.error);
    };
  });
}

/** Escribe un registro tal cual, sin pasar por el cliente. */
function writeRaw(name: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('data');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('data', 'readwrite');
      tx.objectStore('data').put(value, 'library');
      tx.oncomplete = () => {
        open.result.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

describe('datos en el dispositivo', () => {
  it('Recargar la página: otro cliente sobre la misma base de datos ve el libro y su lectura', async () => {
    const name = dbName();
    const first = new LocalLibraryClient(new IndexedDbStorage(name));
    const book = await first.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await first.addReading(book.id, { finished: true, rating: 8 });

    const reloaded = new LocalLibraryClient(new IndexedDbStorage(name));
    const [again] = await reloaded.listBooks();
    expect(again?.title).toBe('Dune');
    expect(again?.rating).toBe(8);
    expect(again?.readings).toHaveLength(1);
  });

  it('Primera vez: listas vacías y no se escribe nada', async () => {
    const name = dbName();
    const client = new LocalLibraryClient(new IndexedDbStorage(name));
    expect(await client.listBooks()).toEqual([]);
    expect(await client.listSagas()).toEqual([]);
    expect(await rawRecord(name)).toBeUndefined();
  });

  it('guarda con la versión del formato', async () => {
    const name = dbName();
    await new LocalLibraryClient(new IndexedDbStorage(name)).createSaga({ name: 'Dune', author: 'Frank Herbert' });
    expect(await rawRecord(name)).toMatchObject({ formatVersion: FORMAT_VERSION, books: [], sagas: [{ name: 'Dune' }] });
  });

  it('Dos pestañas añaden libros: se guardan los dos', async () => {
    const name = dbName();
    const tabA = new LocalLibraryClient(new IndexedDbStorage(name));
    const tabB = new LocalLibraryClient(new IndexedDbStorage(name));
    await tabB.listBooks(); // la pestaña B se abrió antes
    await tabA.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await tabB.createBook({ title: 'Emma', author: 'Jane Austen' });
    expect((await tabA.listBooks()).map((b) => b.title)).toEqual(['Dune', 'Emma']);
  });

  it('operaciones a la vez en el mismo cliente no se pisan', async () => {
    const client = new LocalLibraryClient(new IndexedDbStorage(dbName()));
    await Promise.all(['A', 'B', 'C', 'D'].map((title) => client.createBook({ title, author: 'Autor' })));
    expect(await client.listBooks()).toHaveLength(4);
  });

  it('Sin espacio al crear un libro: STORAGE_ERROR y el libro no aparece', async () => {
    let saved: StoreData = { books: [], sagas: [] };
    let full = false;
    const storage: LibraryStorage = {
      load: async () => structuredClone(saved),
      save: async (data) => {
        if (full) throw new ClientError('STORAGE_ERROR', STORAGE_MESSAGES.failed);
        saved = structuredClone(data);
      },
    };
    const client = new LocalLibraryClient(storage);
    await client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    full = true;
    const error = await rejection(client.createBook({ title: 'Emma', author: 'Jane Austen' }));
    expect(error.code).toBe('STORAGE_ERROR');
    expect(error.message).toBe(STORAGE_MESSAGES.failed);
    expect((await client.listBooks()).map((b) => b.title)).toEqual(['Dune']);
  });

  it('una operación rechazada por las reglas no guarda nada', async () => {
    let saves = 0;
    const storage: LibraryStorage = { load: async () => ({ books: [], sagas: [] }), save: async () => void saves++ };
    const client = new LocalLibraryClient(storage);
    expect((await rejection(client.createBook({ title: '', author: 'A' }))).code).toBe('VALIDATION_ERROR');
    expect(saves).toBe(0);
  });

  it('Datos de una versión más nueva: no se usan ni se sobrescriben', async () => {
    const name = dbName();
    const future = { formatVersion: FORMAT_VERSION + 1, books: [{ id: 'x' }], sagas: [], extra: 'nuevo' };
    await writeRaw(name, future);
    const client = new LocalLibraryClient(new IndexedDbStorage(name));
    const error = await rejection(client.listBooks());
    expect(error).toMatchObject({ code: 'STORAGE_ERROR', message: STORAGE_MESSAGES.tooNew });
    expect((await rejection(client.createBook({ title: 'Dune', author: 'Frank Herbert' }))).code).toBe('STORAGE_ERROR');
    expect(await rawRecord(name)).toEqual(future);
  });

  it('IndexedDB no disponible: STORAGE_ERROR con mensaje comprensible, al leer y al guardar', async () => {
    const broken = () => {
      throw new Error('SecurityError');
    };
    const client = new LocalLibraryClient(new IndexedDbStorage(dbName(), broken as never));
    expect(await rejection(client.listBooks())).toMatchObject({ code: 'STORAGE_ERROR', message: STORAGE_MESSAGES.failed });
    const storage = new IndexedDbStorage(dbName(), broken as never);
    expect(await rejection(storage.save({ books: [], sagas: [] }))).toMatchObject({ code: 'STORAGE_ERROR' });
  });
});
