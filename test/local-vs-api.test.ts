import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDbStorage } from '../src/client/indexeddb-storage.js';
import { LocalLibraryClient } from '../src/client/local-client.js';
import { setup } from './helpers.js';

describe('datos de la página y de la API', () => {
  it('Datos separados de la API: un libro creado con el cliente local no aparece en GET /books', async () => {
    const { http } = setup();
    const local = new LocalLibraryClient(new IndexedDbStorage('separados'));
    await local.createBook({ title: 'Dune', author: 'Frank Herbert' });
    expect((await http().get('/books')).body).toEqual([]);
    expect((await local.listBooks()).map((b) => b.title)).toEqual(['Dune']);
  });
});
