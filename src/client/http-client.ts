import {
  type Book,
  type BookChangesInput,
  ClientError,
  type ErrorDetail,
  type LibraryClient,
  type NewBookInput,
  type NewReadingInput,
  type NewSagaInput,
  type ReadingChangesInput,
  type Saga,
  type SagaChangesInput,
} from './library-client.js';

export interface HttpLibraryClientOptions {
  /** Prefijo de las URLs. Por defecto vacío: peticiones relativas al origen de la página. */
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

const NETWORK_MESSAGE = 'No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentarlo.';

/** Cliente que usa la API REST. */
export class HttpLibraryClient implements LibraryClient {
  private readonly baseUrl: string;
  private readonly fetch: typeof globalThis.fetch;

  constructor(options: HttpLibraryClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? '';
    this.fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ClientError('NETWORK_ERROR', NETWORK_MESSAGE);
    }

    const text = await response.text();
    let payload: unknown;
    try {
      payload = text ? JSON.parse(text) : undefined;
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string; details?: ErrorDetail[] } } | undefined)?.error;
      throw new ClientError(
        error?.code ?? 'UNKNOWN_ERROR',
        error?.message ?? `El servidor respondió con un error (${response.status}).`,
        error?.details,
      );
    }
    return payload as T;
  }

  listBooks(): Promise<Book[]> {
    return this.request('GET', '/books');
  }

  getBook(id: string): Promise<Book> {
    return this.request('GET', `/books/${encodeURIComponent(id)}`);
  }

  createBook(input: NewBookInput): Promise<Book> {
    return this.request('POST', '/books', input);
  }

  updateBook(id: string, changes: BookChangesInput): Promise<Book> {
    return this.request('PATCH', `/books/${encodeURIComponent(id)}`, changes);
  }

  async deleteBook(id: string): Promise<void> {
    await this.request('DELETE', `/books/${encodeURIComponent(id)}`);
  }

  assignToSaga(bookId: string, sagaId: string, order: number): Promise<Book> {
    return this.request('PUT', `/books/${encodeURIComponent(bookId)}/saga`, { sagaId, order });
  }

  removeFromSaga(bookId: string): Promise<Book> {
    return this.request('DELETE', `/books/${encodeURIComponent(bookId)}/saga`);
  }

  addReading(bookId: string, input: NewReadingInput): Promise<Book> {
    return this.request('POST', `/books/${encodeURIComponent(bookId)}/readings`, input);
  }

  updateReading(bookId: string, readingId: string, changes: ReadingChangesInput): Promise<Book> {
    return this.request('PATCH', this.readingPath(bookId, readingId), changes);
  }

  deleteReading(bookId: string, readingId: string): Promise<Book> {
    return this.request('DELETE', this.readingPath(bookId, readingId));
  }

  private readingPath(bookId: string, readingId: string): string {
    return `/books/${encodeURIComponent(bookId)}/readings/${encodeURIComponent(readingId)}`;
  }

  listSagas(): Promise<Saga[]> {
    return this.request('GET', '/sagas');
  }

  getSaga(id: string): Promise<Saga> {
    return this.request('GET', `/sagas/${encodeURIComponent(id)}`);
  }

  createSaga(input: NewSagaInput): Promise<Saga> {
    return this.request('POST', '/sagas', input);
  }

  updateSaga(id: string, changes: SagaChangesInput): Promise<Saga> {
    return this.request('PATCH', `/sagas/${encodeURIComponent(id)}`, changes);
  }

  async deleteSaga(id: string): Promise<void> {
    await this.request('DELETE', `/sagas/${encodeURIComponent(id)}`);
  }

  listSagaBooks(sagaId: string): Promise<Book[]> {
    return this.request('GET', `/sagas/${encodeURIComponent(sagaId)}/books`);
  }
}
