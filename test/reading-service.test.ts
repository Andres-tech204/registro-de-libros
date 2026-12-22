import { beforeEach, describe, expect, it } from 'vitest';
import { BookService } from '../src/domain/book-service.js';
import { ConflictError, NotFoundError, ValidationError } from '../src/domain/errors.js';
import { ReadingService } from '../src/domain/reading-service.js';
import type { Reading } from '../src/domain/types.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

let books: BookService;
let readings: ReadingService;
let bookId: string;
beforeEach(() => {
  const store = new InMemoryStore();
  books = new BookService(store);
  readings = new ReadingService(store);
  bookId = books.create({ title: 'Dune', author: 'Frank Herbert' }).id;
});

function errorOf(fn: () => unknown): Error & { code?: string } {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  throw new Error('No lanzó ningún error');
}

describe('Registrar una lectura', () => {
  it('empezar a leer deja una lectura en curso y el libro leyendo', () => {
    const book = readings.add(bookId, { startedAt: '2026-12-22' });
    expect(book.status).toBe('leyendo');
    expect(book.readings).toEqual([
      { id: expect.any(String), startedAt: '2026-12-22', finishedAt: null, finished: false, rating: null, review: null },
    ]);
  });

  it('registrar una lectura antigua sin fechas', () => {
    const book = readings.add(bookId, { finished: true, rating: 7 });
    expect(book.readings.at(0) as Reading).toMatchObject({ startedAt: null, finishedAt: null, finished: true, rating: 7 });
    expect(book).toMatchObject({ status: 'leido', rating: 7 });
  });

  it('una fecha de fin la deja terminada', () => {
    const book = readings.add(bookId, { startedAt: '2024-02-01', finishedAt: '2024-03-10', rating: 8, review: 'Muy buena' });
    expect(book.readings.at(0) as Reading).toMatchObject({ finished: true, finishedAt: '2024-03-10', rating: 8, review: 'Muy buena' });
  });

  it('404 si el libro no existe', () => {
    expect(errorOf(() => readings.add('nope', {}))).toBeInstanceOf(NotFoundError);
  });
});

describe('Releer no borra las lecturas anteriores', () => {
  it('empezar una relectura conserva la anterior', () => {
    readings.add(bookId, { finished: true, rating: 7, review: 'Lento al principio' });
    const book = readings.add(bookId, { startedAt: '2026-12-22' });
    expect(book.readings).toHaveLength(2);
    expect(book.readings.at(1) as Reading).toMatchObject({ rating: 7, review: 'Lento al principio' });
    expect((book.readings.at(0) as Reading).finished).toBe(false);
    expect(book).toMatchObject({ status: 'leyendo', rating: 7 });
  });
});

describe('Solo una lectura en curso por libro', () => {
  it('409 READING_IN_PROGRESS sin cambios', () => {
    const before = readings.add(bookId, {});
    const err = errorOf(() => readings.add(bookId, {}));
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe('READING_IN_PROGRESS');
    expect(books.get(bookId)).toEqual(before);
  });

  it('permite registrar una terminada con otra en curso', () => {
    readings.add(bookId, {});
    const book = readings.add(bookId, { finished: true });
    expect(book.readings.map((r) => r.finished)).toEqual([false, true]);
  });
});

describe('Terminar y corregir una lectura', () => {
  it('terminar con nota y reseña', () => {
    const r = readings.add(bookId, { startedAt: '2026-12-01' }).readings.at(0) as Reading;
    const book = readings.update(bookId, r.id, { finishedAt: '2026-12-30', rating: 9, review: 'Mejor en la relectura' });
    expect(book.readings.at(0) as Reading).toMatchObject({ finished: true, finishedAt: '2026-12-30', rating: 9, review: 'Mejor en la relectura' });
    expect(book).toMatchObject({ status: 'leido', rating: 9 });
  });

  it('terminar sin nota', () => {
    const r = readings.add(bookId, {}).readings.at(0) as Reading;
    expect(readings.update(bookId, r.id, { finished: true }).readings.at(0) as Reading).toMatchObject({ finished: true, rating: null });
  });

  it('corregir la reseña solo cambia ese campo', () => {
    const other = readings.add(bookId, { finishedAt: '2020-01-01', review: 'Otra' }).readings.at(0) as Reading;
    const r = readings.add(bookId, { finishedAt: '2024-01-01', review: 'Muy buna', rating: 8 }).readings.at(0) as Reading;
    const book = readings.update(bookId, r.id, { review: 'Muy buena' });
    expect(book.readings.find((x) => x.id === r.id)).toEqual({ ...r, review: 'Muy buena' });
    expect(book.readings.find((x) => x.id === other.id)).toEqual(other);
  });

  it('cambiar la nota de una lectura pasada no toca la otra', () => {
    const first = readings.add(bookId, { finishedAt: '2024-01-01', rating: 7 }).readings.at(0) as Reading;
    readings.add(bookId, { finishedAt: '2026-01-01', rating: 9 });
    const book = readings.update(bookId, first.id, { rating: 6 });
    expect(book.readings.map((r) => r.rating)).toEqual([9, 6]);
    expect(book.rating).toBe(9);
  });

  it('quitar la fecha de fin la deja terminada y la reordena', () => {
    const r = readings.add(bookId, { finishedAt: '2024-01-01' }).readings.at(0) as Reading;
    readings.add(bookId, { finishedAt: '2023-01-01' });
    const book = readings.update(bookId, r.id, { finishedAt: null });
    expect(book.readings.at(1) as Reading).toMatchObject({ id: r.id, finished: true, finishedAt: null });
  });

  it('no se puede reabrir una lectura terminada', () => {
    const before = readings.add(bookId, { finished: true });
    const err = errorOf(() => readings.update(bookId, (before.readings.at(0) as Reading).id, { finished: false }));
    expect(err).toBeInstanceOf(ValidationError);
    expect(books.get(bookId)).toEqual(before);
  });

  it('404 si la lectura no pertenece al libro', () => {
    const other = books.create({ title: 'Otro', author: 'A' }).id;
    const r = readings.add(other, {}).readings.at(0) as Reading;
    expect(errorOf(() => readings.update(bookId, r.id, {}))).toBeInstanceOf(NotFoundError);
    expect(errorOf(() => readings.remove(bookId, r.id))).toBeInstanceOf(NotFoundError);
  });
});

describe('Borrar una lectura', () => {
  it('borrar la relectura en curso devuelve el libro a leído con su nota', () => {
    readings.add(bookId, { finished: true, rating: 8 });
    const open = readings.add(bookId, {}).readings.at(0) as Reading;
    const book = readings.remove(bookId, open.id);
    expect(book.readings).toHaveLength(1);
    expect(book).toMatchObject({ status: 'leido', rating: 8 });
  });

  it('borrar la única lectura vuelve a por leer', () => {
    const r = readings.add(bookId, { finished: true, rating: 8 }).readings.at(0) as Reading;
    expect(readings.remove(bookId, r.id)).toMatchObject({ status: 'por_leer', rating: null, readings: [] });
  });
});

describe('Reglas de la lectura completa', () => {
  it('nota a una lectura en curso: 400 sin cambios', () => {
    const before = readings.add(bookId, {});
    expect(errorOf(() => readings.update(bookId, (before.readings.at(0) as Reading).id, { rating: 8 }))).toBeInstanceOf(ValidationError);
    expect(books.get(bookId)).toEqual(before);
  });

  it('crear una lectura en curso con reseña: 400 y no se crea', () => {
    expect(errorOf(() => readings.add(bookId, { review: 'Empieza bien' }))).toBeInstanceOf(ValidationError);
    expect(books.get(bookId).readings).toEqual([]);
  });

  it('fin antes del inicio: 400', () => {
    const err = errorOf(() => readings.add(bookId, { startedAt: '2026-03-10', finishedAt: '2026-02-01' }));
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details?.at(0)?.field).toBe('finishedAt');
  });

  it('finished false con fecha de fin: 400', () => {
    expect(errorOf(() => readings.add(bookId, { finished: false, finishedAt: '2026-01-01' }))).toBeInstanceOf(ValidationError);
  });
});

describe('Borrar un libro borra sus lecturas', () => {
  it('las operaciones sobre sus lecturas dan 404', () => {
    const r = readings.add(bookId, {}).readings.at(0) as Reading;
    books.delete(bookId);
    expect(errorOf(() => readings.update(bookId, r.id, {}))).toBeInstanceOf(NotFoundError);
  });
});

describe('Actualizar un libro no toca sus lecturas', () => {
  it('conserva lecturas, estado y nota', () => {
    const withReading = readings.add(bookId, { finished: true, rating: 8 });
    expect(books.update(bookId, { year: 1966 })).toEqual({ ...withReading, year: 1966 });
  });
});
