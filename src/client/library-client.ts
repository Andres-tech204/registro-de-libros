import type { ErrorDetail } from '../domain/errors.js';
import type { Book, Reading, Saga, Status } from '../domain/types.js';

export type { Book, ErrorDetail, Reading, Saga, Status };

export interface NewBookInput {
  title: string;
  author: string;
  year?: number | null;
  standalone?: boolean;
  sagaId?: string | null;
  order?: number | null;
}

export interface BookChangesInput {
  title?: string;
  author?: string;
  year?: number | null;
  standalone?: boolean;
}

/** Lectura nueva: terminada si `finished` es true o hay `finishedAt`; si no, en curso. */
export interface NewReadingInput {
  startedAt?: string | null;
  finishedAt?: string | null;
  finished?: boolean;
  rating?: number | null;
  review?: string | null;
}

/** Cambios de una lectura. `finished` solo admite true: una lectura terminada no se reabre. */
export interface ReadingChangesInput {
  startedAt?: string | null;
  finishedAt?: string | null;
  finished?: true;
  rating?: number | null;
  review?: string | null;
}

export interface NewSagaInput {
  name: string;
  author: string;
}

export interface SagaChangesInput {
  name?: string;
  author?: string;
}

/** Códigos de error: los de la API más `NETWORK_ERROR` (sin conexión), `STORAGE_ERROR` (almacenamiento del dispositivo) y `UNKNOWN_ERROR`. */
export type ClientErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_JSON'
  | 'NOT_FOUND'
  | 'STANDALONE_BOOK'
  | 'BOOK_IN_SAGA'
  | 'ALREADY_IN_POSITION'
  | 'ORDER_TAKEN'
  | 'NOT_IN_SAGA'
  | 'READING_IN_PROGRESS'
  | 'NETWORK_ERROR'
  | 'STORAGE_ERROR'
  | 'UNKNOWN_ERROR';

/** Error de cualquier implementación del cliente. `message` está pensado para mostrarse al usuario. */
export class ClientError extends Error {
  constructor(
    readonly code: ClientErrorCode | (string & {}),
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'ClientError';
  }
}

/**
 * Acceso a los datos de libros y sagas. La interfaz depende solo de este contrato:
 * hoy lo cumple la API por HTTP; en la PWA lo cumplirá un almacenamiento local.
 */
export interface LibraryClient {
  listBooks(): Promise<Book[]>;
  getBook(id: string): Promise<Book>;
  createBook(input: NewBookInput): Promise<Book>;
  updateBook(id: string, changes: BookChangesInput): Promise<Book>;
  deleteBook(id: string): Promise<void>;
  assignToSaga(bookId: string, sagaId: string, order: number): Promise<Book>;
  removeFromSaga(bookId: string): Promise<Book>;

  /** Las operaciones de lecturas devuelven el libro completo, con estado y nota recalculados. */
  addReading(bookId: string, input: NewReadingInput): Promise<Book>;
  updateReading(bookId: string, readingId: string, changes: ReadingChangesInput): Promise<Book>;
  deleteReading(bookId: string, readingId: string): Promise<Book>;

  listSagas(): Promise<Saga[]>;
  getSaga(id: string): Promise<Saga>;
  createSaga(input: NewSagaInput): Promise<Saga>;
  updateSaga(id: string, changes: SagaChangesInput): Promise<Saga>;
  deleteSaga(id: string): Promise<void>;
  listSagaBooks(sagaId: string): Promise<Book[]>;
}
