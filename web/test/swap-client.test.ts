// @vitest-environment happy-dom
import { within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { click, field, mount, press, type } from './harness.js';

describe('cambio de implementación sin tocar la interfaz', () => {
  it('la interfaz completa funciona con MemoryLibraryClient, sin servidor', async () => {
    const client = new MemoryLibraryClient();
    const t = await mount(client);

    const sagaForm = within(t.sagasSection()).getByRole('form', { name: 'Crear saga' });
    type(field(sagaForm, 'Nombre'), 'Dune');
    type(field(sagaForm, 'Autor'), 'Frank Herbert');
    press(sagaForm, 'Guardar');
    await t.settle();

    for (const title of ['Dune', 'El mesías de Dune', 'Hijos de Dune']) {
      const bookForm = within(t.booksSection()).getByRole('form', { name: 'Añadir libro' });
      type(field(bookForm, 'Título'), title);
      type(field(bookForm, 'Autor'), 'Frank Herbert');
      press(bookForm, 'Guardar');
      await t.settle();
    }

    press(t.sagaItem('Dune'), 'Añadir libros a «Dune»');
    const panel = () => within(t.sagasSection()).getByRole('group', { name: 'Añadir libros a «Dune»' });
    for (const title of ['Dune', 'El mesías de Dune', 'Hijos de Dune']) {
      click(within(panel()).getByRole('button', { name: new RegExp(`^${title}`) }));
    }
    press(panel(), 'Añadir 3 libros');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Dune', 'El mesías de Dune', 'Hijos de Dune']);

    type(field(t.sagaItem('Dune'), 'Orden de «Hijos de Dune»'), '0.5');
    press(t.sagaItem('Dune'), 'Guardar orden de «Hijos de Dune»');
    await t.settle();
    press(t.sagaItem('Dune'), 'Sacar «Dune» de la saga');
    await t.settle();
    expect(t.sagaTitles('Dune')).toEqual(['Hijos de Dune', 'El mesías de Dune']);

    // Lecturas: empezar, terminar con nota y releer.
    press(t.bookItem('Hijos de Dune'), 'Lecturas de «Hijos de Dune»');
    const history = () => within(t.bookItem('Hijos de Dune')).getByRole('group', { name: 'Lecturas de «Hijos de Dune»' });
    press(history(), 'Empezar a leer');
    press(within(history()).getByRole('form'), 'Empezar');
    await t.settle();
    press(history(), 'Terminar la lectura de «Hijos de Dune»');
    type(field(within(history()).getByRole('form'), /^Nota/), '8');
    press(within(history()).getByRole('form'), 'Guardar');
    await t.settle();
    press(history(), 'Releer');
    press(within(history()).getByRole('form'), 'Empezar');
    await t.settle();
    expect(t.bookItem('Hijos de Dune').textContent).toContain('Leyendo, nota 8/10');

    press(t.bookItem('Dune'), 'Borrar «Dune»');
    await t.settle();
    press(t.sagaItem('Dune'), 'Borrar la saga «Dune»');
    await t.settle();

    expect((await client.listBooks()).map((b) => [b.title, b.sagaId, b.status, b.readings.length])).toEqual([
      ['El mesías de Dune', null, 'por_leer', 0],
      ['Hijos de Dune', null, 'leyendo', 2],
    ]);
    expect(await client.listSagas()).toEqual([]);
  });
});
