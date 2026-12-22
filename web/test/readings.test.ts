// @vitest-environment happy-dom
import { within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import type { Book } from '../../src/client/library-client.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { field, type Harness, mount, press, TODAY, type } from './harness.js';

/** Libro creado con el cliente, con las lecturas indicadas (en ese orden). */
async function seed(client: MemoryLibraryClient, title: string, readings: Parameters<MemoryLibraryClient['addReading']>[1][] = []) {
  let book: Book = await client.createBook({ title, author: 'Frank Herbert' });
  for (const reading of readings) book = await client.addReading(book.id, reading);
  return book;
}

const bookTitles = (t: Harness) =>
  [...(within(t.booksSection()).getByRole('list', { name: 'Lista de libros' }).children as HTMLCollection)].map(
    (li) => li.querySelector('.item-title')?.textContent,
  );

function openHistory(t: Harness, title: string): HTMLElement {
  press(t.bookItem(title), `Lecturas de «${title}»`);
  return within(t.bookItem(title)).getByRole('group', { name: `Lecturas de «${title}»` });
}

const history = (t: Harness, title: string) => within(t.bookItem(title)).getByRole('group', { name: `Lecturas de «${title}»` });
const historyItems = (t: Harness, title: string) =>
  [...(history(t, title).querySelector('ol.readings')?.children ?? [])].map((li) => li.textContent ?? '');

describe('Resumen de lectura en la lista de libros', () => {
  it('libro leído dos veces: Leído, nota 9 y "Leído 2 veces"', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ finishedAt: '2024-03-10', rating: 7 }, { finishedAt: '2026-12-20', rating: 9 }]);
    const t = await mount(client);
    expect(t.bookItem('Dune').textContent).toContain('Leído, nota 9/10 · Leído 2 veces');
  });

  it('releyendo un libro: Leyendo con nota 7', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ finished: true, rating: 7 }, {}]);
    const t = await mount(client);
    expect(t.bookItem('Dune').textContent).toContain('Leyendo, nota 7/10');
    expect(t.bookItem('Dune').textContent).not.toContain('veces');
  });
});

describe('Orden de la lista de libros', () => {
  it('libros en los tres estados: Leyendo, Por leer y Leído', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Leído', [{ finished: true }]);
    await seed(client, 'Por leer');
    await seed(client, 'Leyendo', [{}]);
    await seed(client, 'Otro por leer');
    const t = await mount(client);
    expect(bookTitles(t)).toEqual(['Leyendo', 'Por leer', 'Otro por leer', 'Leído']);
  });

  it('empezar a leer mueve el libro al principio', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Primero');
    await seed(client, 'Segundo');
    const t = await mount(client);
    press(openHistory(t, 'Segundo'), 'Empezar a leer');
    press(within(history(t, 'Segundo')).getByRole('form'), 'Empezar');
    await t.settle();
    expect(bookTitles(t)).toEqual(['Segundo', 'Primero']);
  });
});

describe('Ver el historial de lecturas', () => {
  it('historial con relectura: primero la de 2026, con fechas, nota y reseña', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [
      { startedAt: '2024-02-01', finishedAt: '2024-03-10', rating: 7, review: 'Lento al principio' },
      { startedAt: '2026-11-15', finishedAt: '2026-12-20', rating: 9, review: 'En la relectura, mejor' },
    ]);
    const t = await mount(client);
    expect(within(t.bookItem('Dune')).queryByRole('group')).toBeNull();
    openHistory(t, 'Dune');
    const items = historyItems(t, 'Dune');
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('Del 15/11/2026 al 20/12/2026');
    expect(items[0]).toContain('Nota 9/10');
    expect(items[0]).toContain('En la relectura, mejor');
    expect(items[1]).toContain('Del 01/02/2024 al 10/03/2024');
    expect(items[1]).toContain('Lento al principio');
  });

  it('lectura sin fechas: "sin fecha"; lectura en curso marcada', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ finished: true }, { startedAt: '2026-12-01' }]);
    const t = await mount(client);
    openHistory(t, 'Dune');
    const items = historyItems(t, 'Dune');
    expect(items[0]).toContain('En curso desde el 01/12/2026');
    expect(items[1]).toContain('Terminada, sin fecha');
    expect(items[1]).toContain('Sin nota');
  });

  it('sin lecturas: invita a registrar la primera', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune');
    const t = await mount(client);
    expect(openHistory(t, 'Dune').textContent).toContain('Todavía no hay lecturas. Registra la primera.');
  });

  it('se puede cerrar el panel', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune');
    const t = await mount(client);
    openHistory(t, 'Dune');
    press(t.bookItem('Dune'), 'Lecturas de «Dune»');
    expect(within(t.bookItem('Dune')).queryByRole('group')).toBeNull();
  });
});

describe('Empezar a leer o releer', () => {
  it('releer: el libro pasa a Leyendo, conserva la nota y la lectura anterior', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [{ finished: true, rating: 7, review: 'Lento al principio' }]);
    const t = await mount(client);
    const panel = openHistory(t, 'Dune');
    expect(within(panel).queryByRole('button', { name: 'Empezar a leer' })).toBeNull();
    press(panel, 'Releer');
    const form = within(history(t, 'Dune')).getByRole('form', { name: 'Empezar a leer: «Dune»' });
    expect(field(form, 'Fecha de inicio').value).toBe(TODAY);
    press(form, 'Empezar');
    await t.settle();
    expect(t.bookItem('Dune').textContent).toContain('Leyendo, nota 7/10');
    const items = historyItems(t, 'Dune');
    expect(items[0]).toContain(`En curso desde el 22/12/2026`);
    expect(items[1]).toContain('Lento al principio');
    const saved = await client.getBook(book.id);
    expect(saved.readings[1]).toEqual(book.readings[0]);
  });

  it('con una lectura en curso: no ofrece Empezar ni Releer, pero sí Terminar', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ finished: true }, {}]);
    const t = await mount(client);
    const panel = openHistory(t, 'Dune');
    expect(within(panel).queryByRole('button', { name: 'Releer' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Empezar a leer' })).toBeNull();
    expect(within(panel).getByRole('button', { name: 'Terminar la lectura de «Dune»' })).toBeTruthy();
  });

  it('registrar una lectura anterior sin fechas, con nota y reseña', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune');
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Registrar lectura anterior');
    const form = within(history(t, 'Dune')).getByRole('form', { name: 'Registrar lectura anterior: «Dune»' });
    expect(field(form, 'Fecha de inicio').value).toBe('');
    expect(field(form, 'Fecha de fin').value).toBe('');
    type(field(form, /^Nota/), '8');
    type(field(form, 'Reseña'), 'La leí en el instituto');
    press(form, 'Guardar');
    await t.settle();
    expect((await client.getBook(book.id)).readings).toEqual([
      { id: expect.any(String), startedAt: null, finishedAt: null, finished: true, rating: 8, review: 'La leí en el instituto' },
    ]);
    expect(t.bookItem('Dune').textContent).toContain('Leído, nota 8/10');
  });
});

describe('Terminar una lectura', () => {
  it('terminar una relectura con nota más alta', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [{ finishedAt: '2024-03-10', rating: 7 }, { startedAt: '2026-12-01' }]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Terminar la lectura de «Dune»');
    const form = within(history(t, 'Dune')).getByRole('form', { name: 'Terminar la lectura: «Dune»' });
    expect(field(form, 'Fecha de fin').value).toBe(TODAY);
    expect(within(form).queryByLabelText('Fecha de inicio')).toBeNull();
    type(field(form, /^Nota/), '9');
    type(field(form, 'Reseña'), 'Mejor en la relectura');
    press(form, 'Guardar');
    await t.settle();
    expect(t.bookItem('Dune').textContent).toContain('Leído, nota 9/10 · Leído 2 veces');
    const saved = await client.getBook(book.id);
    expect(saved.readings.map((r) => [r.startedAt, r.finishedAt, r.rating, r.review])).toEqual([
      ['2026-12-01', TODAY, 9, 'Mejor en la relectura'],
      [null, '2024-03-10', 7, null],
    ]);
  });

  it('se puede vaciar la fecha de fin', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [{}]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Terminar la lectura de «Dune»');
    const form = within(history(t, 'Dune')).getByRole('form');
    type(field(form, 'Fecha de fin'), '');
    press(form, 'Guardar');
    await t.settle();
    expect((await client.getBook(book.id)).readings[0]).toMatchObject({ finished: true, finishedAt: null });
  });

  it('un error del dominio se muestra en el formulario sin perder lo escrito', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ startedAt: '2026-12-10' }]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Terminar la lectura de «Dune»');
    const form = within(history(t, 'Dune')).getByRole('form');
    type(field(form, 'Fecha de fin'), '2026-12-01');
    type(field(form, 'Reseña'), 'Texto');
    press(form, 'Guardar');
    await t.settle();
    expect((field(form, 'Fecha de fin').closest('.field') as HTMLElement).textContent).toContain('anterior a la de inicio');
    expect(field(form, 'Reseña').value).toBe('Texto');
  });
});

describe('Corregir o borrar una lectura', () => {
  it('corregir una reseña: solo cambia esa', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [
      { finishedAt: '2024-03-10', rating: 7, review: 'Muy buna' },
      { finishedAt: '2026-12-20', rating: 9, review: 'Mejor' },
    ]);
    const calls: unknown[] = [];
    const spy = Object.assign(Object.create(client), {
      updateReading: (bookId: string, readingId: string, changes: unknown) => {
        calls.push(changes);
        return client.updateReading(bookId, readingId, changes as never);
      },
    });
    const t = await mount(spy);
    press(openHistory(t, 'Dune'), 'Editar la lectura: Terminada el 10/03/2024');
    const form = within(history(t, 'Dune')).getByRole('form', { name: 'Editar la lectura: «Dune»' });
    expect(field(form, 'Reseña').value).toBe('Muy buna');
    expect(field(form, /^Nota/).value).toBe('7');
    type(field(form, 'Reseña'), 'Muy buena');
    press(form, 'Guardar cambios');
    await t.settle();
    expect(calls).toEqual([{ review: 'Muy buena' }]);
    const saved = await client.getBook(book.id);
    expect(saved.readings[1]).toEqual({ ...book.readings[1], review: 'Muy buena' });
    expect(saved.readings[0]).toEqual(book.readings[0]);
  });

  it('editar una lectura en curso solo ofrece la fecha de inicio', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ startedAt: '2026-12-01' }]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Editar la lectura: En curso desde el 01/12/2026');
    const form = within(history(t, 'Dune')).getByRole('form');
    expect(field(form, 'Fecha de inicio').value).toBe('2026-12-01');
    expect(within(form).queryByLabelText(/^Nota/)).toBeNull();
    expect(within(form).queryByLabelText('Reseña')).toBeNull();
  });

  it('borrar una relectura creada por error: vuelve a Leído con su nota', async () => {
    const client = new MemoryLibraryClient();
    await seed(client, 'Dune', [{ finished: true, rating: 8 }, { startedAt: '2026-12-22' }]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Borrar la lectura: En curso desde el 22/12/2026');
    await t.settle();
    expect(t.confirms).toEqual([
      '¿Borrar la lectura de «Dune» (en curso desde el 22/12/2026)? Se perderán su nota y su reseña.',
    ]);
    expect(historyItems(t, 'Dune')).toHaveLength(1);
    expect(t.bookItem('Dune').textContent).toContain('Leído, nota 8/10');
  });

  it('cancelar el borrado de una lectura: el historial sigue igual', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [{ finished: true, rating: 8 }]);
    const t = await mount(client);
    t.answer(false);
    press(openHistory(t, 'Dune'), 'Borrar la lectura: Terminada, sin fecha');
    await t.settle();
    expect(t.confirms).toHaveLength(1);
    expect(await client.getBook(book.id)).toEqual(book);
    expect(historyItems(t, 'Dune')).toHaveLength(1);
  });

  it('READING_IN_PROGRESS se muestra en lenguaje normal', async () => {
    const client = new MemoryLibraryClient();
    const book = await seed(client, 'Dune', [{ finished: true }]);
    const t = await mount(client);
    press(openHistory(t, 'Dune'), 'Releer');
    await client.addReading(book.id, {}); // otra pestaña empieza una lectura antes
    press(within(history(t, 'Dune')).getByRole('form'), 'Empezar');
    await t.settle();
    const form = within(history(t, 'Dune')).getByRole('form');
    expect(within(form).getByRole('alert').textContent).toBe(
      'Este libro ya tiene una lectura en curso: termínala o bórrala antes de empezar otra.',
    );
  });
});
