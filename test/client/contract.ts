import { beforeEach, describe, expect, it } from 'vitest';
import { ClientError, type LibraryClient } from '../../src/client/library-client.js';

/**
 * Batería de contrato común a todas las implementaciones de LibraryClient.
 * `factory` debe devolver un cliente con datos vacíos en cada llamada.
 */
export function runClientContract(name: string, factory: () => LibraryClient | Promise<LibraryClient>): void {
  describe(`contrato LibraryClient: ${name}`, () => {
    let client: LibraryClient;
    beforeEach(async () => {
      client = await factory();
    });

    async function rejection(promise: Promise<unknown>): Promise<ClientError> {
      try {
        await promise;
      } catch (error) {
        expect(error).toBeInstanceOf(ClientError);
        return error as ClientError;
      }
      throw new Error('se esperaba que la operación fallara');
    }

    const dune = { title: 'Dune', author: 'Frank Herbert' };

    describe('libros', () => {
      it('crea y lista un libro con los valores por defecto', async () => {
        const created = await client.createBook(dune);
        expect(created).toEqual({
          id: expect.any(String), ...dune, year: null, status: 'por_leer', rating: null, standalone: false, sagaId: null, order: null,
          readings: [],
        });
        expect(await client.listBooks()).toEqual([created]);
      });

      it('obtiene, actualiza y borra un libro', async () => {
        const created = await client.createBook({ ...dune, year: 1965 });
        expect(await client.getBook(created.id)).toEqual(created);
        expect(await client.updateBook(created.id, { year: 1966, standalone: true })).toMatchObject({
          year: 1966, standalone: true,
        });
        await client.deleteBook(created.id);
        expect(await client.listBooks()).toEqual([]);
      });

      it('NOT_FOUND para un libro inexistente', async () => {
        expect((await rejection(client.getBook('no-existe'))).code).toBe('NOT_FOUND');
        expect((await rejection(client.updateBook('no-existe', { year: 1 }))).code).toBe('NOT_FOUND');
        expect((await rejection(client.deleteBook('no-existe'))).code).toBe('NOT_FOUND');
      });

      it('VALIDATION_ERROR con details al crear sin título, sin crear nada', async () => {
        const error = await rejection(client.createBook({ title: '', author: 'A' }));
        expect(error.code).toBe('VALIDATION_ERROR');
        expect(error.details?.map((d) => d.field)).toContain('title');
        expect(error.message).toBeTruthy();
        expect(await client.listBooks()).toEqual([]);
      });

      it('VALIDATION_ERROR al enviar estado o nota al libro, sin cambios', async () => {
        const created = await client.createBook(dune);
        const changes = { status: 'leido', rating: 8 } as unknown as Parameters<LibraryClient['updateBook']>[1];
        expect((await rejection(client.updateBook(created.id, changes))).code).toBe('VALIDATION_ERROR');
        expect(await client.getBook(created.id)).toEqual(created);
      });

      it('los objetos devueltos son copias', async () => {
        const created = await client.createBook(dune);
        created.title = 'mutado';
        const [listed] = await client.listBooks();
        if (listed) listed.author = 'mutado';
        expect(await client.getBook(created.id)).toMatchObject(dune);
      });
    });

    describe('lecturas', () => {
      it('leer y releer un libro', async () => {
        const book = await client.createBook(dune);
        const afterFirst = await client.addReading(book.id, { finishedAt: '2024-03-10', rating: 7, review: 'Lento al principio' });
        expect(afterFirst).toMatchObject({ status: 'leido', rating: 7 });
        const reading = await client.addReading(book.id, { startedAt: '2026-12-01' });
        expect(reading).toMatchObject({ status: 'leyendo', rating: 7 });
        const open = reading.readings[0];
        expect(open?.finished).toBe(false);
        const finished = await client.updateReading(book.id, open?.id ?? '', { finishedAt: '2026-12-30', rating: 9 });
        expect(finished).toMatchObject({ status: 'leido', rating: 9 });
        expect(finished.readings.map((r) => [r.finished, r.rating])).toEqual([[true, 9], [true, 7]]);
        expect(finished.readings[1]).toEqual(afterFirst.readings[0]);
        expect(await client.getBook(book.id)).toEqual(finished);
      });

      it('borrar una lectura', async () => {
        const book = await client.createBook(dune);
        const withReading = await client.addReading(book.id, { finished: true, rating: 8 });
        const after = await client.deleteReading(book.id, withReading.readings[0]?.id ?? '');
        expect(after).toMatchObject({ readings: [], status: 'por_leer', rating: null });
      });

      it('READING_IN_PROGRESS al empezar una segunda lectura en curso, sin cambios', async () => {
        const book = await client.createBook(dune);
        const reading = await client.addReading(book.id, {});
        expect((await rejection(client.addReading(book.id, {}))).code).toBe('READING_IN_PROGRESS');
        expect(await client.getBook(book.id)).toEqual(reading);
      });

      it('NOT_FOUND para una lectura que no pertenece al libro', async () => {
        const book = await client.createBook(dune);
        const other = await client.addReading((await client.createBook({ ...dune, title: 'Otro' })).id, {});
        const foreignId = other.readings[0]?.id ?? '';
        expect((await rejection(client.updateReading(book.id, foreignId, { rating: 5 }))).code).toBe('NOT_FOUND');
        expect((await rejection(client.deleteReading(book.id, foreignId))).code).toBe('NOT_FOUND');
        expect((await rejection(client.addReading('no-existe', {}))).code).toBe('NOT_FOUND');
      });

      it('VALIDATION_ERROR con details para nota en una lectura en curso', async () => {
        const book = await client.createBook(dune);
        const error = await rejection(client.addReading(book.id, { rating: 8 }));
        expect(error.code).toBe('VALIDATION_ERROR');
        expect(error.details?.map((d) => d.field)).toContain('rating');
        expect((await client.getBook(book.id)).readings).toEqual([]);
      });
    });

    describe('sagas', () => {
      it('crea, obtiene, lista, actualiza y borra sagas', async () => {
        const saga = await client.createSaga({ name: 'Dune', author: 'Frank Herbert' });
        expect(saga).toEqual({ id: expect.any(String), name: 'Dune', author: 'Frank Herbert' });
        expect(await client.getSaga(saga.id)).toEqual(saga);
        expect(await client.listSagas()).toEqual([saga]);
        expect(await client.updateSaga(saga.id, { name: 'Crónicas de Dune' })).toEqual({ ...saga, name: 'Crónicas de Dune' });
        await client.deleteSaga(saga.id);
        expect(await client.listSagas()).toEqual([]);
        expect((await rejection(client.getSaga(saga.id))).code).toBe('NOT_FOUND');
      });

      it('VALIDATION_ERROR al crear una saga sin nombre', async () => {
        expect((await rejection(client.createSaga({ name: '', author: 'A' }))).code).toBe('VALIDATION_ERROR');
      });

      it('lista los libros de una saga en orden, con decimales', async () => {
        const saga = await client.createSaga({ name: 'S', author: 'A' });
        for (const order of [2, 1, 1.5]) {
          const book = await client.createBook({ title: `L${order}`, author: 'A' });
          await client.assignToSaga(book.id, saga.id, order);
        }
        expect((await client.listSagaBooks(saga.id)).map((b) => b.order)).toEqual([1, 1.5, 2]);
        expect((await rejection(client.listSagaBooks('no-existe'))).code).toBe('NOT_FOUND');
      });

      it('borrar una saga conserva sus libros sin saga', async () => {
        const saga = await client.createSaga({ name: 'S', author: 'A' });
        const book = await client.createBook({ ...dune, sagaId: saga.id, order: 1 });
        await client.deleteSaga(saga.id);
        expect(await client.getBook(book.id)).toMatchObject({ sagaId: null, order: null });
      });
    });

    describe('pertenencia a saga', () => {
      it('asigna, cambia el orden y saca de la saga', async () => {
        const saga = await client.createSaga({ name: 'S', author: 'A' });
        const book = await client.createBook(dune);
        expect(await client.assignToSaga(book.id, saga.id, 1)).toMatchObject({ sagaId: saga.id, order: 1 });
        expect(await client.assignToSaga(book.id, saga.id, 2.5)).toMatchObject({ order: 2.5 });
        expect(await client.removeFromSaga(book.id)).toMatchObject({ sagaId: null, order: null });
      });

      it('ORDER_TAKEN sin cambiar el libro', async () => {
        const saga = await client.createSaga({ name: 'S', author: 'A' });
        await client.createBook({ ...dune, sagaId: saga.id, order: 1 });
        const other = await client.createBook({ title: 'Otro', author: 'A' });
        expect((await rejection(client.assignToSaga(other.id, saga.id, 1))).code).toBe('ORDER_TAKEN');
        expect(await client.getBook(other.id)).toEqual(other);
      });

      it('ALREADY_IN_POSITION, NOT_IN_SAGA, STANDALONE_BOOK y BOOK_IN_SAGA', async () => {
        const saga = await client.createSaga({ name: 'S', author: 'A' });
        const book = await client.assignToSaga((await client.createBook(dune)).id, saga.id, 1);
        expect((await rejection(client.assignToSaga(book.id, saga.id, 1))).code).toBe('ALREADY_IN_POSITION');
        expect((await rejection(client.updateBook(book.id, { standalone: true }))).code).toBe('BOOK_IN_SAGA');
        await client.removeFromSaga(book.id);
        expect((await rejection(client.removeFromSaga(book.id))).code).toBe('NOT_IN_SAGA');
        const solo = await client.createBook({ title: 'Solo', author: 'A', standalone: true });
        expect((await rejection(client.assignToSaga(solo.id, saga.id, 5))).code).toBe('STANDALONE_BOOK');
      });

      it('NOT_FOUND al asignar a una saga inexistente y VALIDATION_ERROR con orden no positivo', async () => {
        const book = await client.createBook(dune);
        expect((await rejection(client.assignToSaga(book.id, 'no-existe', 1))).code).toBe('NOT_FOUND');
        expect((await rejection(client.assignToSaga(book.id, 'no-existe', 0))).code).toBe('VALIDATION_ERROR');
      });
    });
  });
}
