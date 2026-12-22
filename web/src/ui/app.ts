import type { Book, BookChangesInput, LibraryClient, NewBookInput, Saga } from '../../../src/client/library-client.js';
import { createH, type H } from './dom.js';
import { errorCode, userMessage } from './errors.js';
import { booksOfSaga, bookSummary, countBooks, nextFreeOrder } from './format.js';
import { type BookFormValues, bookForm, type FormHandle, type SagaFormValues, sagaForm } from './forms.js';

export interface AppDeps {
  /** Única vía de acceso a los datos: HTTP hoy, almacenamiento local en la PWA. */
  client: LibraryClient;
  /** Pide confirmación al usuario (window.confirm en el navegador). */
  confirm(message: string): boolean | Promise<boolean>;
}

export interface AppHandle {
  /** Recarga los datos y repinta la página. */
  refresh(): Promise<void>;
}

interface Selection {
  bookId: string;
  order: string;
  /** El usuario cambió el orden propuesto: no se vuelve a proponer. */
  edited: boolean;
  error?: string;
}

interface State {
  books: Book[];
  sagas: Saga[];
  loadError: string | null;
  /** Ya se cargaron los datos alguna vez: si no, no hay listas que mostrar. */
  loaded: boolean;
  editingBook: { id: string; form: FormHandle<BookFormValues> } | null;
  editingSaga: { id: string; form: FormHandle<SagaFormValues> } | null;
  adding: { sagaId: string; selection: Selection[]; error: string } | null;
}

function toNewBook(v: BookFormValues): NewBookInput {
  return {
    title: v.title,
    author: v.author,
    ...(v.year !== null ? { year: v.year } : {}),
    status: v.status,
    ...(v.rating !== null ? { rating: v.rating } : {}),
    ...(v.standalone ? { standalone: true } : {}),
  };
}

/** Solo lo que ha cambiado respecto al libro actual. */
function bookChanges(book: Book, v: BookFormValues): BookChangesInput {
  const changes: BookChangesInput = {};
  if (v.title !== book.title) changes.title = v.title;
  if (v.author !== book.author) changes.author = v.author;
  if (v.year !== book.year) changes.year = v.year;
  if (v.status !== book.status) changes.status = v.status;
  const currentRating = book.status === 'leido' ? book.rating : null;
  if (v.status === 'leido' && v.rating !== currentRating) changes.rating = v.rating;
  if (v.standalone !== book.standalone) changes.standalone = v.standalone;
  return changes;
}

export async function mountApp(root: HTMLElement, deps: AppDeps): Promise<AppHandle> {
  const { client } = deps;
  const h: H = createH(root.ownerDocument);
  const state: State = { books: [], sagas: [], loadError: null, loaded: false, editingBook: null, editingSaga: null, adding: null };

  const globalAlert = h('div', { class: 'alert', role: 'alert' });
  const booksAlert = h('div', { class: 'alert', role: 'alert' });
  const sagasAlert = h('div', { class: 'alert', role: 'alert' });

  // Los formularios de creación se crean una vez para no perder lo escrito al repintar.
  const newBookForm = bookForm({
    h,
    label: 'Añadir libro',
    submitLabel: 'Guardar',
    onSubmit: async (values) => {
      await client.createBook(toNewBook(values));
      newBookForm.reset();
      await refresh();
    },
  });
  const newSagaForm = sagaForm({
    h,
    label: 'Crear saga',
    submitLabel: 'Guardar',
    onSubmit: async (values) => {
      await client.createSaga(values);
      newSagaForm.reset();
      await refresh();
    },
  });

  async function refresh(): Promise<void> {
    try {
      const [books, sagas] = await Promise.all([client.listBooks(), client.listSagas()]);
      state.books = books;
      state.sagas = sagas;
      state.loadError = null;
      state.loaded = true;
    } catch (error) {
      state.loadError = userMessage(error);
    }
    render();
  }

  /** Ejecuta una acción de lista; si falla, muestra el error en `alert` sin perder nada. */
  async function act(alert: HTMLElement, action: () => Promise<unknown>): Promise<void> {
    alert.textContent = '';
    try {
      await action();
      await refresh();
    } catch (error) {
      if (errorCode(error) === 'NOT_FOUND') await refresh();
      alert.textContent = userMessage(error);
    }
  }

  const sagaName = (id: string | null) => state.sagas.find((s) => s.id === id)?.name;

  // ---------- Libros ----------

  function startEditingBook(book: Book): void {
    const form = bookForm({
      h,
      book,
      label: `Editar «${book.title}»`,
      submitLabel: 'Guardar cambios',
      onSubmit: async (values) => {
        const changes = bookChanges(book, values);
        if (Object.keys(changes).length > 0) await client.updateBook(book.id, changes);
        state.editingBook = null;
        await refresh();
      },
      onCancel: () => {
        state.editingBook = null;
        render();
      },
    });
    state.editingBook = { id: book.id, form };
    render();
  }

  async function deleteBook(book: Book): Promise<void> {
    if (!(await deps.confirm(`¿Borrar «${book.title}»? Esta acción no se puede deshacer.`))) return;
    await act(booksAlert, () => client.deleteBook(book.id));
  }

  function bookItem(book: Book): HTMLElement {
    if (state.editingBook?.id === book.id) {
      return h('li', {}, h('div', { class: 'item-title' }, `Editando «${book.title}»`), state.editingBook.form.element);
    }
    return h(
      'li',
      {},
      h('div', { class: 'item-title' }, book.title),
      h('div', { class: 'item-meta' }, bookSummary(book, sagaName(book.sagaId))),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', 'aria-label': `Editar «${book.title}»`, onclick: () => startEditingBook(book) }, 'Editar'),
        h(
          'button',
          { type: 'button', class: 'danger', 'aria-label': `Borrar «${book.title}»`, onclick: () => void deleteBook(book) },
          'Borrar',
        ),
      ),
    );
  }

  function booksSection(): HTMLElement {
    return h(
      'section',
      { class: 'panel', 'aria-labelledby': 'books-title' },
      h('h2', { id: 'books-title' }, 'Libros'),
      booksAlert,
      state.books.length === 0
        ? h('p', { class: 'empty' }, 'Todavía no hay libros. Añade el primero con el formulario de abajo.')
        : h('ul', { class: 'list', 'aria-label': 'Lista de libros' }, ...state.books.map(bookItem)),
      h('h3', {}, 'Añadir libro'),
      newBookForm.element,
    );
  }

  // ---------- Sagas ----------

  function startEditingSaga(saga: Saga): void {
    const form = sagaForm({
      h,
      saga,
      label: `Editar la saga «${saga.name}»`,
      submitLabel: 'Guardar cambios',
      onSubmit: async (values) => {
        const changes = {
          ...(values.name !== saga.name ? { name: values.name } : {}),
          ...(values.author !== saga.author ? { author: values.author } : {}),
        };
        if (Object.keys(changes).length > 0) await client.updateSaga(saga.id, changes);
        state.editingSaga = null;
        await refresh();
      },
      onCancel: () => {
        state.editingSaga = null;
        render();
      },
    });
    state.editingSaga = { id: saga.id, form };
    render();
  }

  async function deleteSaga(saga: Saga): Promise<void> {
    const n = booksOfSaga(state.books, saga.id).length;
    const tail =
      n === 0 ? 'La saga no tiene libros.' : n === 1 ? 'Su libro se conserva, sin saga.' : `Sus ${n} libros se conservan, sin saga.`;
    if (!(await deps.confirm(`¿Borrar la saga «${saga.name}»? ${tail}`))) return;
    if (state.adding?.sagaId === saga.id) state.adding = null;
    await act(sagasAlert, () => client.deleteSaga(saga.id));
  }

  function sagaBookRow(saga: Saga, book: Book): HTMLElement {
    const error = h('span', { class: 'field-error', role: 'alert' });
    const orderInput = h('input', {
      type: 'number',
      class: 'order-input',
      step: 'any',
      min: '0',
      inputmode: 'decimal',
      value: book.order ?? '',
      'aria-label': `Orden de «${book.title}»`,
    });
    const saveOrder = async () => {
      const order = Number(orderInput.value);
      if (orderInput.value !== '' && order === book.order) return;
      await act(error, () => client.assignToSaga(book.id, saga.id, orderInput.value === '' ? 0 : order));
    };
    return h(
      'li',
      {},
      h('span', { class: 'order-badge', 'aria-hidden': 'true' }, String(book.order)),
      h('span', { class: 'item-title' }, book.title),
      orderInput,
      h('button', { type: 'button', 'aria-label': `Guardar orden de «${book.title}»`, onclick: () => void saveOrder() }, 'Guardar orden'),
      h(
        'button',
        {
          type: 'button',
          'aria-label': `Sacar «${book.title}» de la saga`,
          onclick: () => void act(error, () => client.removeFromSaga(book.id)),
        },
        'Sacar de la saga',
      ),
      error,
    );
  }

  // ---------- Añadir libros a una saga ----------

  function openAdding(saga: Saga): void {
    state.adding = { sagaId: saga.id, selection: [], error: '' };
    render();
  }

  /** Propone órdenes consecutivos desde el siguiente libre, en el orden de selección. */
  function proposeOrders(sagaId: string, selection: Selection[]): void {
    const base = nextFreeOrder(booksOfSaga(state.books, sagaId));
    selection.forEach((item, index) => {
      if (!item.edited) item.order = String(base + index);
    });
  }

  function toggle(sagaId: string, bookId: string): void {
    if (!state.adding) return;
    const { selection } = state.adding;
    const index = selection.findIndex((s) => s.bookId === bookId);
    if (index >= 0) selection.splice(index, 1);
    else selection.push({ bookId, order: '', edited: false });
    proposeOrders(sagaId, selection);
    render();
  }

  async function confirmAdding(saga: Saga): Promise<void> {
    const adding = state.adding;
    if (!adding) return;
    adding.error = '';
    for (const item of [...adding.selection]) {
      try {
        await client.assignToSaga(item.bookId, saga.id, item.order === '' ? 0 : Number(item.order));
        adding.selection.splice(adding.selection.indexOf(item), 1);
      } catch (error) {
        item.error = userMessage(error);
        if (errorCode(error) === 'NETWORK_ERROR') break;
      }
    }
    if (adding.selection.length === 0) state.adding = null;
    else adding.error = 'Algunos libros no se pudieron añadir. Corrige su orden y vuelve a intentarlo.';
    await refresh();
  }

  function candidateItem(saga: Saga, book: Book, selection: Selection[]): HTMLElement {
    const selected = selection.find((s) => s.bookId === book.id);
    const other = book.sagaId !== null ? sagaName(book.sagaId) : undefined;
    const note = book.standalone
      ? 'Independiente: quítale la marca para poder añadirlo a una saga.'
      : other !== undefined
        ? `Ahora está en «${other}»: se moverá a esta saga.`
        : book.author;
    const pick = h(
      'button',
      {
        type: 'button',
        class: 'pick',
        'aria-pressed': selected ? 'true' : 'false',
        disabled: book.standalone,
        onclick: () => toggle(saga.id, book.id),
      },
      h('span', { class: 'item-title' }, book.title),
      h('span', { class: 'item-meta' }, note),
    );
    if (!selected) return h('li', {}, pick);
    const order = h('input', {
      type: 'number',
      class: 'order-input',
      step: 'any',
      min: '0',
      inputmode: 'decimal',
      value: selected.order,
      'aria-label': `Orden para «${book.title}»`,
      oninput: (event: Event) => {
        selected.order = (event.target as HTMLInputElement).value;
        selected.edited = true;
      },
    });
    return h(
      'li',
      {},
      pick,
      h('div', { class: 'pick-row' }, h('label', { class: 'inline' }, 'Orden', order)),
      h('span', { class: 'field-error', role: 'alert' }, selected.error ?? ''),
    );
  }

  function addingPanel(saga: Saga): HTMLElement | null {
    const adding = state.adding;
    if (adding?.sagaId !== saga.id) return null;
    const candidates = state.books.filter((b) => b.sagaId !== saga.id);
    const n = adding.selection.length;
    return h(
      'div',
      { class: 'box', role: 'group', 'aria-label': `Añadir libros a «${saga.name}»` },
      h('h3', {}, `Añadir libros a «${saga.name}»`),
      h('p', { class: 'hint' }, 'Haz clic en los libros que quieras añadir. Puedes cambiar el orden propuesto.'),
      h('div', { class: 'alert', role: 'alert' }, adding.error),
      candidates.length === 0
        ? h('p', { class: 'empty' }, 'No hay más libros que añadir. Crea uno en la sección Libros.')
        : h('ul', { class: 'pick-list' }, ...candidates.map((b) => candidateItem(saga, b, adding.selection))),
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          { type: 'button', class: 'primary', disabled: n === 0, onclick: () => void confirmAdding(saga) },
          n === 1 ? 'Añadir 1 libro' : `Añadir ${n} libros`,
        ),
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              state.adding = null;
              render();
            },
          },
          'Cancelar',
        ),
      ),
    );
  }

  function sagaItem(saga: Saga): HTMLElement {
    const books = booksOfSaga(state.books, saga.id);
    const header =
      state.editingSaga?.id === saga.id
        ? [h('div', { class: 'item-title' }, `Editando «${saga.name}»`), state.editingSaga.form.element]
        : [
            h('div', { class: 'item-title' }, saga.name),
            h('div', { class: 'item-meta' }, `de ${saga.author} · ${countBooks(books.length)}`),
            h(
              'div',
              { class: 'actions' },
              h('button', { type: 'button', 'aria-label': `Editar la saga «${saga.name}»`, onclick: () => startEditingSaga(saga) }, 'Editar'),
              h(
                'button',
                { type: 'button', 'aria-label': `Añadir libros a «${saga.name}»`, onclick: () => openAdding(saga) },
                'Añadir libros',
              ),
              h(
                'button',
                { type: 'button', class: 'danger', 'aria-label': `Borrar la saga «${saga.name}»`, onclick: () => void deleteSaga(saga) },
                'Borrar',
              ),
            ),
          ];
    return h(
      'li',
      {},
      ...header,
      books.length === 0
        ? h('p', { class: 'empty' }, 'Esta saga aún no tiene libros.')
        : h('ol', { class: 'saga-books', 'aria-label': `Libros de «${saga.name}»` }, ...books.map((b) => sagaBookRow(saga, b))),
      addingPanel(saga),
    );
  }

  function sagasSection(): HTMLElement {
    return h(
      'section',
      { class: 'panel', 'aria-labelledby': 'sagas-title' },
      h('h2', { id: 'sagas-title' }, 'Sagas'),
      sagasAlert,
      state.sagas.length === 0
        ? h('p', { class: 'empty' }, 'Todavía no hay sagas. Crea la primera con el formulario de abajo.')
        : h('ul', { class: 'list', 'aria-label': 'Lista de sagas' }, ...state.sagas.map(sagaItem)),
      h('h3', {}, 'Crear saga'),
      newSagaForm.element,
    );
  }

  function render(): void {
    // Lo que se estaba editando puede haber desaparecido (por ejemplo, borrado en otra pestaña).
    if (state.editingBook && !state.books.some((b) => b.id === state.editingBook?.id)) state.editingBook = null;
    if (state.editingSaga && !state.sagas.some((s) => s.id === state.editingSaga?.id)) state.editingSaga = null;
    if (state.adding && !state.sagas.some((s) => s.id === state.adding?.sagaId)) state.adding = null;

    globalAlert.replaceChildren();
    if (state.loadError) {
      globalAlert.append(
        `${state.loadError} `,
        h('button', { type: 'button', onclick: () => void refresh() }, 'Reintentar'),
      );
    }
    // Sin datos cargados no se muestran listas: "Todavía no hay libros" sería falso.
    if (!state.loaded) root.replaceChildren(globalAlert);
    else root.replaceChildren(globalAlert, booksSection(), sagasSection());
  }

  await refresh();
  return { refresh };
}
