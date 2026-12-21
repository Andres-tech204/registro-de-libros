import request from 'supertest';
import { createApp } from '../src/app.js';
import type { Book, Saga } from '../src/domain/types.js';
import { InMemoryStore } from '../src/store/in-memory-store.js';

/** App con almacén limpio para cada test. */
export function setup() {
  const store = new InMemoryStore();
  const app = createApp(store);
  const http = () => request(app);

  async function createBook(body: Record<string, unknown> = {}): Promise<Book> {
    const res = await http().post('/books').send({ title: 'Dune', author: 'Frank Herbert', ...body });
    if (res.status !== 201) throw new Error(`createBook: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as Book;
  }

  async function createSaga(body: Record<string, unknown> = {}): Promise<Saga> {
    const res = await http().post('/sagas').send({ name: 'Dune', author: 'Frank Herbert', ...body });
    if (res.status !== 201) throw new Error(`createSaga: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as Saga;
  }

  async function getBook(id: string): Promise<Book> {
    return (await http().get(`/books/${id}`).expect(200)).body as Book;
  }

  /** Coloca un libro en una saga a través de la API. */
  async function placeInSaga(bookId: string, sagaId: string, order: number): Promise<Book> {
    const res = await http().put(`/books/${bookId}/saga`).send({ sagaId, order });
    if (res.status !== 200) throw new Error(`placeInSaga: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as Book;
  }

  return { store, app, http, createBook, createSaga, getBook, placeInSaga };
}
