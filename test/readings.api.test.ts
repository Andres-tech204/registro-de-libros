import { describe, expect, it } from 'vitest';
import type { Book, Reading } from '../src/domain/types.js';
import { setup } from './helpers.js';

async function world() {
  const ctx = setup();
  const book = await ctx.createBook();
  const post = (body?: unknown, id = book.id) => {
    const req = ctx.http().post(`/books/${id}/readings`);
    return body === undefined ? req : req.send(body as object);
  };
  const patch = (readingId: string, body: unknown, id = book.id) =>
    ctx.http().patch(`/books/${id}/readings/${readingId}`).send(body as object);
  const del = (readingId: string, id = book.id) => ctx.http().delete(`/books/${id}/readings/${readingId}`);
  /** Registra una lectura y devuelve la que se acaba de crear (la que no estaba antes). */
  async function add(body: unknown): Promise<Reading> {
    const before = (await ctx.getBook(book.id)).readings.map((r) => r.id);
    const res = await post(body);
    if (res.status !== 201) throw new Error(`add: ${res.status} ${JSON.stringify(res.body)}`);
    return (res.body as Book).readings.find((r) => !before.includes(r.id)) as Reading;
  }
  return { ...ctx, book, post, patch, del, add };
}

describe('Registrar una lectura', () => {
  it('empezar a leer → 201 con el libro leyendo', async () => {
    const { post } = await world();
    const res = await post({ startedAt: '2026-12-22' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('leyendo');
    expect(res.body.readings).toEqual([
      { id: expect.any(String), startedAt: '2026-12-22', finishedAt: null, finished: false, rating: null, review: null },
    ]);
  });

  it('sin cuerpo equivale a {}', async () => {
    const { post } = await world();
    const res = await post();
    expect(res.status).toBe(201);
    expect(res.body.readings).toHaveLength(1);
  });

  it('registrar una lectura antigua sin fechas', async () => {
    const { post } = await world();
    const res = await post({ finished: true, rating: 7 });
    expect(res.status).toBe(201);
    expect(res.body.readings[0]).toMatchObject({ startedAt: null, finishedAt: null, finished: true, rating: 7 });
  });

  it('registrar una lectura terminada con fecha', async () => {
    const { post } = await world();
    const body = { startedAt: '2024-02-01', finishedAt: '2024-03-10', rating: 8, review: 'Muy buena' };
    const res = await post(body);
    expect(res.status).toBe(201);
    expect(res.body.readings[0]).toMatchObject({ ...body, finished: true });
  });

  it('libro inexistente → 404', async () => {
    const { post } = await world();
    const res = await post({}, 'no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('Releer no borra las lecturas anteriores', () => {
  it('empezar una relectura conserva la anterior intacta', async () => {
    const { post, add } = await world();
    const first = await add({ finished: true, rating: 7, review: 'Lento al principio' });
    const res = await post({ startedAt: '2026-12-22' });
    expect(res.body.readings).toHaveLength(2);
    expect(res.body.readings[1]).toEqual(first);
    expect(res.body.readings[0].finished).toBe(false);
  });
});

describe('Solo una lectura en curso por libro', () => {
  it('segunda lectura en curso → 409 READING_IN_PROGRESS sin cambios', async () => {
    const { post, getBook, book } = await world();
    await post({});
    const before = await getBook(book.id);
    const res = await post({});
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('READING_IN_PROGRESS');
    expect(await getBook(book.id)).toEqual(before);
  });

  it('lectura terminada con otra en curso → 201', async () => {
    const { post } = await world();
    await post({});
    const res = await post({ finished: true });
    expect(res.status).toBe(201);
    expect(res.body.readings.map((r: Reading) => r.finished)).toEqual([false, true]);
  });
});

describe('Terminar una lectura', () => {
  it('terminar con nota y reseña', async () => {
    const { add, patch } = await world();
    const r = await add({ startedAt: '2026-12-01' });
    const body = { finishedAt: '2026-12-30', rating: 9, review: 'Mejor en la relectura' };
    const res = await patch(r.id, body);
    expect(res.status).toBe(200);
    expect(res.body.readings[0]).toMatchObject({ ...body, finished: true });
    expect(res.body).toMatchObject({ status: 'leido', rating: 9 });
  });

  it('terminar sin nota', async () => {
    const { add, patch } = await world();
    const r = await add({});
    const res = await patch(r.id, { finished: true });
    expect(res.status).toBe(200);
    expect(res.body.readings[0]).toMatchObject({ finished: true, rating: null });
  });
});

describe('Corregir una lectura', () => {
  it('corregir la reseña solo cambia ese campo', async () => {
    const { add, patch } = await world();
    const other = await add({ finishedAt: '2020-01-01', review: 'Otra' });
    const r = await add({ finishedAt: '2024-01-01', rating: 8, review: 'Muy buna' });
    const res = await patch(r.id, { review: 'Muy buena' });
    expect(res.status).toBe(200);
    expect(res.body.readings).toEqual([{ ...r, review: 'Muy buena' }, other]);
  });

  it('cambiar la nota de una lectura pasada', async () => {
    const { add, patch } = await world();
    const first = await add({ finishedAt: '2024-01-01', rating: 7 });
    await add({ finishedAt: '2026-01-01', rating: 9 });
    const res = await patch(first.id, { rating: 6 });
    expect(res.body.readings.map((r: Reading) => r.rating)).toEqual([9, 6]);
  });

  it('quitar la fecha de fin: sigue terminada', async () => {
    const { add, patch } = await world();
    const r = await add({ finishedAt: '2024-01-01' });
    const res = await patch(r.id, { finishedAt: null });
    expect(res.status).toBe(200);
    expect(res.body.readings[0]).toMatchObject({ finished: true, finishedAt: null });
  });

  it('reabrir una lectura terminada → 400 sin cambios', async () => {
    const { add, patch, getBook, book } = await world();
    const r = await add({ finished: true });
    const before = await getBook(book.id);
    expect((await patch(r.id, { finished: false })).status).toBe(400);
    expect(await getBook(book.id)).toEqual(before);
  });

  it('lectura inexistente o de otro libro → 404', async () => {
    const { createBook, http, patch, del } = await world();
    const other = await createBook({ title: 'Otro' });
    const foreign = (await http().post(`/books/${other.id}/readings`).send({})).body.readings[0];
    for (const res of [await patch(foreign.id, {}), await del(foreign.id), await patch('no-existe', {})]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });
});

describe('Borrar una lectura', () => {
  it('borrar una relectura creada por error → 200 con el libro recalculado', async () => {
    const { add, del } = await world();
    await add({ finished: true, rating: 8 });
    const open = await add({});
    const res = await del(open.id);
    expect(res.status).toBe(200);
    expect(res.body.readings).toHaveLength(1);
    expect(res.body).toMatchObject({ status: 'leido', rating: 8 });
  });
});

describe('Nota y reseña solo en lecturas terminadas', () => {
  it('nota a una lectura en curso → 400 sin cambios', async () => {
    const { add, patch, getBook, book } = await world();
    const r = await add({});
    const before = await getBook(book.id);
    const res = await patch(r.id, { rating: 8 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getBook(book.id)).toEqual(before);
  });

  it('crear una lectura en curso con reseña → 400 y no se crea', async () => {
    const { post, getBook, book } = await world();
    expect((await post({ review: 'Empieza bien' })).status).toBe(400);
    expect((await getBook(book.id)).readings).toEqual([]);
  });
});

describe('Validación de los campos de una lectura', () => {
  it.each(['2026-02-30', '22/12/2026'])('fecha inválida %j → 400', async (startedAt) => {
    const { post } = await world();
    const res = await post({ startedAt });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain('startedAt');
  });

  it('fin antes del inicio → 400', async () => {
    const { post } = await world();
    expect((await post({ startedAt: '2026-03-10', finishedAt: '2026-02-01' })).status).toBe(400);
  });

  it.each([0, 11, 7.5])('nota %j fuera de rango → 400 y la nota no cambia', async (rating) => {
    const { add, patch, getBook, book } = await world();
    const r = await add({ finished: true, rating: 5 });
    expect((await patch(r.id, { rating })).status).toBe(400);
    expect((await getBook(book.id)).readings[0]?.rating).toBe(5);
  });

  it('reseña en blanco → 200 con review null', async () => {
    const { add, patch } = await world();
    const r = await add({ finished: true, review: 'Algo' });
    const res = await patch(r.id, { review: '   ' });
    expect(res.status).toBe(200);
    expect(res.body.readings[0].review).toBeNull();
  });

  it('reseña de más de 10000 caracteres → 400', async () => {
    const { post } = await world();
    expect((await post({ finished: true, review: 'a'.repeat(10001) })).status).toBe(400);
  });

  it('finished false con finishedAt → 400', async () => {
    const { post } = await world();
    expect((await post({ finished: false, finishedAt: '2026-01-01' })).status).toBe(400);
  });

  it('campo no reconocido → 400', async () => {
    const { post } = await world();
    const res = await post({ nota: 8 });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({ field: 'nota', message: expect.any(String) });
  });
});

describe('Orden del historial', () => {
  it('lectura antigua registrada después: la más reciente primero', async () => {
    const { add, getBook, book } = await world();
    const r2026 = await add({ finishedAt: '2026-11-20' });
    const r2024 = await add({ finishedAt: '2024-03-10' });
    expect((await getBook(book.id)).readings.map((r) => r.id)).toEqual([r2026.id, r2024.id]);
  });

  it('en curso primero, sin fechas al final', async () => {
    const { add, getBook, book } = await world();
    const undated = await add({ finished: true });
    const dated = await add({ finishedAt: '2025-01-05' });
    const open = await add({});
    expect((await getBook(book.id)).readings.map((r) => r.id)).toEqual([open.id, dated.id, undated.id]);
  });

  it('misma fecha: la registrada más tarde primero', async () => {
    const { add, getBook, book } = await world();
    const first = await add({ finishedAt: '2025-01-05' });
    const later = await add({ finishedAt: '2025-01-05' });
    expect((await getBook(book.id)).readings.map((r) => r.id)).toEqual([later.id, first.id]);
  });
});

describe('Estado y nota actual del libro', () => {
  it('del alta a leído', async () => {
    const { add, patch, getBook, book } = await world();
    expect((await getBook(book.id)).status).toBe('por_leer');
    const r = await add({});
    expect((await getBook(book.id)).status).toBe('leyendo');
    expect((await patch(r.id, { finished: true })).body.status).toBe('leido');
  });

  it('la nota sube en la relectura y la anterior se conserva', async () => {
    const { add, patch } = await world();
    const first = await add({ finishedAt: '2024-03-10', rating: 7 });
    const reread = await add({ startedAt: '2026-12-01' });
    const releyendo = await patch(reread.id, { rating: null });
    expect(releyendo.body).toMatchObject({ status: 'leyendo', rating: 7 });
    const res = await patch(reread.id, { finishedAt: '2026-12-30', rating: 9 });
    expect(res.body).toMatchObject({ status: 'leido', rating: 9 });
    expect(res.body.readings[1]).toEqual(first);
  });

  it('relectura terminada sin nota conserva la nota anterior', async () => {
    const { add, patch } = await world();
    await add({ finishedAt: '2024-03-10', rating: 7 });
    const reread = await add({ startedAt: '2026-12-01' });
    expect((await patch(reread.id, { finishedAt: '2026-12-30' })).body.rating).toBe(7);
  });

  it('borrar la única lectura vuelve a por leer', async () => {
    const { add, del } = await world();
    const r = await add({ finished: true, rating: 8 });
    expect((await del(r.id)).body).toMatchObject({ status: 'por_leer', rating: null, readings: [] });
  });
});
