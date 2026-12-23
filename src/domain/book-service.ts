import type { InMemoryStore } from '../store/in-memory-store.js';
import { newId } from './ids.js';
import { ConflictError, NotFoundError } from './errors.js';
import type { Book } from './types.js';

/** Datos ya validados en forma (tipos y rangos) por la capa HTTP. */
export interface NewBook {
  title: string;
  author: string;
  year?: number | null;
  standalone?: boolean;
  sagaId?: string | null;
  order?: number | null;
}

export interface BookChanges {
  title?: string;
  author?: string;
  year?: number | null;
  standalone?: boolean;
}

export class BookService {
  constructor(private readonly store: InMemoryStore) {}

  list(): Book[] {
    return this.store.listBooks();
  }

  get(id: string): Book {
    const book = this.store.getBook(id);
    if (!book) throw new NotFoundError(`No existe ningún libro con id ${id}`);
    return book;
  }

  create(input: NewBook): Book {
    const book: Book = {
      id: newId(),
      title: input.title,
      author: input.author,
      year: input.year ?? null,
      // El estado y la nota se derivan de las lecturas (ver `ReadingService`).
      status: 'por_leer',
      rating: null,
      standalone: input.standalone ?? false,
      sagaId: null,
      order: null,
      readings: [],
    };

    const sagaId = input.sagaId ?? null;
    const order = input.order ?? null;
    if (sagaId !== null && order !== null) {
      this.assertCanAssign(book, sagaId, order);
      book.sagaId = sagaId;
      book.order = order;
    }

    this.store.saveBook(book);
    return book;
  }

  update(id: string, changes: BookChanges): Book {
    const current = this.get(id);
    const next: Book = { ...current };

    if (changes.title !== undefined) next.title = changes.title;
    if (changes.author !== undefined) next.author = changes.author;
    if (changes.year !== undefined) next.year = changes.year;
    if (changes.standalone !== undefined) next.standalone = changes.standalone;

    // Las reglas se comprueban sobre el estado resultante, antes de guardar nada.
    if (next.standalone && next.sagaId !== null) {
      throw new ConflictError(
        'BOOK_IN_SAGA',
        'El libro pertenece a una saga: sácalo de la saga antes de marcarlo como independiente',
      );
    }

    this.store.saveBook(next);
    return next;
  }

  delete(id: string): void {
    this.get(id);
    this.store.deleteBook(id);
  }

  /** Asigna el libro a una saga, lo cambia de saga o cambia su orden. */
  assignToSaga(id: string, sagaId: string, order: number): Book {
    const book = this.get(id);
    this.assertCanAssign(book, sagaId, order);
    const next: Book = { ...book, sagaId, order };
    this.store.saveBook(next);
    return next;
  }

  removeFromSaga(id: string): Book {
    const book = this.get(id);
    if (book.sagaId === null) {
      throw new ConflictError('NOT_IN_SAGA', 'El libro no está en ninguna saga');
    }
    const next: Book = { ...book, sagaId: null, order: null };
    this.store.saveBook(next);
    return next;
  }

  /**
   * Reglas de asignación en orden de prioridad: saga existente (404), libro
   * independiente (409), misma posición (409) y orden ocupado por otro libro (409).
   */
  private assertCanAssign(book: Book, sagaId: string, order: number): void {
    if (!this.store.getSaga(sagaId)) {
      throw new NotFoundError(`No existe ninguna saga con id ${sagaId}`);
    }
    if (book.standalone) {
      throw new ConflictError(
        'STANDALONE_BOOK',
        'El libro está marcado como independiente: quita la marca antes de asignarlo a una saga',
      );
    }
    if (book.sagaId === sagaId && book.order === order) {
      throw new ConflictError('ALREADY_IN_POSITION', `El libro ya está en esa saga con el orden ${order}`);
    }
    const taken = this.store
      .listBooks()
      .some((other) => other.id !== book.id && other.sagaId === sagaId && other.order === order);
    if (taken) {
      throw new ConflictError('ORDER_TAKEN', `Ya hay otro libro con el orden ${order} en esa saga`);
    }
  }
}
