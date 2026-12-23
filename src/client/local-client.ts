/// <reference lib="dom" />
import { InMemoryStore, type StoreData } from '../store/in-memory-store.js';
import type { LibraryBackup } from './backup.js';
import type { LibraryStorage } from './indexeddb-storage.js';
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
import { MemoryLibraryClient } from './memory-client.js';

/** Cerrojo compartido por todas las pestañas del mismo origen (Web Locks), si el navegador lo tiene. */
type LockFn = <T>(task: () => Promise<T>) => Promise<T>;

const LOCK_NAME = 'mis-libros';

function browserLock(): LockFn {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks) return (task) => task();
  return (task) => locks.request(LOCK_NAME, () => task());
}

/**
 * Cliente con los datos en el dispositivo. Cada operación, bajo un cerrojo entre pestañas:
 * carga lo guardado, aplica la operación con las mismas reglas que la API (MemoryLibraryClient
 * sobre un almacén temporal) y, si modificó algo con éxito, lo guarda antes de resolver.
 * Si algo falla, el almacén temporal se descarta y lo guardado queda intacto.
 */
export class LocalLibraryClient implements LibraryClient, LibraryBackup {
  /** Cola de este cliente: sus operaciones van de una en una aunque no haya Web Locks. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly storage: LibraryStorage,
    private readonly crossTabLock: LockFn = browserLock(),
  ) {}

  private lock<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => this.crossTabLock(task));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private read<T>(operation: (client: MemoryLibraryClient) => Promise<T>): Promise<T> {
    return this.lock(async () => {
      const store = InMemoryStore.fromData(await this.storage.load());
      return operation(new MemoryLibraryClient(store));
    });
  }

  private write<T>(operation: (client: MemoryLibraryClient) => Promise<T>): Promise<T> {
    return this.lock(async () => {
      const store = InMemoryStore.fromData(await this.storage.load());
      const result = await operation(new MemoryLibraryClient(store));
      await this.storage.save(store.toData());
      return result;
    });
  }

  /** Todos los datos guardados, en orden de creación (para la copia de seguridad). */
  exportData(): Promise<StoreData> {
    return this.lock(async () => InMemoryStore.fromData(await this.storage.load()).toData());
  }

  /** Sustituye todos los datos por `data` en una única escritura: o se guarda todo o nada. */
  replaceData(data: StoreData): Promise<void> {
    return this.lock(() => this.storage.save(InMemoryStore.fromData(data).toData()));
  }

  listBooks(): Promise<Book[]> {
    return this.read((c) => c.listBooks());
  }

  getBook(id: string): Promise<Book> {
    return this.read((c) => c.getBook(id));
  }

  createBook(input: NewBookInput): Promise<Book> {
    return this.write((c) => c.createBook(input));
  }

  updateBook(id: string, changes: BookChangesInput): Promise<Book> {
    return this.write((c) => c.updateBook(id, changes));
  }

  deleteBook(id: string): Promise<void> {
    return this.write((c) => c.deleteBook(id));
  }

  assignToSaga(bookId: string, sagaId: string, order: number): Promise<Book> {
    return this.write((c) => c.assignToSaga(bookId, sagaId, order));
  }

  removeFromSaga(bookId: string): Promise<Book> {
    return this.write((c) => c.removeFromSaga(bookId));
  }

  addReading(bookId: string, input: NewReadingInput): Promise<Book> {
    return this.write((c) => c.addReading(bookId, input));
  }

  updateReading(bookId: string, readingId: string, changes: ReadingChangesInput): Promise<Book> {
    return this.write((c) => c.updateReading(bookId, readingId, changes));
  }

  deleteReading(bookId: string, readingId: string): Promise<Book> {
    return this.write((c) => c.deleteReading(bookId, readingId));
  }

  listSagas(): Promise<Saga[]> {
    return this.read((c) => c.listSagas());
  }

  getSaga(id: string): Promise<Saga> {
    return this.read((c) => c.getSaga(id));
  }

  createSaga(input: NewSagaInput): Promise<Saga> {
    return this.write((c) => c.createSaga(input));
  }

  updateSaga(id: string, changes: SagaChangesInput): Promise<Saga> {
    return this.write((c) => c.updateSaga(id, changes));
  }

  deleteSaga(id: string): Promise<void> {
    return this.write((c) => c.deleteSaga(id));
  }

  listSagaBooks(sagaId: string): Promise<Book[]> {
    return this.read((c) => c.listSagaBooks(sagaId));
  }
}
