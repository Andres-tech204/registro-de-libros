import type { Book, Saga } from '../domain/types.js';

/** Contenido completo del almacén, en orden de creación. */
export interface StoreData {
  books: Book[];
  sagas: Saga[];
}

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

  /** Copia de todos los datos, en orden de creación. */
  toData(): StoreData {
    return structuredClone({ books: this.listBooks(), sagas: this.listSagas() });
  }

  /** Almacén con una copia de `data`, que conserva su orden. */
  static fromData(data: StoreData): InMemoryStore {
    const store = new InMemoryStore();
    for (const book of structuredClone(data.books)) store.saveBook(book);
    for (const saga of structuredClone(data.sagas)) store.saveSaga(saga);
    return store;
  }
}
