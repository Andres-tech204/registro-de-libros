import type { ErrorDetail } from '../domain/errors.js';
import type { Book, Saga, Status } from '../domain/types.js';

export type { Book, ErrorDetail, Saga, Status };

export interface NewBookInput {
  title: string;
  author: string;
  year?: number | null;
  status?: Status;
  rating?: number | null;
  standalone?: boolean;
  sagaId?: string | null;
  order?: number | null;
}

export interface BookChangesInput {
  title?: string;
  author?: string;
  year?: number | null;
  status?: Status;
  rating?: number | null;
  standalone?: boolean;
}

export interface NewSagaInput {
  name: string;
  author: string;
}

export interface SagaChangesInput {
  name?: string;
  author?: string;
}

/** Códigos de error: los de la API más `NETWORK_ERROR` (sin conexión) y `UNKNOWN_ERROR`. */
export type ClientErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_JSON'
  | 'NOT_FOUND'
  | 'STANDALONE_BOOK'
  | 'BOOK_IN_SAGA'
  | 'ALREADY_IN_POSITION'
  | 'ORDER_TAKEN'
  | 'NOT_IN_SAGA'
  | 'NETWORK_ERROR'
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

  listSagas(): Promise<Saga[]>;
  getSaga(id: string): Promise<Saga>;
  createSaga(input: NewSagaInput): Promise<Saga>;
  updateSaga(id: string, changes: SagaChangesInput): Promise<Saga>;
  deleteSaga(id: string): Promise<void>;
  listSagaBooks(sagaId: string): Promise<Book[]>;
}
