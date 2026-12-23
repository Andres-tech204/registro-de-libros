// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { waitFor, within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { IndexedDbStorage, type LibraryStorage } from '../../src/client/indexeddb-storage.js';
import { ClientError } from '../../src/client/library-client.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { STORAGE_MESSAGES } from '../../src/client/stored-data.js';
import type { StoreData } from '../../src/store/in-memory-store.js';
import { field, mount, press, type } from './harness.js';

let n = 0;

/** Almacenamiento en memoria que puede fallar al leer o al guardar. */
function flakyStorage() {
  let data: StoreData = { books: [], sagas: [] };
  const state = { failLoad: false, failSave: false, tooNew: false };
  const storage: LibraryStorage = {
    load: async () => {
      if (state.tooNew) throw new ClientError('STORAGE_ERROR', STORAGE_MESSAGES.tooNew);
      if (state.failLoad) throw new ClientError('STORAGE_ERROR', STORAGE_MESSAGES.failed);
      return structuredClone(data);
    },
    save: async (next) => {
      if (state.failSave) throw new ClientError('STORAGE_ERROR', STORAGE_MESSAGES.failed);
      data = structuredClone(next);
    },
  };
  return { storage, state };
}

describe('página con los datos del dispositivo', () => {
  it('lo creado sigue ahí al volver a abrir la página', async () => {
    const name = `pagina-${++n}`;
    const t = await mount(new LocalLibraryClient(new IndexedDbStorage(name)));
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    type(field(form, 'Título'), 'Dune');
    type(field(form, 'Autor'), 'Frank Herbert');
    press(form, 'Guardar');
    await waitFor(() => expect(t.bookItem('Dune')).toBeTruthy());

    const reopened = await mount(new LocalLibraryClient(new IndexedDbStorage(name)));
    expect(reopened.bookItem('Dune')).toBeTruthy();
  });

  it('No se pueden leer los datos al abrir: solo el aviso con «Reintentar», sin listas', async () => {
    const { storage, state } = flakyStorage();
    state.failLoad = true;
    const t = await mount(new LocalLibraryClient(storage));
    expect(t.root.textContent).toContain(STORAGE_MESSAGES.failed);
    expect(within(t.root).queryByRole('heading', { level: 2, name: 'Libros' })).toBeNull();
    expect(t.root.textContent).not.toContain('Todavía no hay libros');

    state.failLoad = false;
    press(t.root, 'Reintentar');
    await waitFor(() => expect(within(t.booksSection()).getByText(/Todavía no hay libros/)).toBeTruthy());
  });

  it('No se puede guardar: el formulario avisa, conserva lo escrito y el libro no aparece', async () => {
    const { storage, state } = flakyStorage();
    const t = await mount(new LocalLibraryClient(storage));
    state.failSave = true;
    const form = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
    type(field(form, 'Título'), 'Dune');
    type(field(form, 'Autor'), 'Frank Herbert');
    press(form, 'Guardar');
    await waitFor(() => expect(within(form).getByRole('alert').textContent).toBe(STORAGE_MESSAGES.failed));
    expect(field(form, 'Título').value).toBe('Dune');
    expect(within(t.booksSection()).queryByRole('list', { name: 'Lista de libros' })).toBeNull();
  });

  it('Datos de una versión más nueva de la app: solo el aviso de actualizar, sin listas', async () => {
    const { storage, state } = flakyStorage();
    state.tooNew = true;
    const t = await mount(new LocalLibraryClient(storage));
    expect(t.root.textContent).toContain(STORAGE_MESSAGES.tooNew);
    expect(within(t.root).queryByRole('heading', { level: 2, name: 'Libros' })).toBeNull();
  });
});
