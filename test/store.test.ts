import { describe, expect, it } from 'vitest';
import type { Book } from '../src/domain/types.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

const book = (id: string, title = id): Book => ({
  id, title, author: 'A', year: null, status: 'por_leer', rating: null, standalone: false, sagaId: null, order: null, readings: [],
});

describe('InMemoryStore', () => {
  it('guarda, obtiene y lista libros en orden de inserción', () => {
    const store = new InMemoryStore();
    store.saveBook(book('b1'));
    store.saveBook(book('b2'));
    expect(store.getBook('b1')?.title).toBe('b1');
    expect(store.listBooks().map((b) => b.id)).toEqual(['b1', 'b2']);
  });

  it('actualizar un libro no cambia su posición en el listado', () => {
    const store = new InMemoryStore();
    store.saveBook(book('b1'));
    store.saveBook(book('b2'));
    store.saveBook(book('b1', 'nuevo'));
    expect(store.listBooks().map((b) => b.title)).toEqual(['nuevo', 'b2']);
  });

  it('borra libros e indica si existían', () => {
    const store = new InMemoryStore();
    store.saveBook(book('b1'));
    expect(store.deleteBook('b1')).toBe(true);
    expect(store.deleteBook('b1')).toBe(false);
    expect(store.getBook('b1')).toBeUndefined();
  });

  it('guarda, lista y borra sagas', () => {
    const store = new InMemoryStore();
    store.saveSaga({ id: 's1', name: 'S1', author: 'A' });
    store.saveSaga({ id: 's2', name: 'S2', author: 'A' });
    expect(store.listSagas().map((s) => s.id)).toEqual(['s1', 's2']);
    expect(store.deleteSaga('s1')).toBe(true);
    expect(store.getSaga('s1')).toBeUndefined();
  });
});
