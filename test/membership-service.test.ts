import { beforeEach, describe, expect, it } from 'vitest';
import { BookService } from '../src/domain/book-service.js';
import { ConflictError, DomainError, NotFoundError } from '../src/domain/errors.js';
import type { Book } from '../src/domain/types.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

let store: InMemoryStore;
let books: BookService;
beforeEach(() => {
  store = new InMemoryStore();
  books = new BookService(store);
  store.saveSaga({ id: 'A', name: 'Saga A', author: 'X' });
  store.saveSaga({ id: 'B', name: 'Saga B', author: 'X' });
});

const newBook = (extra: Partial<Book> = {}) => books.create({ title: 'T', author: 'X', ...extra });

function errorOf(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e;
    throw e;
  }
  throw new Error('se esperaba un error');
}

describe('assignToSaga', () => {
  it('asigna un libro sin saga', () => {
    const b = newBook();
    expect(books.assignToSaga(b.id, 'A', 1)).toMatchObject({ sagaId: 'A', order: 1 });
  });

  it('cambia de saga liberando el orden anterior', () => {
    const b = newBook();
    books.assignToSaga(b.id, 'A', 3);
    books.assignToSaga(b.id, 'B', 1);
    expect(books.get(b.id)).toMatchObject({ sagaId: 'B', order: 1 });
    const other = newBook();
    expect(books.assignToSaga(other.id, 'A', 3)).toMatchObject({ sagaId: 'A', order: 3 });
  });

  it('cambia el orden dentro de la misma saga', () => {
    const b = newBook();
    books.assignToSaga(b.id, 'A', 2);
    expect(books.assignToSaga(b.id, 'A', 2.5).order).toBe(2.5);
  });

  it('404 si el libro no existe', () => {
    expect(errorOf(() => books.assignToSaga('nope', 'A', 1))).toBeInstanceOf(NotFoundError);
  });

  it('404 si la saga no existe, sin cambios', () => {
    const b = newBook();
    expect(errorOf(() => books.assignToSaga(b.id, 'nope', 1))).toBeInstanceOf(NotFoundError);
    expect(books.get(b.id)).toEqual(b);
  });

  it('409 STANDALONE_BOOK para un libro independiente, sin cambios', () => {
    const b = newBook({ standalone: true });
    expect(errorOf(() => books.assignToSaga(b.id, 'A', 1)).code).toBe('STANDALONE_BOOK');
    expect(books.get(b.id)).toEqual(b);
  });

  it('409 ALREADY_IN_POSITION con la misma saga y el mismo orden, sin cambios', () => {
    const b = books.assignToSaga(newBook().id, 'A', 2);
    const err = errorOf(() => books.assignToSaga(b.id, 'A', 2));
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe('ALREADY_IN_POSITION');
    expect(books.get(b.id)).toEqual(b);
  });

  it('409 ORDER_TAKEN si otro libro tiene ese orden, sin cambios', () => {
    books.assignToSaga(newBook().id, 'A', 1);
    const b = newBook();
    expect(errorOf(() => books.assignToSaga(b.id, 'A', 1)).code).toBe('ORDER_TAKEN');
    expect(books.get(b.id)).toEqual(b);
  });

  it('permite el mismo orden en sagas distintas', () => {
    books.assignToSaga(newBook().id, 'A', 1);
    expect(books.assignToSaga(newBook().id, 'B', 1)).toMatchObject({ sagaId: 'B', order: 1 });
  });

  it('prioridad: saga inexistente (404) antes que orden ocupado (409)', () => {
    books.assignToSaga(newBook().id, 'A', 1);
    const b = newBook({ standalone: true });
    expect(errorOf(() => books.assignToSaga(b.id, 'nope', 1)).status).toBe(404);
    expect(errorOf(() => books.assignToSaga(b.id, 'A', 1)).code).toBe('STANDALONE_BOOK');
  });

  it('prioridad: misma posición antes que orden ocupado', () => {
    const b = books.assignToSaga(newBook().id, 'A', 1);
    expect(errorOf(() => books.assignToSaga(b.id, 'A', 1)).code).toBe('ALREADY_IN_POSITION');
  });
});

describe('removeFromSaga', () => {
  it('saca el libro y libera su orden', () => {
    const b = books.assignToSaga(newBook().id, 'A', 2);
    expect(books.removeFromSaga(b.id)).toMatchObject({ sagaId: null, order: null });
    expect(books.assignToSaga(newBook().id, 'A', 2).order).toBe(2);
  });

  it('404 si el libro no existe', () => {
    expect(errorOf(() => books.removeFromSaga('nope'))).toBeInstanceOf(NotFoundError);
  });

  it('409 NOT_IN_SAGA si no está en saga, sin cambios', () => {
    const b = newBook({ status: 'leido', rating: 7 });
    const err = errorOf(() => books.removeFromSaga(b.id));
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe('NOT_IN_SAGA');
    expect(books.get(b.id)).toEqual(b);
  });
});

describe('create con saga', () => {
  it('crea dentro de la saga', () => {
    expect(newBook({ sagaId: 'A', order: 1 })).toMatchObject({ sagaId: 'A', order: 1 });
  });

  it.each([
    [{ sagaId: 'nope', order: 1 }, 'NOT_FOUND'],
    [{ sagaId: 'A', order: 1, standalone: true }, 'STANDALONE_BOOK'],
  ])('rechaza %j con %s y no crea el libro', (extra, code) => {
    expect(errorOf(() => newBook(extra)).code).toBe(code);
    expect(books.list()).toEqual([]);
  });

  it('rechaza un orden ocupado y no crea el libro', () => {
    newBook({ sagaId: 'A', order: 1 });
    expect(errorOf(() => newBook({ sagaId: 'A', order: 1 })).code).toBe('ORDER_TAKEN');
    expect(books.list()).toHaveLength(1);
  });
});
