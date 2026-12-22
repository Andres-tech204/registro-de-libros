import { beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from '../src/domain/errors.js';
import { SagaService } from '../src/domain/saga-service.js';
import type { Book } from '../src/domain/types.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

let store: InMemoryStore;
let sagas: SagaService;
beforeEach(() => {
  store = new InMemoryStore();
  sagas = new SagaService(store);
});

function addBook(id: string, sagaId: string | null = null, order: number | null = null): Book {
  const book: Book = { id, title: id, author: 'A', year: null, status: 'por_leer', rating: null, standalone: false, sagaId, order, readings: [] };
  store.saveBook(book);
  return book;
}

describe('SagaService', () => {
  it('crea, obtiene, lista y actualiza sagas', () => {
    const s = sagas.create({ name: 'Dune', author: 'Frank Herbert' });
    expect(sagas.get(s.id)).toEqual(s);
    expect(sagas.list()).toEqual([s]);
    expect(sagas.update(s.id, { name: 'Crónicas de Dune' })).toEqual({ ...s, name: 'Crónicas de Dune' });
  });

  it('lanza NotFoundError para una saga inexistente', () => {
    expect(() => sagas.get('nope')).toThrow(NotFoundError);
    expect(() => sagas.update('nope', {})).toThrow(NotFoundError);
    expect(() => sagas.delete('nope')).toThrow(NotFoundError);
    expect(() => sagas.listBooks('nope')).toThrow(NotFoundError);
  });

  it('al borrar una saga sus libros quedan sin saga y sin orden', () => {
    const s = sagas.create({ name: 'S', author: 'A' });
    const other = sagas.create({ name: 'Otra', author: 'A' });
    addBook('b1', s.id, 1);
    addBook('b2', s.id, 2);
    addBook('b3', other.id, 1);
    sagas.delete(s.id);
    expect(store.getSaga(s.id)).toBeUndefined();
    expect(store.getBook('b1')).toMatchObject({ sagaId: null, order: null });
    expect(store.getBook('b2')).toMatchObject({ sagaId: null, order: null });
    expect(store.getBook('b3')).toMatchObject({ sagaId: other.id, order: 1 });
  });

  it('lista los libros de la saga por orden ascendente, con decimales', () => {
    const s = sagas.create({ name: 'S', author: 'A' });
    addBook('dos', s.id, 2);
    addBook('uno', s.id, 1);
    addBook('fuera');
    addBook('uno-y-medio', s.id, 1.5);
    expect(sagas.listBooks(s.id).map((b) => b.id)).toEqual(['uno', 'uno-y-medio', 'dos']);
  });

  it('una saga sin libros devuelve una lista vacía', () => {
    const s = sagas.create({ name: 'S', author: 'A' });
    expect(sagas.listBooks(s.id)).toEqual([]);
  });
});
