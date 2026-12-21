import type { Book, Saga } from '../domain/types.js';

/**
 * Almacén en memoria. Los Map conservan el orden de inserción, así que los
 * listados salen en orden de creación; guardar una clave existente no la mueve.
 */
export class InMemoryStore {
  private readonly books = new Map<string, Book>();
  private readonly sagas = new Map<string, Saga>();

  getBook(id: string): Book | undefined {
    return this.books.get(id);
  }

  listBooks(): Book[] {
    return [...this.books.values()];
  }

  saveBook(book: Book): void {
    this.books.set(book.id, book);
  }

  deleteBook(id: string): boolean {
    return this.books.delete(id);
  }

  getSaga(id: string): Saga | undefined {
    return this.sagas.get(id);
  }

  listSagas(): Saga[] {
    return [...this.sagas.values()];
  }

  saveSaga(saga: Saga): void {
    this.sagas.set(saga.id, saga);
  }

  deleteSaga(id: string): boolean {
    return this.sagas.delete(id);
  }
}
