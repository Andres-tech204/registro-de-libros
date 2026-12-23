// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { waitFor, within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { BACKUP_MESSAGES, serializeBackup } from '../../src/client/backup.js';
import { IndexedDbStorage, type LibraryStorage } from '../../src/client/indexeddb-storage.js';
import { ClientError } from '../../src/client/library-client.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { STORAGE_MESSAGES } from '../../src/client/stored-data.js';
import type { StoreData } from '../../src/store/in-memory-store.js';
import { mount, press } from './harness.js';

const NOW = new Date(2026, 11, 23, 21, 5, 0);
let n = 0;

/** Almacenamiento en memoria que puede fallar al leer o al guardar. */
function flakyStorage(initial: StoreData = { books: [], sagas: [] }) {
  let data = structuredClone(initial);
  const state = { failLoad: false, failSave: false };
  const storage: LibraryStorage = {
    load: async () => {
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

/** Biblioteca con `books` libros y `sagas` sagas, creada con las reglas de la app. */
async function library(books: number, sagas: number, prefix = 'Libro'): Promise<StoreData> {
  const client = new MemoryLibraryClient();
  for (let i = 1; i <= sagas; i++) await client.createSaga({ name: `Saga ${prefix} ${i}`, author: 'Ana Autora' });
  for (let i = 1; i <= books; i++) await client.createBook({ title: `${prefix} ${i}`, author: 'Ana Autora' });
  return { books: await client.listBooks(), sagas: await client.listSagas() };
}

/** Monta la página con la copia de seguridad conectada y registra lo que hace. */
async function mountWithBackup(client: LocalLibraryClient, file: { name: string; text: string } | null = null) {
  const events: string[] = [];
  const downloads: { fileName: string; text: string }[] = [];
  let picked = file;
  const backup = {
    exportData: async () => {
      events.push('export');
      return client.exportData();
    },
    replaceData: async (data: StoreData) => {
      events.push('replace');
      return client.replaceData(data);
    },
  };
  const t = await mount(client, {
    backup,
    now: () => NOW,
    download: (fileName, text) => {
      events.push(`download ${fileName}`);
      downloads.push({ fileName, text });
    },
    pickFile: async () => picked,
  });
  const section = () => within(t.root).getByRole('heading', { level: 2, name: 'Copia de seguridad' }).closest('section') as HTMLElement;
  return {
    ...t,
    events,
    downloads,
    section,
    choose: (next: { name: string; text: string } | null) => {
      picked = next;
    },
    status: () => within(section()).getByRole('status').textContent ?? '',
    alert: () => within(section()).getByRole('alert').textContent ?? '',
    titles: async () => (await client.listBooks()).map((b) => b.title),
  };
}

const local = (initial?: StoreData) => {
  const { storage, state } = flakyStorage(initial);
  return { client: new LocalLibraryClient(storage), state };
};

describe('apartado «Copia de seguridad»', () => {
  it('aparece al final con «Exportar copia» e «Importar copia» y la explicación', async () => {
    const t = await mountWithBackup(local().client);
    const sections = [...t.root.querySelectorAll('section h2')].map((h) => h.textContent);
    expect(sections).toEqual(['Libros', 'Sagas', 'Copia de seguridad']);
    expect(within(t.section()).getByRole('button', { name: 'Exportar copia' })).toBeTruthy();
    expect(within(t.section()).getByRole('button', { name: 'Importar copia' })).toBeTruthy();
    expect(t.section().textContent).toContain('reemplaza los datos actuales');
  });

  it('no aparece sin copia de seguridad (por ejemplo, con la API)', async () => {
    const t = await mount(new MemoryLibraryClient());
    expect(within(t.root).queryByRole('heading', { name: 'Copia de seguridad' })).toBeNull();
  });

  it('no aparece si los datos no se pudieron leer al abrir', async () => {
    const { client, state } = local();
    state.failLoad = true;
    const t = await mountWithBackup(client);
    expect(within(t.root).queryByRole('heading', { name: 'Copia de seguridad' })).toBeNull();
  });
});

describe('exportar', () => {
  it('descarga mis-libros-AAAA-MM-DD.json con todos los datos y no cambia nada', async () => {
    const data = await library(3, 1);
    const { client } = local(data);
    const t = await mountWithBackup(client);
    press(t.section(), 'Exportar copia');
    await waitFor(() => expect(t.status()).toContain('mis-libros-2026-12-23.json'));
    expect(t.status()).toContain('3 libros y 1 saga');
    expect(t.downloads).toHaveLength(1);
    expect(t.downloads[0]?.fileName).toBe('mis-libros-2026-12-23.json');
    expect(t.downloads[0]?.text).toBe(serializeBackup(data, NOW));
    expect(t.events).not.toContain('replace');
    expect(await t.titles()).toEqual(['Libro 1', 'Libro 2', 'Libro 3']);
  });

  it('sin datos: descarga un fichero válido con las listas vacías', async () => {
    const t = await mountWithBackup(local().client);
    press(t.section(), 'Exportar copia');
    await waitFor(() => expect(t.downloads).toHaveLength(1));
    expect(JSON.parse(t.downloads[0]?.text ?? '')).toMatchObject({ app: 'mis-libros', books: [], sagas: [] });
  });

  it('si no se pueden leer los datos: avisa y no descarga nada', async () => {
    const { client, state } = local(await library(1, 0));
    const t = await mountWithBackup(client);
    state.failLoad = true;
    press(t.section(), 'Exportar copia');
    await waitFor(() => expect(t.alert()).toContain('No se pudo hacer la copia'));
    expect(t.downloads).toHaveLength(0);
  });
});

describe('importar', () => {
  it('copia válida: confirma con los recuentos, descarga el respaldo antes y reemplaza todo', async () => {
    const current = await library(5, 2, 'Actual');
    const incoming = await library(4, 3, 'Nuevo');
    const { client } = local(current);
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(incoming, NOW) });

    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.status()).toContain('Copia importada: 4 libros y 3 sagas.'));

    expect(t.confirms).toEqual([
      '¿Reemplazar tus datos actuales (5 libros y 2 sagas) por los de «copia.json» (4 libros y 3 sagas)? ' +
        'Antes se descargará un respaldo de tus datos actuales.',
    ]);
    // El respaldo se descarga antes de reemplazar y contiene los datos de antes.
    expect(t.events).toEqual(['export', 'export', 'download mis-libros-respaldo-2026-12-23-210500.json', 'replace']);
    expect(JSON.parse(t.downloads[0]?.text ?? '')).toMatchObject({ app: 'mis-libros', books: current.books, sagas: current.sagas });
    expect(t.status()).toContain('mis-libros-respaldo-2026-12-23-210500.json');

    // Las listas muestran solo los datos importados.
    expect(t.bookItem('Nuevo 1')).toBeTruthy();
    expect(within(t.booksSection()).queryByText('Actual 1')).toBeNull();
    expect(await client.exportData()).toEqual(incoming);
  });

  it('el respaldo se puede volver a importar y devuelve los datos de antes', async () => {
    const current = await library(2, 1, 'Actual');
    const { client } = local(current);
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 0, 'Nuevo'), NOW) });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.status()).toContain('Copia importada'));

    const safety = t.downloads[0];
    t.choose({ name: safety?.fileName ?? '', text: safety?.text ?? '' });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.status()).toContain('Copia importada: 2 libros y 1 saga.'));
    expect(await client.exportData()).toEqual(current);
  });

  it('sin datos actuales: pregunta sin hablar de respaldo y no descarga nada', async () => {
    const { client } = local();
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 1), NOW) });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.status()).toBe('Copia importada: 1 libro y 1 saga.'));
    expect(t.confirms[0]).toBe('¿Importar «copia.json» (1 libro y 1 saga)? Ahora no tienes libros ni sagas.');
    expect(t.downloads).toHaveLength(0);
  });

  it('cancelar la confirmación: ni respaldo ni cambios', async () => {
    const current = await library(2, 0, 'Actual');
    const { client } = local(current);
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 0, 'Nuevo'), NOW) });
    t.answer(false);
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.confirms).toHaveLength(1));
    await t.settle();
    expect(t.downloads).toHaveLength(0);
    expect(t.events).not.toContain('replace');
    expect(await client.exportData()).toEqual(current);
  });

  it('cancelar el selector de fichero: no pasa nada', async () => {
    const { client } = local(await library(1, 0));
    const t = await mountWithBackup(client, null);
    press(t.section(), 'Importar copia');
    await t.settle();
    expect(t.confirms).toHaveLength(0);
    expect(t.events).toEqual([]);
    expect(within(t.section()).getByRole('button', { name: 'Importar copia' })).toHaveProperty('disabled', false);
  });

  it('fichero que no es una copia: avisa sin pedir confirmación ni cambiar nada', async () => {
    const current = await library(1, 0);
    const { client } = local(current);
    const t = await mountWithBackup(client, { name: 'foto.jpg', text: '\u00ff\u00d8\u00ff\u00e0 JFIF' });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.alert()).toContain(BACKUP_MESSAGES.notBackup));
    expect(t.confirms).toHaveLength(0);
    expect(t.events).toEqual([]);
    expect(await client.exportData()).toEqual(current);
  });

  it('copia con datos inválidos: explica qué falla y dónde', async () => {
    const incoming = await library(3, 0, 'Nuevo');
    const file = JSON.parse(serializeBackup(incoming, NOW));
    file.books[2].author = 'Autor 123';
    const { client } = local(await library(1, 0));
    const t = await mountWithBackup(client, { name: 'copia.json', text: JSON.stringify(file) });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.alert()).toContain(BACKUP_MESSAGES.invalid));
    expect(within(t.section()).getByRole('listitem').textContent).toBe('Libro 3 («Nuevo 3»), autor: no puede contener cifras.');
    expect(t.confirms).toHaveLength(0);
  });

  it('copia de una versión más nueva: pide actualizar la app', async () => {
    const { client } = local();
    const text = JSON.stringify({ app: 'mis-libros', formatVersion: 99, books: [], sagas: [] });
    const t = await mountWithBackup(client, { name: 'copia.json', text });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.alert()).toContain(BACKUP_MESSAGES.tooNew));
  });

  it('si no se pueden leer los datos para el respaldo: cancela sin importar', async () => {
    const current = await library(2, 0, 'Actual');
    const { client, state } = local(current);
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 0, 'Nuevo'), NOW) });
    // Falla la lectura justo después de confirmar.
    t.answer(true);
    const confirm = t.confirms;
    const original = confirm.push.bind(confirm);
    confirm.push = (...items: string[]) => {
      state.failLoad = true;
      return original(...items);
    };
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.alert()).toContain('No se pudo hacer el respaldo'));
    expect(t.downloads).toHaveLength(0);
    expect(t.events).not.toContain('replace');
    state.failLoad = false;
    expect(await client.exportData()).toEqual(current);
  });

  it('si no se puede guardar: avisa y los datos anteriores siguen intactos', async () => {
    const current = await library(2, 0, 'Actual');
    const { client, state } = local(current);
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 0, 'Nuevo'), NOW) });
    state.failSave = true;
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.alert()).toContain('Tus datos anteriores siguen intactos'));
    expect(await client.exportData()).toEqual(current);
    expect(t.bookItem('Actual 1')).toBeTruthy();
  });

  it('los botones se desactivan mientras se importa', async () => {
    const { client } = local();
    let release: () => void = () => undefined;
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(await library(1, 0), NOW) });
    const slow = client.replaceData.bind(client);
    client.replaceData = (data) =>
      new Promise<void>((resolve) => {
        release = () => void slow(data).then(resolve);
      });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(within(t.section()).getByRole('button', { name: 'Exportar copia' })).toHaveProperty('disabled', true));
    expect(within(t.section()).getByRole('button', { name: 'Importar copia' })).toHaveProperty('disabled', true);
    await waitFor(() => expect(t.events).toContain('replace'));
    expect(within(t.section()).getByRole('button', { name: 'Exportar copia' })).toHaveProperty('disabled', true);
    release();
    await waitFor(() => expect(t.status()).toContain('Copia importada'));
    expect(within(t.section()).getByRole('button', { name: 'Importar copia' })).toHaveProperty('disabled', false);
  });

  it('los datos importados se conservan al volver a abrir la página', async () => {
    const name = `importar-${++n}`;
    const client = new LocalLibraryClient(new IndexedDbStorage(name));
    const incoming = await library(2, 1, 'Nuevo');
    const t = await mountWithBackup(client, { name: 'copia.json', text: serializeBackup(incoming, NOW) });
    press(t.section(), 'Importar copia');
    await waitFor(() => expect(t.status()).toContain('Copia importada'));
    const reopened = await mount(new LocalLibraryClient(new IndexedDbStorage(name)));
    expect(reopened.bookItem('Nuevo 2')).toBeTruthy();
  });
});
