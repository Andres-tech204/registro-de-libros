import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

async function world() {
  const ctx = setup();
  const sagaA = await ctx.createSaga({ name: 'A' });
  const sagaB = await ctx.createSaga({ name: 'B' });
  const assign = (bookId: string, body: Record<string, unknown>) => ctx.http().put(`/books/${bookId}/saga`).send(body);
  const remove = (bookId: string) => ctx.http().delete(`/books/${bookId}/saga`);
  const sagaBooks = async (sagaId: string) =>
    ((await ctx.http().get(`/sagas/${sagaId}/books`)).body as { id: string; order: number }[]);
  return { ...ctx, sagaA, sagaB, assign, remove, sagaBooks };
}

describe('Un libro pertenece como máximo a una saga', () => {
  it('un libro sin saga tiene sagaId y order a null', async () => {
    const { createBook, getBook } = await world();
    expect(await getBook((await createBook()).id)).toMatchObject({ sagaId: null, order: null });
  });
});

describe('Asignar o cambiar la saga de un libro', () => {
  it('asignar un libro sin saga → 200', async () => {
    const { createBook, assign, sagaA } = await world();
    const b = await createBook();
    const res = await assign(b.id, { sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: b.id, sagaId: sagaA.id, order: 1 });
  });

  it('cambiar de saga libera el orden anterior', async () => {
    const { createBook, assign, sagaA, sagaB, sagaBooks } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 3 }).expect(200);
    const res = await assign(b.id, { sagaId: sagaB.id, order: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sagaId: sagaB.id, order: 1 });
    expect(await sagaBooks(sagaA.id)).toEqual([]);
    const other = await createBook();
    expect((await assign(other.id, { sagaId: sagaA.id, order: 3 })).status).toBe(200);
  });

  it('cambiar el orden dentro de la misma saga', async () => {
    const { createBook, assign, sagaA } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 2 }).expect(200);
    const res = await assign(b.id, { sagaId: sagaA.id, order: 2.5 });
    expect(res.status).toBe(200);
    expect(res.body.order).toBe(2.5);
  });
});

describe('Asignar la misma posición que ya tiene es un conflicto', () => {
  it.each([2, 1.5])('misma saga y orden %s → 409 ALREADY_IN_POSITION sin cambios', async (order) => {
    const { createBook, assign, getBook, sagaA } = await world();
    const b = await createBook();
    const placed = (await assign(b.id, { sagaId: sagaA.id, order }).expect(200)).body;
    const res = await assign(b.id, { sagaId: sagaA.id, order });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_IN_POSITION');
    expect(res.body.error.message).toMatch(/ya está/);
    expect(await getBook(b.id)).toEqual(placed);
  });

  it('el mismo orden en otra saga no es la misma posición → 200', async () => {
    const { createBook, assign, sagaA, sagaB } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 1 }).expect(200);
    const res = await assign(b.id, { sagaId: sagaB.id, order: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sagaId: sagaB.id, order: 1 });
  });
});

describe('Sacar un libro de su saga', () => {
  it('sacar de la saga → 200 y libera el orden', async () => {
    const { createBook, assign, remove, sagaA } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 2 }).expect(200);
    const res = await remove(b.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sagaId: null, order: null });
    const other = await createBook();
    expect((await assign(other.id, { sagaId: sagaA.id, order: 2 })).status).toBe(200);
  });

  it('libro inexistente → 404', async () => {
    const { remove } = await world();
    expect((await remove('no-existe')).status).toBe(404);
  });
});

describe('Sacar de su saga un libro sin saga es un conflicto', () => {
  it('libro sin saga → 409 NOT_IN_SAGA sin cambios', async () => {
    const { createBook, remove, getBook } = await world();
    const b = await createBook({ status: 'leido', rating: 7, year: 1965 });
    const res = await remove(b.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_IN_SAGA');
    expect(res.body.error.message).toMatch(/no está en ninguna saga/);
    expect(await getBook(b.id)).toEqual(b);
  });

  it('sacar dos veces → 200 y luego 409', async () => {
    const { createBook, assign, remove, sagaA } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 1 }).expect(200);
    expect((await remove(b.id)).status).toBe(200);
    const second = await remove(b.id);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('NOT_IN_SAGA');
  });
});

describe('El orden es obligatorio y positivo', () => {
  it.each([
    [{}, 'sin orden'],
    [{ order: 0 }, 'cero'],
    [{ order: -1 }, 'negativo'],
    [{ order: '1' }, 'no numérico'],
  ])('%j (%s) → 400 sin cambios', async (extra, _label) => {
    const { createBook, assign, getBook, sagaA } = await world();
    const b = await createBook();
    const res = await assign(b.id, { sagaId: sagaA.id, ...extra });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getBook(b.id)).toEqual(b);
  });

  it('orden decimal → 200', async () => {
    const { createBook, assign, sagaA } = await world();
    const b = await createBook();
    const res = await assign(b.id, { sagaId: sagaA.id, order: 1.5 });
    expect(res.status).toBe(200);
    expect(res.body.order).toBe(1.5);
  });
});

describe('El orden es único dentro de la saga', () => {
  it('orden repetido → 409 ORDER_TAKEN sin cambios', async () => {
    const { createBook, assign, getBook, sagaA } = await world();
    await assign((await createBook()).id, { sagaId: sagaA.id, order: 1 }).expect(200);
    const second = await createBook();
    const res = await assign(second.id, { sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ORDER_TAKEN');
    expect(await getBook(second.id)).toEqual(second);
  });

  it('mismo orden en otra saga → 200', async () => {
    const { createBook, assign, sagaA, sagaB } = await world();
    await assign((await createBook()).id, { sagaId: sagaA.id, order: 1 }).expect(200);
    expect((await assign((await createBook()).id, { sagaId: sagaB.id, order: 1 })).status).toBe(200);
  });
});

describe('La saga debe existir', () => {
  it('saga inexistente → 404 sin cambios', async () => {
    const { createBook, assign, getBook } = await world();
    const b = await createBook();
    const res = await assign(b.id, { sagaId: 'no-existe', order: 1 });
    expect(res.status).toBe(404);
    expect(await getBook(b.id)).toEqual(b);
  });

  it('libro inexistente → 404', async () => {
    const { assign, sagaA } = await world();
    expect((await assign('no-existe', { sagaId: sagaA.id, order: 1 })).status).toBe(404);
  });
});

describe('Un libro independiente no puede entrar en una saga', () => {
  it('asignar un independiente → 409; tras quitar la marca → 200', async () => {
    const { http, createBook, assign, getBook, sagaA } = await world();
    const b = await createBook({ standalone: true });
    const res = await assign(b.id, { sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STANDALONE_BOOK');
    expect(await getBook(b.id)).toMatchObject({ sagaId: null, order: null });

    await http().patch(`/books/${b.id}`).send({ standalone: false }).expect(200);
    const again = await assign(b.id, { sagaId: sagaA.id, order: 1 });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ sagaId: sagaA.id, order: 1 });
  });
});

describe('Prioridad de errores en la asignación', () => {
  it('saga inexistente y orden inválido → 400', async () => {
    const { createBook, assign } = await world();
    const b = await createBook();
    expect((await assign(b.id, { sagaId: 'no-existe', order: -1 })).status).toBe(400);
  });

  it('libro inexistente y saga inexistente → 404', async () => {
    const { assign } = await world();
    expect((await assign('no-existe', { sagaId: 'no-existe', order: 1 })).status).toBe(404);
  });

  it('libro independiente y orden ocupado → 409 STANDALONE_BOOK', async () => {
    const { createBook, assign, sagaA } = await world();
    await assign((await createBook()).id, { sagaId: sagaA.id, order: 1 }).expect(200);
    const b = await createBook({ standalone: true });
    expect((await assign(b.id, { sagaId: sagaA.id, order: 1 })).body.error.code).toBe('STANDALONE_BOOK');
  });

  it('misma posición con un campo no reconocido → 400, no 409', async () => {
    const { createBook, assign, sagaA } = await world();
    const b = await createBook();
    await assign(b.id, { sagaId: sagaA.id, order: 2 }).expect(200);
    expect((await assign(b.id, { sagaId: sagaA.id, order: 2, extra: true })).status).toBe(400);
  });
});

describe('Asignar saga al crear un libro', () => {
  it('crear un libro dentro de una saga → 201', async () => {
    const { http, sagaA } = await world();
    const res = await http().post('/books').send({ title: 'Dune', author: 'F', sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ sagaId: sagaA.id, order: 1 });
  });

  it.each([
    [{ sagaId: 'x' }, 'saga sin orden'],
    [{ order: 1 }, 'orden sin saga'],
    [{ sagaId: 'x', order: 0 }, 'orden cero'],
  ])('%j (%s) → 400 y no se crea', async (extra, _label) => {
    const { http } = await world();
    expect((await http().post('/books').send({ title: 'T', author: 'A', ...extra })).status).toBe(400);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('saga inexistente → 404 y no se crea', async () => {
    const { http } = await world();
    expect((await http().post('/books').send({ title: 'T', author: 'A', sagaId: 'no-existe', order: 1 })).status).toBe(404);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('orden ocupado → 409 ORDER_TAKEN y no se crea', async () => {
    const { http, sagaA } = await world();
    await http().post('/books').send({ title: 'T1', author: 'A', sagaId: sagaA.id, order: 1 }).expect(201);
    const res = await http().post('/books').send({ title: 'T2', author: 'A', sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ORDER_TAKEN');
    expect((await http().get('/books')).body).toHaveLength(1);
  });
});

describe('Crear independiente dentro de una saga', () => {
  it('→ 409 STANDALONE_BOOK y no se crea', async () => {
    const { http, sagaA } = await world();
    const res = await http().post('/books').send({ title: 'T', author: 'A', standalone: true, sagaId: sagaA.id, order: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STANDALONE_BOOK');
    expect((await http().get('/books')).body).toEqual([]);
  });
});
