import { fireEvent, waitFor, within } from '@testing-library/dom';
import type { LibraryClient } from '../../src/client/library-client.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { type AppDeps, type AppHandle, mountApp } from '../src/ui/app.js';

export interface Harness {
  root: HTMLElement;
  client: LibraryClient;
  app: AppHandle;
  /** Mensajes pasados a confirm(). */
  confirms: string[];
  /** Respuesta de confirm() para las siguientes llamadas. */
  answer(value: boolean): void;
  booksSection(): HTMLElement;
  sagasSection(): HTMLElement;
  /** Fila de un libro en la lista de libros. */
  bookItem(title: string): HTMLElement;
  sagaItem(name: string): HTMLElement;
  /** Títulos de los libros de una saga, en el orden mostrado. */
  sagaTitles(name: string): string[];
  /** Espera a que terminen las operaciones pendientes y la página se repinte. */
  settle(): Promise<void>;
}

/** "Hoy" fijo en los tests, para los valores por defecto de las fechas de lectura. */
export const TODAY = '2026-12-22';

export async function mount(
  client: LibraryClient = new MemoryLibraryClient(),
  extra: Partial<Omit<AppDeps, 'client' | 'confirm'>> = {},
): Promise<Harness> {
  document.body.innerHTML = '<main id="app"></main>';
  const root = document.getElementById('app') as HTMLElement;
  const confirms: string[] = [];
  let answer = true;
  const app = await mountApp(root, {
    client,
    today: () => TODAY,
    ...extra,
    confirm: (message) => {
      confirms.push(message);
      return answer;
    },
  });
  const section = (name: string) => within(root).getByRole('heading', { level: 2, name }).closest('section') as HTMLElement;
  const booksSection = () => section('Libros');
  const sagasSection = () => section('Sagas');
  /** Elemento de primer nivel de la lista cuyo título es `text` (no los libros anidados en una saga). */
  const itemIn = (list: HTMLElement, text: string) => {
    const matches = [...list.children].filter((li) => {
      const title = li.querySelector('.item-title')?.textContent;
      return title === text || title === `Editando «${text}»`;
    });
    if (matches.length !== 1) throw new Error(`Se esperaba un elemento «${text}» y hay ${matches.length}`);
    return matches[0] as HTMLElement;
  };
  return {
    root,
    client,
    app,
    confirms,
    answer: (value) => {
      answer = value;
    },
    booksSection,
    sagasSection,
    bookItem: (title) => itemIn(within(booksSection()).getByRole('list', { name: 'Lista de libros' }), title),
    sagaItem: (name) => itemIn(within(sagasSection()).getByRole('list', { name: 'Lista de sagas' }), name),
    sagaTitles: (name) => {
      const list = within(sagasSection()).queryByRole('list', { name: `Libros de «${name}»` });
      return list ? [...list.querySelectorAll('.item-title')].map((el) => el.textContent ?? '') : [];
    },
    settle: () => new Promise((resolve) => setTimeout(resolve, 0)).then(() => waitFor(() => undefined)),
  };
}

/** Escribe en un campo (input o select) como lo haría el usuario. */
export function type(element: HTMLElement, value: string): void {
  if (element instanceof HTMLSelectElement) {
    element.value = value;
    fireEvent.change(element);
  } else {
    (element as HTMLInputElement).value = value;
    fireEvent.input(element);
  }
}

export function click(element: HTMLElement): void {
  fireEvent.click(element);
}

/** Pulsa un botón por su texto o nombre accesible dentro de `container`. */
export function press(container: HTMLElement, name: string | RegExp): void {
  click(within(container).getByRole('button', { name }));
}

export function field(container: HTMLElement, label: string | RegExp): HTMLInputElement {
  return within(container).getByLabelText(label) as HTMLInputElement;
}
