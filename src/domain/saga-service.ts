import { randomUUID } from 'node:crypto';
import type { InMemoryStore } from '../store/in-memory-store.js';
import { NotFoundError } from './errors.js';
import type { Book, Saga } from './types.js';

export interface NewSaga {
  name: string;
  author: string;
}

export interface SagaChanges {
  name?: string;
  author?: string;
}

export class SagaService {
  constructor(private readonly store: InMemoryStore) {}

  list(): Saga[] {
    return this.store.listSagas();
  }

  get(id: string): Saga {
    const saga = this.store.getSaga(id);
    if (!saga) throw new NotFoundError(`No existe ninguna saga con id ${id}`);
    return saga;
  }

  create(input: NewSaga): Saga {
    const saga: Saga = { id: randomUUID(), name: input.name, author: input.author };
    this.store.saveSaga(saga);
    return saga;
  }

  update(id: string, changes: SagaChanges): Saga {
    const current = this.get(id);
    const next: Saga = {
      ...current,
      name: changes.name ?? current.name,
      author: changes.author ?? current.author,
    };
    this.store.saveSaga(next);
    return next;
  }

  /** Borra la saga; sus libros se conservan sin saga y sin orden. */
  delete(id: string): void {
    this.get(id);
    for (const book of this.store.listBooks()) {
      if (book.sagaId === id) this.store.saveBook({ ...book, sagaId: null, order: null });
    }
    this.store.deleteSaga(id);
  }

  /** Libros de la saga ordenados por `order` ascendente. */
  listBooks(id: string): Book[] {
    this.get(id);
    return this.store
      .listBooks()
      .filter((book) => book.sagaId === id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
}
