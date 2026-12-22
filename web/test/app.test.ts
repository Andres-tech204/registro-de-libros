// @vitest-environment happy-dom
import { waitFor, within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { ClientError, type LibraryClient } from '../../src/client/library-client.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { click, field, type Harness, mount, press, type } from './harness.js';

function bookFormIn(container: HTMLElement): HTMLFormElement {
  return container.querySelector('form') as HTMLFormElement;
}

async function addBook(t: Harness, values: { title: string; author: string; year?: string; status?: string; rating?: string }) {
  const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
  type(field(form, 'Título'), values.title);
  type(field(form, 'Autor'), values.author);
  if (values.year) type(field(form, 'Año'), values.year);
  if (values.status) type(field(form, 'Estado'), values.status);
  if (values.rating) type(field(form, /^Nota/), values.rating);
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
  it('Añadir un libro: aparece con su estado y nota, y el formulario se vacía', async () => {
    const t = await mount();
    await addBook(t, { title: 'Dune', author: 'Frank Herbert', year: '1965', status: 'leido', rating: '9' });
    expect(t.bookItem('Dune').textContent).toContain('Frank Herbert · 1965 · Leído, nota 9/10');
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    expect(field(form, 'Título').value).toBe('');
    expect(field(form, 'Autor').value).toBe('');
    expect(field(form, 'Año').value).toBe('');
    expect((field(form, 'Estado') as unknown as HTMLSelectElement).value).toBe('por_leer');
  });

  it('Nota solo con estado Leído: se deshabilita y se vacía', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    const rating = field(form, /^Nota/);
    expect(rating.disabled).toBe(true);
    type(field(form, 'Estado'), 'leido');
    expect(rating.disabled).toBe(false);
    type(rating, '7');
    type(field(form, 'Estado'), 'leyendo');
    expect(rating.disabled).toBe(true);
    expect(rating.value).toBe('');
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
  it('Cambiar de "Leído" por error: avisa de que se borrará la nota y la recupera al volver a "Leído"', async () => {
    const client = new MemoryLibraryClient();
    const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert', status: 'leido', rating: 8 });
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
    const ratingField = field(form, /^Nota/).closest('.field') as HTMLElement;
    expect(ratingField.textContent).not.toContain('se borrará');

    type(field(form, 'Estado'), 'leyendo');
    expect(field(form, /^Nota/).value).toBe('');
    expect(ratingField.textContent).toContain('Al guardar se borrará la nota (8).');

    type(field(form, 'Estado'), 'leido');
    expect(field(form, /^Nota/).value).toBe('8');
    expect(ratingField.textContent).not.toContain('se borrará');

    press(form, 'Guardar cambios');
    await t.settle();
    expect(calls).toEqual([]);
    expect(await client.getBook(book.id)).toMatchObject({ status: 'leido', rating: 8 });
  });

  it('al crear, la nota escrita se recupera si se vuelve a "Leído" y se avisa de que no se guardará', async () => {
    const t = await mount();
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    type(field(form, 'Estado'), 'leido');
    type(field(form, /^Nota/), '7');
    type(field(form, 'Estado'), 'por_leer');
    expect((field(form, /^Nota/).closest('.field') as HTMLElement).textContent).toContain(
      'La nota (7) solo se guarda con el estado «Leído».',
    );
    type(field(form, 'Estado'), 'leido');
    expect(field(form, /^Nota/).value).toBe('7');
  });

  it('Empezar a releer un libro: pasa a "Leyendo" y sin nota, enviando solo lo cambiado', async () => {
    const client = new MemoryLibraryClient();
    const book = await client.createBook({ title: 'Dune', author: 'Frank Herbert', status: 'leido', rating: 8 });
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
    expect(field(form, 'Título').value).toBe('Dune');
    expect(field(form, /^Nota/).value).toBe('8');
    type(field(form, 'Estado'), 'leyendo');
    press(form, 'Guardar cambios');
    await t.settle();
    expect(calls).toEqual([{ status: 'leyendo' }]);
    expect(t.bookItem('Dune').textContent).toContain('Leyendo');
    expect(t.bookItem('Dune').textContent).not.toContain('nota');
    expect(await client.getBook(book.id)).toMatchObject({ status: 'leyendo', rating: null });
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

  it('un elemento que ya no existe se avisa sin identificadores y la lista se actualiza', async () => {
    const t = await mount();
    const book = await t.client.createBook({ title: 'Dune', author: 'A' });
    await t.app.refresh();
    await t.client.deleteBook(book.id);
    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    const alert = within(t.booksSection()).getAllByRole('alert')[0] as HTMLElement;
    expect(alert.textContent).toBe('Ese libro o saga ya no existe. La lista se ha actualizado.');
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
