import { describe, expect, it } from 'vitest';
import { createBookSchema, createSagaSchema, updateBookSchema, updateSagaSchema } from '../src/http/schemas.js';
import { setup } from './helpers.js';

const messagesOf = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  (r.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);

describe('título, autor y nombre con letras (esquemas)', () => {
  it.each(['Fahrenheit 451', '2001: Una odisea del espacio', 'Él', 'Cien años de soledad', '¿Sueñan los androides…?'])(
    'título válido %j',
    (title) => {
      expect(createBookSchema.safeParse({ title, author: 'Ray Bradbury' }).success).toBe(true);
    },
  );

  it.each(['123', '1984', '...', '2001 - 3'])('título sin letras %j → error en title', (title) => {
    const r = createBookSchema.safeParse({ title, author: 'A' });
    expect(messagesOf(r)).toEqual(['title: title debe contener al menos una letra']);
  });

  it.each(["J. R. R. Tolkien", "Flannery O'Connor", 'Gabriel García Márquez', 'Jean-Paul Sartre', 'Ngũgĩ wa Thiong’o'])(
    'autor válido %j',
    (author) => {
      expect(createBookSchema.safeParse({ title: 'T', author }).success).toBe(true);
    },
  );

  it.each([
    ['456', 'author no puede contener cifras'],
    ['Autor 2', 'author no puede contener cifras'],
    ['. -', 'author debe contener al menos una letra'],
  ])('autor %j → un solo error', (author, message) => {
    expect(messagesOf(createBookSchema.safeParse({ title: 'T', author }))).toEqual([`author: ${message}`]);
  });

  it('vacío da un solo error', () => {
    expect(messagesOf(createBookSchema.safeParse({ title: '  ', author: 'A' }))).toEqual(['title: title no puede estar vacío']);
  });

  it('las reglas valen también al actualizar y en sagas', () => {
    expect(updateBookSchema.safeParse({ title: '123' }).success).toBe(false);
    expect(updateBookSchema.safeParse({ author: 'Autor 2' }).success).toBe(false);
    expect(messagesOf(createSagaSchema.safeParse({ name: '123', author: '456' }))).toEqual([
      'name: name debe contener al menos una letra',
      'author: author no puede contener cifras',
    ]);
    expect(createSagaSchema.safeParse({ name: 'Fundación 2', author: 'Isaac Asimov' }).success).toBe(true);
    expect(updateSagaSchema.safeParse({ name: '7' }).success).toBe(false);
  });
});

describe('título, autor y nombre con letras (API)', () => {
  it('Título solo con números → 400 con detalle en title', async () => {
    const { http } = setup();
    const res = await http().post('/books').send({ title: '123', author: '456', year: 789 });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: 'title', message: 'title debe contener al menos una letra' },
      { field: 'author', message: 'author no puede contener cifras' },
    ]);
    expect((await http().get('/books')).body).toEqual([]);
  });

  it('Título con letras y cifras → 201', async () => {
    const { http } = setup();
    expect((await http().post('/books').send({ title: 'Fahrenheit 451', author: 'Ray Bradbury' })).status).toBe(201);
  });

  it('Autor con signos → 201', async () => {
    const { http } = setup();
    expect((await http().post('/books').send({ title: 'El hobbit', author: 'J. R. R. Tolkien' })).status).toBe(201);
    expect((await http().post('/books').send({ title: 'Cuentos', author: "Flannery O'Connor" })).status).toBe(201);
  });

  it('Autor con cifras al actualizar → 400 y el libro no cambia', async () => {
    const { http } = setup();
    const created = await http().post('/books').send({ title: 'Dune', author: 'Frank Herbert' });
    const res = await http().patch(`/books/${created.body.id}`).send({ author: 'Autor 2' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'author', message: 'author no puede contener cifras' }]);
    expect((await http().get(`/books/${created.body.id}`)).body.author).toBe('Frank Herbert');
  });

  it('Saga solo con números → 400 con detalle en name y author', async () => {
    const { http } = setup();
    const res = await http().post('/sagas').send({ name: '123', author: '456' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(['name', 'author']);
    expect((await http().get('/sagas')).body).toEqual([]);
  });

  it('Nombre de saga con cifras y letras → 201; renombrar a solo cifras → 400', async () => {
    const { http } = setup();
    const res = await http().post('/sagas').send({ name: 'Fundación 2', author: 'Isaac Asimov' });
    expect(res.status).toBe(201);
    expect((await http().patch(`/sagas/${res.body.id}`).send({ name: '2' })).status).toBe(400);
    expect((await http().get(`/sagas/${res.body.id}`)).body.name).toBe('Fundación 2');
  });

  it('Estado enviado al crear: el detalle nombra el campo', async () => {
    const { http } = setup();
    const res = await http().post('/books').send({ title: 'Dune', author: 'Frank Herbert', status: 'leido' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'status', message: 'El campo «status» no se reconoce' }]);
  });
});
