import { beforeEach, describe, expect, it } from 'vitest';
import { BookService } from '../src/domain/book-service.js';
import { ConflictError, NotFoundError } from '../src/domain/errors.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

let store: InMemoryStore;
let books: BookService;
beforeEach(() => {
  store = new InMemoryStore();
  books = new BookService(store);
});

const base = { title: 'Dune', author: 'Frank Herbert' };

describe('BookService: creación, consulta y borrado', () => {
  it('crea con valores por defecto', () => {
    expect(books.create(base)).toMatchObject({
      ...base, id: expect.any(String), year: null, status: 'por_leer', rating: null, standalone: false, sagaId: null, order: null,
      readings: [],
    });
  });

  it('lista en orden de creación y obtiene por id', () => {
    const a = books.create(base);
    const b = books.create({ ...base, title: 'Dune Messiah' });
    expect(books.list().map((x) => x.id)).toEqual([a.id, b.id]);
    expect(books.get(b.id).title).toBe('Dune Messiah');
  });

  it('lanza NotFoundError para un id inexistente', () => {
    expect(() => books.get('nope')).toThrow(NotFoundError);
    expect(() => books.update('nope', {})).toThrow(NotFoundError);
    expect(() => books.delete('nope')).toThrow(NotFoundError);
  });

  it('borra un libro', () => {
    const a = books.create(base);
    books.delete(a.id);
    expect(books.list()).toEqual([]);
  });

  it('actualiza solo los campos enviados', () => {
    const a = books.create({ ...base, year: 1965 });
    expect(books.update(a.id, { year: 1966 })).toEqual({ ...a, year: 1966 });
    expect(books.update(a.id, { year: null }).year).toBeNull();
  });
});

describe('Marca de libro independiente', () => {
  it('permite marcar y quitar la marca', () => {
    const a = books.create(base);
    expect(books.update(a.id, { standalone: true }).standalone).toBe(true);
    expect(books.update(a.id, { standalone: false }).standalone).toBe(false);
  });

  it('rechaza con 409 marcar independiente un libro en saga, sin cambios', () => {
    store.saveSaga({ id: 's1', name: 'S', author: 'A' });
    const a = books.create({ ...base, sagaId: 's1', order: 1 });
    const err = (() => {
      try {
        books.update(a.id, { standalone: true });
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).code).toBe('BOOK_IN_SAGA');
    expect(books.get(a.id)).toMatchObject({ standalone: false, sagaId: 's1', order: 1 });
  });
});
