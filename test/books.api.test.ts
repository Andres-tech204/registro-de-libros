import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

describe('Representación y creación de libros', () => {
  it('un libro creado solo con título y autor tiene los opcionales a null', async () => {
    const { http, createBook } = setup();
    const created = await createBook();
    const res = await http().get(`/books/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: created.id, title: 'Dune', author: 'Frank Herbert', year: null, status: 'por_leer', rating: null,
      standalone: false, sagaId: null, order: null,
    });
  });

  it('creación válida responde 201', async () => {
    const { http } = setup();
    const res = await http().post('/books').send({ title: 'Dune', author: 'Frank Herbert', year: 1965 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: expect.any(String), year: 1965, status: 'por_leer', standalone: false });
  });

  it.each([
    [{ author: 'A' }, 'title'],
    [{ title: '', author: 'A' }, 'title'],
    [{ title: 'T' }, 'author'],
    [{ title: 'T', author: '' }, 'author'],
  ])('rechaza %j con 400 y no crea nada', async (body, field) => {
    const { http } = setup();
    const res = await http().post('/books').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('el error de validación identifica el campo title en el mensaje', async () => {
    const { http } = setup();
    const res = await http().post('/books').send({ author: 'A' });
    expect(res.body.error.message).toContain('title');
  });
});

describe('Validación de campos del libro', () => {
  it('estado desconocido → 400 al crear y al actualizar', async () => {
    const { http, createBook } = setup();
    expect((await http().post('/books').send({ title: 'T', author: 'A', status: 'abandonado' })).status).toBe(400);
    const b = await createBook();
    expect((await http().patch(`/books/${b.id}`).send({ status: 'abandonado' })).status).toBe(400);
  });

  it.each([11, 0, 7.5])('nota %j fuera de rango → 400 y la nota no cambia', async (rating) => {
    const { http, createBook, getBook } = setup();
    const b = await createBook({ status: 'leido', rating: 5 });
    expect((await http().patch(`/books/${b.id}`).send({ rating })).status).toBe(400);
    expect((await getBook(b.id)).rating).toBe(5);
  });

  it.each(['mil novecientos', 1965.5])('año %j → 400', async (year) => {
    const { http } = setup();
    expect((await http().post('/books').send({ title: 'T', author: 'A', year })).status).toBe(400);
  });

  it('campo no reconocido → 400', async () => {
    const { http } = setup();
    const res = await http().post('/books').send({ title: 'T', author: 'A', nota: 8 });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({ field: 'nota', message: expect.any(String) });
  });
});

describe('Consultar libros', () => {
  it('lista los libros en orden de creación', async () => {
    const { http, createBook } = setup();
    const a = await createBook({ title: 'A' });
    const b = await createBook({ title: 'B' });
    const res = await http().get('/books');
    expect(res.status).toBe(200);
    expect(res.body.map((x: { id: string }) => x.id)).toEqual([a.id, b.id]);
  });

  it('libro inexistente → 404', async () => {
    const { http } = setup();
    const res = await http().get('/books/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('Actualizar un libro', () => {
  it('cambio parcial', async () => {
    const { http, createBook } = setup();
    const b = await createBook({ year: 1965 });
    const res = await http().patch(`/books/${b.id}`).send({ year: 1966 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...b, year: 1966 });
  });

  it.each([{ title: '' }, { title: null }])('vaciar el título %j → 400 sin cambios', async (body) => {
    const { http, createBook, getBook } = setup();
    const b = await createBook();
    expect((await http().patch(`/books/${b.id}`).send(body)).status).toBe(400);
    expect(await getBook(b.id)).toEqual(b);
  });

  it.each([{ sagaId: 'x' }, { order: 1 }])('cambiar la saga por PATCH %j → 400 sin cambios', async (body) => {
    const { http, createBook, getBook } = setup();
    const b = await createBook();
    expect((await http().patch(`/books/${b.id}`).send(body)).status).toBe(400);
    expect(await getBook(b.id)).toEqual(b);
  });

  it('libro inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().patch('/books/no-existe').send({ year: 1 })).status).toBe(404);
  });
});

describe('Borrar un libro', () => {
  it('responde 204 y deja de existir', async () => {
    const { http, createBook } = setup();
    const b = await createBook();
    expect((await http().delete(`/books/${b.id}`)).status).toBe(204);
    expect((await http().get(`/books/${b.id}`)).status).toBe(404);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('libro inexistente → 404', async () => {
    const { http } = setup();
    expect((await http().delete('/books/no-existe')).status).toBe(404);
  });

  it('borrar un libro en saga libera su orden', async () => {
    const { http, createBook, createSaga, placeInSaga } = setup();
    const saga = await createSaga();
    const b = await createBook();
    await placeInSaga(b.id, saga.id, 2);
    expect((await http().delete(`/books/${b.id}`)).status).toBe(204);
    expect((await http().get(`/sagas/${saga.id}/books`)).body).toEqual([]);
    const other = await createBook({ title: 'Otro' });
    expect((await http().put(`/books/${other.id}/saga`).send({ sagaId: saga.id, order: 2 })).status).toBe(200);
  });
});

describe('La nota solo existe con estado leído', () => {
  it('nota a un libro que se está leyendo → 400 sin cambios', async () => {
    const { http, createBook, getBook } = setup();
    const b = await createBook({ status: 'leyendo' });
    const res = await http().patch(`/books/${b.id}`).send({ rating: 8 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getBook(b.id)).toEqual(b);
  });

  it('crear un libro por leer con nota → 400', async () => {
    const { http } = setup();
    expect((await http().post('/books').send({ title: 'T', author: 'A', status: 'por_leer', rating: 8 })).status).toBe(400);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('leído sin nota → 200', async () => {
    const { http, createBook } = setup();
    const b = await createBook();
    const res = await http().patch(`/books/${b.id}`).send({ status: 'leido' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'leido', rating: null });
  });

  it('estado y nota en la misma petición → 200', async () => {
    const { http, createBook } = setup();
    const b = await createBook({ status: 'leyendo' });
    const res = await http().patch(`/books/${b.id}`).send({ status: 'leido', rating: 9 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'leido', rating: 9 });
  });

  it('cambiar a otro estado enviando nota → 400 sin cambios', async () => {
    const { http, createBook, getBook } = setup();
    const b = await createBook({ status: 'leido', rating: 6 });
    expect((await http().patch(`/books/${b.id}`).send({ status: 'leyendo', rating: 7 })).status).toBe(400);
    expect(await getBook(b.id)).toEqual(b);
  });
});

describe('Salir del estado leído borra la nota', () => {
  it('empezar a releer y volver a leído', async () => {
    const { http, createBook } = setup();
    const b = await createBook({ status: 'leido', rating: 8 });

    const releer = await http().patch(`/books/${b.id}`).send({ status: 'leyendo' });
    expect(releer.status).toBe(200);
    expect(releer.body).toMatchObject({ status: 'leyendo', rating: null });

    const volver = await http().patch(`/books/${b.id}`).send({ status: 'leido' });
    expect(volver.body).toMatchObject({ status: 'leido', rating: null });

    const nota = await http().patch(`/books/${b.id}`).send({ rating: 10 });
    expect(nota.status).toBe(200);
    expect(nota.body.rating).toBe(10);
  });
});

describe('Marca de libro independiente', () => {
  it('quitar la marca → 200', async () => {
    const { http, createBook } = setup();
    const b = await createBook({ standalone: true });
    const res = await http().patch(`/books/${b.id}`).send({ standalone: false });
    expect(res.status).toBe(200);
    expect(res.body.standalone).toBe(false);
  });

  it('marcar independiente un libro en saga → 409 y sigue en su saga', async () => {
    const { http, createBook, createSaga, getBook } = setup();
    const saga = await createSaga();
    const b = await createBook({ sagaId: saga.id, order: 1 });
    const res = await http().patch(`/books/${b.id}`).send({ standalone: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOOK_IN_SAGA');
    expect(await getBook(b.id)).toMatchObject({ standalone: false, sagaId: saga.id, order: 1 });
  });
});
