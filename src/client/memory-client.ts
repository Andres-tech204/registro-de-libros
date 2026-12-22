import { BookService } from '../domain/book-service.js';
import { ReadingService } from '../domain/reading-service.js';
import { SagaService } from '../domain/saga-service.js';
import {
  assignSagaSchema,
  createBookSchema,
  createReadingSchema,
  createSagaSchema,
  updateBookSchema,
  updateReadingSchema,
  updateSagaSchema,
} from '../http/schemas.js';
import { InMemoryStore } from '../store/in-memory-store.js';
import type {
  Book,
  BookChangesInput,
  LibraryClient,
  NewBookInput,
  NewReadingInput,
  NewSagaInput,
  ReadingChangesInput,
  Saga,
  SagaChangesInput,
} from './library-client.js';
import { toClientError } from './to-client-error.js';

/**
 * Cliente sin servidor: valida con los mismos esquemas que la API y aplica las
 * mismas reglas del dominio. Base de la futura PWA: solo faltará un almacén persistente.
 */
export class MemoryLibraryClient implements LibraryClient {
  private readonly books: BookService;
  private readonly sagas: SagaService;
  private readonly readings: ReadingService;

  constructor(store: InMemoryStore = new InMemoryStore()) {
    this.books = new BookService(store);
    this.readings = new ReadingService(store);
    this.sagas = new SagaService(store);
  }

  /** Ejecuta una operación devolviendo copias y traduciendo los errores. */
  private run<T>(operation: () => T): Promise<T> {
    try {
      return Promise.resolve(structuredClone(operation()));
    } catch (error) {
      return Promise.reject(toClientError(error));
    }
  }

  listBooks(): Promise<Book[]> {
    return this.run(() => this.books.list());
  }

  getBook(id: string): Promise<Book> {
    return this.run(() => this.books.get(id));
  }

  createBook(input: NewBookInput): Promise<Book> {
    return this.run(() => this.books.create(createBookSchema.parse(input)));
  }

  updateBook(id: string, changes: BookChangesInput): Promise<Book> {
    return this.run(() => {
      const parsed = updateBookSchema.parse(changes);
      return this.books.update(id, parsed);
    });
  }

  deleteBook(id: string): Promise<void> {
    return this.run(() => this.books.delete(id));
  }

  assignToSaga(bookId: string, sagaId: string, order: number): Promise<Book> {
    return this.run(() => {
      const parsed = assignSagaSchema.parse({ sagaId, order });
      return this.books.assignToSaga(bookId, parsed.sagaId, parsed.order);
    });
  }

  removeFromSaga(bookId: string): Promise<Book> {
    return this.run(() => this.books.removeFromSaga(bookId));
  }

  addReading(bookId: string, input: NewReadingInput): Promise<Book> {
    return this.run(() => this.readings.add(bookId, createReadingSchema.parse(input)));
  }

  updateReading(bookId: string, readingId: string, changes: ReadingChangesInput): Promise<Book> {
    return this.run(() => this.readings.update(bookId, readingId, updateReadingSchema.parse(changes)));
  }

  deleteReading(bookId: string, readingId: string): Promise<Book> {
    return this.run(() => this.readings.remove(bookId, readingId));
  }

  listSagas(): Promise<Saga[]> {
    return this.run(() => this.sagas.list());
  }

  getSaga(id: string): Promise<Saga> {
    return this.run(() => this.sagas.get(id));
  }

  createSaga(input: NewSagaInput): Promise<Saga> {
    return this.run(() => this.sagas.create(createSagaSchema.parse(input)));
  }

  updateSaga(id: string, changes: SagaChangesInput): Promise<Saga> {
    return this.run(() => this.sagas.update(id, updateSagaSchema.parse(changes)));
  }

  deleteSaga(id: string): Promise<void> {
    return this.run(() => this.sagas.delete(id));
  }

  listSagaBooks(sagaId: string): Promise<Book[]> {
    return this.run(() => this.sagas.listBooks(sagaId));
  }
}
