import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

describe('Crear y consultar sagas', () => {
  it('creación válida → 201 y se puede consultar', async () => {
    const { http } = setup();
    const res = await http().post('/sagas').send({ name: 'Dune', author: 'Frank Herbert' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(String), name: 'Dune', author: 'Frank Herbert' });
    const get = await http().get(`/sagas/${res.body.id}`);
    expect(get.status).toBe(200);
    expect(get.body).toEqual(res.body);
  });

  it.each([{ author: 'A' }, { name: 'N' }, { name: '', author: 'A' }, { name: 'N', author: 'A', extra: 1 }])(
    'datos incompletos o inválidos %j → 400 y no se crea',
    async (body) => {
      const { http } = setup();
      expect((await http().post('/sagas').send(body)).status).toBe(400);
      expect((await http().get('/sagas')).body).toEqual([]);
    },
  );

  it('lista las sagas en orden de creación', async () => {
    const { http, createSaga } = setup();
    const a = await createSaga({ name: 'A' });
    const b = await createSaga({ name: 'B' });
    const res = await http().get('/sagas');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([a, b]);
  });

  it('saga inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().get('/sagas/no-existe')).status).toBe(404);
  });
});

describe('Actualizar una saga', () => {
  it('renombrar conserva sus libros', async () => {
    const { http, createSaga, createBook, getBook, placeInSaga } = setup();
    const s = await createSaga();
    const b = await createBook();
    await placeInSaga(b.id, s.id, 1);
    const res = await http().patch(`/sagas/${s.id}`).send({ name: 'Crónicas de Dune' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...s, name: 'Crónicas de Dune' });
    expect(await getBook(b.id)).toMatchObject({ sagaId: s.id, order: 1 });
  });

  it('nombre vacío → 400 sin cambios', async () => {
    const { http, createSaga } = setup();
    const s = await createSaga();
    expect((await http().patch(`/sagas/${s.id}`).send({ name: '' })).status).toBe(400);
    expect((await http().get(`/sagas/${s.id}`)).body).toEqual(s);
  });

  it('saga inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().patch('/sagas/no-existe').send({ name: 'X' })).status).toBe(404);
  });
});

describe('Borrar una saga conserva sus libros', () => {
  it('borrar saga con libros → 204 y los libros quedan sin saga', async () => {
    const { http, createSaga, createBook, getBook, placeInSaga } = setup();
    const s = await createSaga();
    const b1 = await createBook({ title: 'Dune' });
    const b2 = await createBook({ title: 'Dune Messiah' });
    await placeInSaga(b1.id, s.id, 1);
    await placeInSaga(b2.id, s.id, 2);

    expect((await http().delete(`/sagas/${s.id}`)).status).toBe(204);
    expect((await http().get(`/sagas/${s.id}`)).status).toBe(404);
    expect(await getBook(b1.id)).toMatchObject({ sagaId: null, order: null });
    expect(await getBook(b2.id)).toMatchObject({ sagaId: null, order: null });
  });

  it('saga inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().delete('/sagas/no-existe')).status).toBe(404);
  });
});

describe('Listar libros de una saga en orden', () => {
  it('ordena por order ascendente con decimales', async () => {
    const { http, createSaga, createBook, placeInSaga } = setup();
    const s = await createSaga();
    for (const order of [2, 1, 1.5]) {
      const b = await createBook({ title: `Libro ${order}` });
      await placeInSaga(b.id, s.id, order);
    }
    const res = await http().get(`/sagas/${s.id}/books`);
    expect(res.status).toBe(200);
    expect(res.body.map((b: { order: number }) => b.order)).toEqual([1, 1.5, 2]);
  });

  it('saga sin libros → []', async () => {
    const { http, createSaga } = setup();
    const s = await createSaga();
    const res = await http().get(`/sagas/${s.id}/books`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('saga inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().get('/sagas/no-existe/books')).status).toBe(404);
  });
});
