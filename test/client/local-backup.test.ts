import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../../src/client/backup.js';
import { IndexedDbStorage, type LibraryStorage } from '../../src/client/indexeddb-storage.js';
import { ClientError } from '../../src/client/library-client.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { STORAGE_MESSAGES } from '../../src/client/stored-data.js';
import type { StoreData } from '../../src/store/in-memory-store.js';

let n = 0;
const dbName = () => `copia-${++n}`;

async function libraryWithDune(name: string) {
  const client = new LocalLibraryClient(new IndexedDbStorage(name));
  const saga = await client.createSaga({ name: 'Dune', author: 'Frank Herbert' });
  const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert', sagaId: saga.id, order: 1 });
  await client.addReading(book.id, { finished: true, rating: 9 });
  return client;
}

describe('exportar y reemplazar en el cliente local', () => {
  it('exportData devuelve todo lo guardado sin cambiar nada', async () => {
    const name = dbName();
    const client = await libraryWithDune(name);
    const data = await client.exportData();
    expect(data.books.map((b) => b.title)).toEqual(['Dune']);
    expect(data.books[0]?.readings).toHaveLength(1);
    expect(data.sagas.map((s) => s.name)).toEqual(['Dune']);
    // Es una copia: modificarla no toca lo guardado.
    data.books.length = 0;
    expect(await new LocalLibraryClient(new IndexedDbStorage(name)).listBooks()).toHaveLength(1);
  });

  it('replaceData deja exactamente los datos nuevos, también tras recargar', async () => {
    const source = await libraryWithDune(dbName());
    const incoming = await source.exportData();

    const name = dbName();
    const target = new LocalLibraryClient(new IndexedDbStorage(name));
    await target.createBook({ title: 'Emma', author: 'Jane Austen' });
    await target.createSaga({ name: 'Otra', author: 'Alguien' });
    await target.replaceData(incoming);

    const reloaded = new LocalLibraryClient(new IndexedDbStorage(name));
    expect(await reloaded.exportData()).toEqual(incoming);
  });

  it('exportar, cambiar e importar el fichero devuelve exactamente lo exportado', async () => {
    const client = await libraryWithDune(dbName());
    const before = await client.exportData();
    const file = serializeBackup(before, new Date());
    const [book] = await client.listBooks();
    await client.deleteBook(book?.id ?? '');
    await client.createBook({ title: 'Emma', author: 'Jane Austen' });
    await client.replaceData(parseBackup(file));
    expect(await client.exportData()).toEqual(before);
  });

  it('se puede seguir usando la app con los datos importados', async () => {
    const incoming = await (await libraryWithDune(dbName())).exportData();
    const client = new LocalLibraryClient(new IndexedDbStorage(dbName()));
    await client.replaceData(incoming);
    const id = incoming.books[0]?.id ?? '';
    const book = await client.addReading(id, { startedAt: '2026-12-01' });
    expect(book.status).toBe('leyendo');
    expect(book.readings).toHaveLength(2);
    await expect(client.addReading(id, {})).rejects.toMatchObject({ code: 'READING_IN_PROGRESS' });
  });

  it('si no se puede guardar: STORAGE_ERROR y los datos anteriores quedan intactos', async () => {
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
    await client.createBook({ title: 'Emma', author: 'Jane Austen' });
    const before = await client.exportData();
    full = true;
    const incoming = await (await libraryWithDune(dbName())).exportData();
    await expect(client.replaceData(incoming)).rejects.toMatchObject({ code: 'STORAGE_ERROR', message: STORAGE_MESSAGES.failed });
    expect(await client.exportData()).toEqual(before);
  });

  it('reemplazar espera a las operaciones en curso y las siguientes ven los datos nuevos', async () => {
    const incoming = await (await libraryWithDune(dbName())).exportData();
    const client = new LocalLibraryClient(new IndexedDbStorage(dbName()));
    const creating = client.createBook({ title: 'Emma', author: 'Jane Austen' });
    const replacing = client.replaceData(incoming);
    const listing = client.listBooks();
    await Promise.all([creating, replacing]);
    expect((await listing).map((b) => b.title)).toEqual(['Dune']);
  });
});
