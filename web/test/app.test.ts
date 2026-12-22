// @vitest-environment happy-dom
import { waitFor, within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { ClientError, type LibraryClient } from '../../src/client/library-client.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { click, field, type Harness, mount, press, TODAY, type } from './harness.js';

function bookFormIn(container: HTMLElement): HTMLFormElement {
  return container.querySelector('form') as HTMLFormElement;
}

interface NewBookValues {
  title: string;
  author: string;
  year?: string;
  /** Opción de lectura: 'none' (Por leer), 'start' (Empezar a leer) o 'read' (Ya lo leí). */
  initial?: 'none' | 'start' | 'read';
  finishedAt?: string;
  rating?: string;
  review?: string;
}

async function addBook(t: Harness, values: NewBookValues) {
  const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
  type(field(form, 'Título'), values.title);
  type(field(form, 'Autor'), values.author);
  if (values.year) type(field(form, 'Año'), values.year);
  if (values.initial) type(field(form, 'Lectura'), values.initial);
  if (values.finishedAt) type(field(form, 'Fecha de fin'), values.finishedAt);
  if (values.rating) type(field(form, /^Nota/), values.rating);
  if (values.review) type(field(form, 'Reseña'), values.review);
  press(form, 'Guardar');
  await t.settle();
}

/** Saga con libros ya colocados, creada directamente con el cliente. */
async function seedSaga(t: Harness, name: string, books: [string, number][]) {
  const saga = await t.client.createSaga({ name, author: 'Frank Herbert' });
  for (const [title, order] of books) await t.client.createBook({ title, author: 'Frank Herbert', sagaId: saga.id, order });
  await t.app.refresh();
  return saga;
}

describe('página principal', () => {
  it('Listas vacías: cada sección invita a crear el primero', async () => {
    const t = await mount();
    expect(within(t.booksSection()).getByText(/Todavía no hay libros/)).toBeTruthy();
    expect(within(t.sagasSection()).getByText(/Todavía no hay sagas/)).toBeTruthy();
    expect(within(t.booksSection()).queryByRole('list', { name: 'Lista de libros' })).toBeNull();
  });

  it('muestra las listas actuales al abrir', async () => {
    const client = new MemoryLibraryClient();
    await client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await client.createSaga({ name: 'Dune', author: 'Frank Herbert' });
    const t = await mount(client);
    expect(t.bookItem('Dune')).toBeTruthy();
    expect(t.sagaItem('Dune').textContent).toContain('0 libros');
  });
});

describe('añadir un libro con un formulario', () => {
  it('Añadir un libro: ya leído con nota 9 y sin fecha; el formulario se vacía', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'Frank Herbert', year: '1965', initial: 'read', rating: '9' });
    expect(t.bookItem('Dune').textContent).toContain('Frank Herbert · 1965 · Leído, nota 9/10');
    const [book] = await t.client.listBooks();
    expect(book?.readings).toEqual([
      { id: expect.any(String), startedAt: null, finishedAt: null, finished: true, rating: 9, review: null },
    ]);
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    expect(field(form, 'Título').value).toBe('');
    expect(field(form, 'Autor').value).toBe('');
    expect(field(form, 'Año').value).toBe('');
    expect((field(form, 'Lectura') as unknown as HTMLSelectElement).value).toBe('none');
    expect(field(form, /^Nota/).value).toBe('');
  });

  it('Añadir un libro ya leído con fecha y reseña', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'F', initial: 'read', finishedAt: '2024-03-10', rating: '8', review: ' Muy buena ' });
    const [book] = await t.client.listBooks();
    expect(book?.readings[0]).toMatchObject({ finishedAt: '2024-03-10', finished: true, rating: 8, review: 'Muy buena' });
  });

  it('Añadir un libro por leer: sin nota ni lecturas', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'Frank Herbert' });
    expect(t.bookItem('Dune').textContent).toContain('Por leer');
    expect(t.bookItem('Dune').textContent).not.toContain('nota');
    expect((await t.client.listBooks())[0]?.readings).toEqual([]);
  });

  it('Empezar a leer al añadir: la fecha de inicio es hoy y el libro aparece como Leyendo', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    type(field(form, 'Lectura'), 'start');
    expect(field(form, 'Fecha de inicio').value).toBe(TODAY);
    await addBook(t, { title: 'Dune', author: 'Frank Herbert' });
    expect(t.bookItem('Dune').textContent).toContain('Leyendo');
    expect((await t.client.listBooks())[0]?.readings[0]).toMatchObject({ startedAt: TODAY, finished: false });
  });

  it('Nota solo con estado Leído: nota y reseña solo se muestran con "Ya lo leí" y no se envían en otro caso', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    const visible = (label: string | RegExp) => !(field(form, label).closest('.subfields') as HTMLElement).hidden;
    expect(visible(/^Nota/)).toBe(false);
    expect(visible('Reseña')).toBe(false);
    type(field(form, 'Lectura'), 'read');
    expect(visible(/^Nota/)).toBe(true);
    expect(visible('Reseña')).toBe(true);
    type(field(form, /^Nota/), '7');
    type(field(form, 'Reseña'), 'Bien');
    type(field(form, 'Lectura'), 'start');
    expect(visible(/^Nota/)).toBe(false);
    await addBook(t, { title: 'Dune', author: 'F' });
    expect((await t.client.listBooks())[0]?.readings[0]).toMatchObject({ finished: false, rating: null, review: null });
  });

  it('una nota inválida se indica junto al campo y no se crea el libro', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'F', initial: 'read', rating: '11' });
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    expect((field(form, /^Nota/).closest('.field') as HTMLElement).textContent).toContain('del 1 al 10');
    expect(await t.client.listBooks()).toEqual([]);
  });

  it('Falla la lectura inicial: el libro aparece sin esa lectura y se avisa', async () => {
    const memory = new MemoryLibraryClient();
    const failing: LibraryClient = Object.assign(Object.create(memory), {
      addReading: () => Promise.reject(new ClientError('NETWORK_ERROR', 'No se pudo conectar con el servidor.')),
    });
    const t = await mount(failing);
    await addBook(t, { title: 'Dune', author: 'F', initial: 'read', rating: '9' });
    expect(t.bookItem('Dune').textContent).toContain('Por leer');
    const alert = within(t.booksSection()).getAllByRole('alert')[0] as HTMLElement;
    expect(alert.textContent).toContain('Se añadió «Dune», pero no se pudo registrar su lectura');
    expect(alert.textContent).toContain('«Lecturas»');
  });

  it('Faltan datos obligatorios: no se crea y se indica junto al campo', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    type(field(form, 'Autor'), 'Frank Herbert');
    press(form, 'Guardar');
    await t.settle();
    expect(await t.client.listBooks()).toEqual([]);
    const titleField = field(form, 'Título').closest('.field') as HTMLElement;
    expect(titleField.textContent).toContain('El título es obligatorio.');
    expect(field(form, 'Autor').value).toBe('Frank Herbert');
  });

  it('crea un libro independiente', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    click(field(form, /^Independiente/));
    await addBook(t, { title: 'Solo', author: 'A' });
    expect(t.bookItem('Solo').textContent).toContain('Independiente');
  });
});

describe('editar un libro', () => {
  it('Corregir el año: conserva estado, nota y lecturas, enviando solo lo cambiado', async () => {
    const client = new MemoryLibraryClient();
    const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert', year: 1965 });
    const withReading = await client.addReading(book.id, { finished: true, rating: 8 });
    const calls: unknown[] = [];
    const spy: LibraryClient = Object.assign(Object.create(client), {
      updateBook: (id: string, changes: unknown) => {
        calls.push(changes);
        return client.updateBook(id, changes as never);
      },
    });
    const t = await mount(spy);
    press(t.bookItem('Dune'), 'Editar «Dune»');
    const form = bookFormIn(t.booksSection().querySelector('ul') as HTMLElement);
    type(field(form, 'Año'), '1966');
    press(form, 'Guardar cambios');
    await t.settle();
    expect(calls).toEqual([{ year: 1966 }]);
    expect(t.bookItem('Dune').textContent).toContain('1966 · Leído, nota 8/10');
    expect(await client.getBook(book.id)).toEqual({ ...withReading, year: 1966 });
  });

  it('Empezar a releer un libro: el formulario no ofrece estado ni nota', async () => {
    const client = new MemoryLibraryClient();
    const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await client.addReading(book.id, { finished: true, rating: 8 });
    const t = await mount(client);
    press(t.bookItem('Dune'), 'Editar «Dune»');
    const form = bookFormIn(t.booksSection().querySelector('ul') as HTMLElement);
    expect(within(form).queryByLabelText('Estado')).toBeNull();
    expect(within(form).queryByLabelText(/^Nota/)).toBeNull();
    expect(within(form).queryByLabelText('Lectura')).toBeNull();
  });

  it('Cambiar de "Leído" por error: guardar cambiando solo el título conserva la nota', async () => {
    const client = new MemoryLibraryClient();
    const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await client.addReading(book.id, { finished: true, rating: 8 });
    const t = await mount(client);
    press(t.bookItem('Dune'), 'Editar «Dune»');
    const form = bookFormIn(t.booksSection().querySelector('ul') as HTMLElement);
    type(field(form, 'Título'), 'Dune (edición revisada)');
    press(form, 'Guardar cambios');
    await t.settle();
    expect(await client.getBook(book.id)).toMatchObject({ title: 'Dune (edición revisada)', status: 'leido', rating: 8 });
    expect((await client.getBook(book.id)).readings).toHaveLength(1);
  });

  it('Cancelar la edición: conserva el título original', async () => {
    const client = new MemoryLibraryClient();
    await client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    const t = await mount(client);
    press(t.bookItem('Dune'), 'Editar «Dune»');
    const form = bookFormIn(t.booksSection().querySelector('ul') as HTMLElement);
    type(field(form, 'Título'), 'Otro título');
    press(form, 'Cancelar');
    expect(t.bookItem('Dune')).toBeTruthy();
    expect((await client.listBooks())[0]?.title).toBe('Dune');
  });

  it('muestra junto al formulario el error del dominio y conserva lo escrito', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dune', 1]]);
    press(t.bookItem('Dune'), 'Editar «Dune»');
    const form = bookFormIn(t.booksSection().querySelector('ul') as HTMLElement);
    click(field(form, /^Independiente/));
    press(form, 'Guardar cambios');
    await t.settle();
    expect(within(form).getByRole('alert').textContent).toMatch(/pertenece a una saga/);
    expect(field(form, /^Independiente/).checked).toBe(true);
  });
});

describe('crear, renombrar y ver sagas', () => {
  it('Crear una saga: aparece sin libros', async () => {
    const t = await mount();
    const form = within(t.sagasSection()).getByRole('form', { name: 'Crear saga' });
    type(field(form, 'Nombre'), 'Dune');
    type(field(form, 'Autor'), 'Frank Herbert');
    press(form, 'Guardar');
    await t.settle();
    expect(t.sagaItem('Dune').textContent).toContain('de Frank Herbert · 0 libros');
    expect(within(t.sagaItem('Dune')).getByText('Esta saga aún no tiene libros.')).toBeTruthy();
    expect(field(form, 'Nombre').value).toBe('');
  });

  it('nombre obligatorio al crear una saga', async () => {
    const t = await mount();
    const form = within(t.sagasSection()).getByRole('form', { name: 'Crear saga' });
    type(field(form, 'Autor'), 'A');
    press(form, 'Guardar');
    await t.settle();
    expect(form.textContent).toContain('El nombre es obligatorio.');
    expect(await t.client.listSagas()).toEqual([]);
  });

  it('renombra una saga', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', []);
    press(t.sagaItem('Dune'), 'Editar la saga «Dune»');
    const form = within(t.sagasSection()).getByRole('form', { name: 'Editar la saga «Dune»' });
    type(field(form, 'Nombre'), 'Crónicas de Dune');
    press(form, 'Guardar cambios');
    await t.settle();
    expect(t.sagaItem('Crónicas de Dune')).toBeTruthy();
  });

  it('Libros de la saga en orden: 1, 1.5, 2 con su número', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dos', 2], ['Uno', 1], ['Uno y medio', 1.5]]);
    expect(t.sagaTitles('Dune')).toEqual(['Uno', 'Uno y medio', 'Dos']);
    const badges = [...t.sagaItem('Dune').querySelectorAll('.order-badge')].map((b) => b.textContent);
    expect(badges).toEqual(['1', '1.5', '2']);
    expect(t.bookItem('Uno y medio').textContent).toContain('Saga «Dune», n.º 1.5');
  });
});

describe('añadir libros a una saga con un clic', () => {
  async function prepare() {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Primero', 1]]);
    await t.client.createBook({ title: 'Dune', author: 'Frank Herbert' });
    await t.client.createBook({ title: 'El mesías de Dune', author: 'Frank Herbert' });
    await t.app.refresh();
    press(t.sagaItem('Dune'), 'Añadir libros a «Dune»');
    const panel = () => within(t.sagasSection()).getByRole('group', { name: 'Añadir libros a «Dune»' });
    const pick = (title: string) => within(panel()).getByRole('button', { name: new RegExp(`^${title}`) });
    return { t, panel, pick };
  }

  it('solo muestra los libros que no están en la saga', async () => {
    const { panel } = await prepare();
    const titles = [...panel().querySelectorAll('.pick .item-title')].map((e) => e.textContent);
    expect(titles).toEqual(['Dune', 'El mesías de Dune']);
  });

  it('Seleccionar y añadir dos libros: propone 2 y 3 y la saga muestra los tres', async () => {
    const { t, panel, pick } = await prepare();
    click(pick('Dune'));
    click(pick('El mesías de Dune'));
    expect(pick('Dune').getAttribute('aria-pressed')).toBe('true');
    expect(field(panel(), 'Orden para «Dune»').value).toBe('2');
    expect(field(panel(), 'Orden para «El mesías de Dune»').value).toBe('3');
    press(panel(), 'Añadir 2 libros');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Primero', 'Dune', 'El mesías de Dune']);
    expect(within(t.sagasSection()).queryByRole('group')).toBeNull();
  });

  it('Cambiar el orden propuesto a 1.5', async () => {
    const { t, panel, pick } = await prepare();
    click(pick('El mesías de Dune'));
    type(field(panel(), 'Orden para «El mesías de Dune»'), '0.5');
    click(pick('Dune'));
    // El orden cambiado a mano no se vuelve a proponer.
    expect(field(panel(), 'Orden para «El mesías de Dune»').value).toBe('0.5');
    type(field(panel(), 'Orden para «Dune»'), '1.5');
    press(panel(), 'Añadir 2 libros');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['El mesías de Dune', 'Primero', 'Dune']);
    expect((await t.client.listBooks()).find((b) => b.title === 'Dune')?.order).toBe(1.5);
  });

  it('Deseleccionar: deja de estar seleccionado y no se asigna', async () => {
    const { t, panel, pick } = await prepare();
    click(pick('Dune'));
    click(pick('El mesías de Dune'));
    click(pick('Dune'));
    expect(pick('Dune').getAttribute('aria-pressed')).toBe('false');
    expect(within(panel()).queryByLabelText('Orden para «Dune»')).toBeNull();
    // Se vuelve a proponer el siguiente libre para lo que queda seleccionado.
    expect(field(panel(), 'Orden para «El mesías de Dune»').value).toBe('2');
    press(panel(), 'Añadir 1 libro');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Primero', 'El mesías de Dune']);
  });

  it('sin selección no se puede confirmar', async () => {
    const { panel } = await prepare();
    expect((within(panel()).getByRole('button', { name: 'Añadir 0 libros' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('Libro independiente: no se puede seleccionar y avisa de quitar la marca', async () => {
    const t = await mount();
    await t.client.createBook({ title: 'Solo', author: 'A', standalone: true });
    await seedSaga(t, 'Dune', []);
    press(t.sagaItem('Dune'), 'Añadir libros a «Dune»');
    const button = within(t.sagasSection()).getByRole('button', { name: /^Solo/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('quítale la marca');
  });

  it('Libro que está en otra saga: se nombra la saga y al añadirlo se mueve', async () => {
    const t = await mount();
    await seedSaga(t, 'Fundación', [['Fundación', 1]]);
    await seedSaga(t, 'Dune', []);
    press(t.sagaItem('Dune'), 'Añadir libros a «Dune»');
    const panel = within(t.sagasSection()).getByRole('group', { name: 'Añadir libros a «Dune»' });
    const pick = within(panel).getByRole('button', { name: /^Fundación/ });
    expect(pick.textContent).toContain('Ahora está en «Fundación»: se moverá a esta saga.');
    click(pick);
    press(within(t.sagasSection()).getByRole('group'), 'Añadir 1 libro');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Fundación']);
    expect(t.sagaTitles('Fundación')).toEqual([]);
  });

  it('Fallo en una de las asignaciones: los demás se asignan y el fallido sigue seleccionado con su error', async () => {
    const { t, panel, pick } = await prepare();
    click(pick('Dune'));
    click(pick('El mesías de Dune'));
    type(field(panel(), 'Orden para «Dune»'), '1');
    press(panel(), 'Añadir 2 libros');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Primero', 'El mesías de Dune']);
    expect(pick('Dune').getAttribute('aria-pressed')).toBe('true');
    expect(panel().textContent).toContain('Ya hay otro libro con el orden 1 en esa saga.');
    expect(within(panel()).queryByRole('button', { name: /^El mesías de Dune/ })).toBeNull();
    type(field(panel(), 'Orden para «Dune»'), '5');
    press(panel(), 'Añadir 1 libro');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Primero', 'El mesías de Dune', 'Dune']);
  });
});

describe('sacar un libro de su saga o cambiar su orden', () => {
  it('Sacar un libro: deja la saga y sigue en la lista sin saga', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dune', 1], ['El mesías de Dune', 2]]);
    press(t.sagaItem('Dune'), 'Sacar «Dune» de la saga');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['El mesías de Dune']);
    expect(t.bookItem('Dune').textContent).not.toContain('Saga');
  });

  it('Cambiar el orden: de 3 a 0.5 pasa a ser el primero', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['A', 1], ['B', 2], ['C', 3]]);
    type(field(t.sagaItem('Dune'), 'Orden de «C»'), '0.5');
    press(t.sagaItem('Dune'), 'Guardar orden de «C»');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['C', 'A', 'B']);
  });
});

describe('borrar eligiendo de la lista con confirmación', () => {
  it('Borrar un libro: desaparece de la lista y de su saga', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dune', 1]]);
    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    expect(t.confirms).toEqual(['¿Borrar «Dune»? Esta acción no se puede deshacer.']);
    expect(within(t.booksSection()).queryByText('Dune', { selector: '.item-title' })).toBeNull();
    expect(t.sagaTitles('Dune')).toEqual([]);
  });

  it('Cancelar el borrado: la saga y sus libros siguen igual', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dune', 1]]);
    t.answer(false);
    press(t.sagaItem('Dune'), 'Borrar la saga «Dune»');
    await t.settle();
    expect(t.confirms).toHaveLength(1);
    expect(t.sagaTitles('Dune')).toEqual(['Dune']);
    expect(await t.client.listSagas()).toHaveLength(1);
  });

  it('cancelar el borrado de un libro no lo borra', async () => {
    const t = await mount();
    await t.client.createBook({ title: 'Dune', author: 'A' });
    await t.app.refresh();
    t.answer(false);
    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    expect(await t.client.listBooks()).toHaveLength(1);
  });

  it('Borrar una saga: avisa de que sus 2 libros se conservan y los deja sin saga', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['Dune', 1], ['El mesías de Dune', 2]]);
    press(t.sagaItem('Dune'), 'Borrar la saga «Dune»');
    await t.settle();
    expect(t.confirms).toEqual(['¿Borrar la saga «Dune»? Sus 2 libros se conservan, sin saga.']);
    expect(within(t.sagasSection()).getByText(/Todavía no hay sagas/)).toBeTruthy();
    expect(t.bookItem('Dune').textContent).not.toContain('Saga');
    expect(t.bookItem('El mesías de Dune')).toBeTruthy();
  });
});

describe('mensajes de error comprensibles', () => {
  it('Servidor no disponible al abrir: solo el aviso con "Reintentar", sin listas vacías engañosas', async () => {
    const memory = new MemoryLibraryClient();
    await memory.createBook({ title: 'Dune', author: 'A' });
    let online = false;
    const offline = new ClientError('NETWORK_ERROR', 'No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentarlo.');
    const flaky = new Proxy(memory, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => (online ? value.apply(target, args) : Promise.reject(offline));
      },
    }) as LibraryClient;
    const t = await mount(flaky);
    expect(t.root.textContent).toContain('No se pudo conectar');
    expect(t.root.textContent).not.toContain('Todavía no hay');
    expect(within(t.root).queryByRole('heading', { name: 'Libros' })).toBeNull();
    expect(within(t.root).queryByRole('form')).toBeNull();

    online = true;
    press(t.root, 'Reintentar');
    await waitFor(() => expect(t.bookItem('Dune')).toBeTruthy());
    expect(t.root.textContent).not.toContain('No se pudo conectar');
  });

  it('Orden repetido al cambiar el orden: avisa y el orden no cambia', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['A', 1], ['B', 2]]);
    type(field(t.sagaItem('Dune'), 'Orden de «B»'), '1');
    press(t.sagaItem('Dune'), 'Guardar orden de «B»');
    await t.settle();
    const row = within(t.sagaItem('Dune')).getByText('B', { selector: '.item-title' }).closest('li') as HTMLElement;
    expect(within(row).getByRole('alert').textContent).toBe('Ya hay otro libro con el orden 1 en esa saga.');
    expect(t.sagaTitles('Dune')).toEqual(['A', 'B']);
    expect((await t.client.listBooks()).find((b) => b.title === 'B')?.order).toBe(2);
  });

  it('los errores de validación del servidor se muestran junto al campo, sin nombres técnicos', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'A', year: '1965.5' });
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    const yearField = field(form, 'Año').closest('.field') as HTMLElement;
    expect(yearField.querySelector('.field-error')?.textContent).toMatch(/^[A-ZÁÉÍÓÚ]/);
    expect(within(form).getByRole('alert').textContent).toBe('Revisa los campos marcados.');
    expect(field(form, 'Título').value).toBe('Dune');
    expect(await t.client.listBooks()).toEqual([]);
  });

  it('Libro con todo números: cada error junto a su campo y no se crea', async () => {
    const t = await mount();
    await addBook(t, { title: '123', author: '456', year: '789' });
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    const errorOf = (label: string) => (field(form, label).closest('.field') as HTMLElement).querySelector('.field-error')?.textContent;
    expect(errorOf('Título')).toBe('Debe contener al menos una letra.');
    expect(errorOf('Autor')).toBe('No puede contener cifras.');
    expect(errorOf('Año')).toBe('');
    expect(within(form).getByRole('alert').textContent).toBe('Revisa los campos marcados.');
    expect(await t.client.listBooks()).toEqual([]);
  });

  it('Saga con todo números: cada error junto a su campo y no se crea', async () => {
    const t = await mount();
    const form = within(t.sagasSection()).getByRole('form', { name: 'Crear saga' });
    type(field(form, 'Nombre'), '123');
    type(field(form, 'Autor'), '456');
    press(form, 'Guardar');
    await t.settle();
    const errorOf = (label: string) => (field(form, label).closest('.field') as HTMLElement).querySelector('.field-error')?.textContent;
    expect(errorOf('Nombre')).toBe('Debe contener al menos una letra.');
    expect(errorOf('Autor')).toBe('No puede contener cifras.');
    expect(await t.client.listSagas()).toEqual([]);
  });

  it('Campo no reconocido por página desactualizada: el aviso nombra el campo y sugiere recargar', async () => {
    const memory = new MemoryLibraryClient();
    // Simula una página antigua que todavía envía el estado al crear el libro.
    const stale = new Proxy(memory, {
      get(target, key, receiver) {
        if (key === 'createBook') return (input: object) => target.createBook({ ...input, status: 'leido' } as never);
        return Reflect.get(target, key, receiver);
      },
    }) as LibraryClient;
    const t = await mount(stale);
    await addBook(t, { title: 'Dune', author: 'Frank Herbert' });
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    expect(within(form).getByRole('alert').textContent).toBe(
      'El campo «Estado» no se reconoce. Recarga la página por si está desactualizada.',
    );
    expect(await memory.listBooks()).toEqual([]);
  });

  it('un elemento que ya no existe se avisa sin identificadores y la lista se actualiza', async () => {
    const t = await mount();
    const book = await t.client.createBook({ title: 'Dune', author: 'A' });
    await t.app.refresh();
    await t.client.deleteBook(book.id);
    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    const alert = within(t.booksSection()).getAllByRole('alert')[0] as HTMLElement;
    expect(alert.textContent).toBe('Ese libro, saga o lectura ya no existe. La lista se ha actualizado.');
    expect(alert.textContent).not.toContain(book.id);
    expect(within(t.booksSection()).getByText(/Todavía no hay libros/)).toBeTruthy();
  });

  it('Servidor no disponible: avisa de que no se pudo conectar y ofrece reintentar', async () => {
    const memory = new MemoryLibraryClient();
    await memory.createBook({ title: 'Dune', author: 'A' });
    let online = true;
    const offline = new ClientError('NETWORK_ERROR', 'No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentarlo.');
    const flaky = new Proxy(memory, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => (online ? value.apply(target, args) : Promise.reject(offline));
      },
    }) as LibraryClient;
    const t = await mount(flaky);
    online = false;

    // Al borrar: aviso en la sección y nada se pierde.
    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    expect(within(t.booksSection()).getAllByRole('alert')[0]?.textContent).toMatch(/No se pudo conectar.*vuelve a intentarlo/);
    expect(t.bookItem('Dune')).toBeTruthy();

    // Al crear: el formulario conserva lo escrito.
    await addBook(t, { title: 'Nuevo', author: 'B' });
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    expect(within(form).getByRole('alert').textContent).toMatch(/No se pudo conectar/);
    expect(field(form, 'Título').value).toBe('Nuevo');

    // Al recargar: aviso general con "Reintentar".
    await t.app.refresh();
    expect(t.root.textContent).toContain('No se pudo conectar');
    online = true;
    press(t.root, 'Reintentar');
    await waitFor(() => expect(t.root.querySelector('.alert')?.textContent).toBe(''));
  });

  it('no muestra códigos técnicos en ningún aviso', async () => {
    const t = await mount();
    await seedSaga(t, 'Dune', [['A', 1]]);
    press(t.sagaItem('Dune'), 'Sacar «A» de la saga');
    await t.settle();
    expect(t.root.textContent).not.toMatch(/[A-Z]{2,}_[A-Z]+/);
  });
});
