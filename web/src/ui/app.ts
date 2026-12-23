import {
  BackupError,
  backupFileName,
  type LibraryBackup,
  parseBackup,
  safetyBackupFileName,
  serializeBackup,
} from '../../../src/client/backup.js';
import type {
  Book,
  BookChangesInput,
  LibraryClient,
  NewBookInput,
  NewReadingInput,
  Reading,
  Saga,
} from '../../../src/client/library-client.js';
import { createH, type H } from './dom.js';
import { errorCode, userMessage } from './errors.js';
import { booksForList, booksOfSaga, bookSummary, countBooks, nextFreeOrder, readingLabel, todayLocal } from './format.js';
import {
  type BookFormValues,
  bookForm,
  type FormHandle,
  type InitialReading,
  present,
  type ReadingFormMode,
  type ReadingFormValues,
  readingForm,
  type SagaFormValues,
  sagaForm,
} from './forms.js';

export interface AppDeps {
  /** Única vía de acceso a los datos: HTTP hoy, almacenamiento local en la PWA. */
  client: LibraryClient;
  /** Pide confirmación al usuario (window.confirm en el navegador). */
  confirm(message: string): boolean | Promise<boolean>;
  /** Fecha de hoy (AAAA-MM-DD) para rellenar los formularios de lectura. Por defecto, la del dispositivo. */
  today?: () => string;
  /** Exportar y reemplazar todos los datos. Sin esto (o sin download/pickFile) no hay apartado de copia. */
  backup?: LibraryBackup;
  /** Descarga un fichero de texto con ese nombre. */
  download?(fileName: string, text: string): void;
  /** Pide al usuario un fichero; null si cancela. */
  pickFile?(): Promise<{ name: string; text: string } | null>;
  /** Fecha y hora actuales, para los nombres de las copias. Por defecto, las del dispositivo. */
  now?: () => Date;
}

/** «5 libros y 2 sagas». */
export function countLibrary(books: number, sagas: number): string {
  return `${countBooks(books)} y ${sagas === 1 ? '1 saga' : `${sagas} sagas`}`;
}

export interface AppHandle {
  /** Recarga los datos y repinta la página. */
  refresh(): Promise<void>;
  /** Muestra el aviso «Hay una versión nueva»; `apply` se llama al pulsar «Actualizar». */
  notifyUpdate(apply: () => void): void;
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
  /** Hay una versión nueva de la app: acción del botón «Actualizar». */
  update: (() => void) | null;
  /** Ya se cargaron los datos alguna vez: si no, no hay listas que mostrar. */
  loaded: boolean;
  editingBook: { id: string; form: FormHandle<BookFormValues> } | null;
  editingSaga: { id: string; form: FormHandle<SagaFormValues> } | null;
  adding: { sagaId: string; selection: Selection[]; error: string } | null;
  /** Libros con el panel "Lecturas" abierto. */
  historyOpen: Set<string>;
  /** Formulario de lectura abierto: `readingId` es null al empezar o registrar una nueva. */
  readingEdit: { bookId: string; readingId: string | null; form: FormHandle<ReadingFormValues> } | null;
  /** Se está exportando o importando: los botones de copia quedan desactivados. */
  backupBusy: boolean;
}

function toNewBook(v: BookFormValues): NewBookInput {
  return {
    title: v.title,
    author: v.author,
    ...(v.year !== null ? { year: v.year } : {}),
    ...(v.standalone ? { standalone: true } : {}),
  };
}

/** Lectura que registrar al crear el libro, o null si queda "Por leer". */
function toInitialReading(initial: InitialReading): NewReadingInput | null {
  if (initial.kind === 'none') return null;
  if (initial.kind === 'start') return initial.startedAt ? { startedAt: initial.startedAt } : {};
  return {
    finished: true,
    ...(initial.finishedAt ? { finishedAt: initial.finishedAt } : {}),
    ...(initial.rating !== null ? { rating: initial.rating } : {}),
    ...(initial.review !== null ? { review: initial.review } : {}),
  };
}

/** Solo lo que ha cambiado respecto al libro actual. */
function bookChanges(book: Book, v: BookFormValues): BookChangesInput {
  const changes: BookChangesInput = {};
  if (v.title !== book.title) changes.title = v.title;
  if (v.author !== book.author) changes.author = v.author;
  if (v.year !== book.year) changes.year = v.year;
  if (v.standalone !== book.standalone) changes.standalone = v.standalone;
  return changes;
}

export async function mountApp(root: HTMLElement, deps: AppDeps): Promise<AppHandle> {
  const { client } = deps;
  const today = deps.today ?? (() => todayLocal());
  const h: H = createH(root.ownerDocument);
  const state: State = {
    books: [],
    sagas: [],
    loadError: null,
    update: null,
    loaded: false,
    editingBook: null,
    editingSaga: null,
    adding: null,
    historyOpen: new Set(),
    readingEdit: null,
    backupBusy: false,
  };

  const globalAlert = h('div', { class: 'alert', role: 'alert' });
  const booksAlert = h('div', { class: 'alert', role: 'alert' });
  const sagasAlert = h('div', { class: 'alert', role: 'alert' });
  const backupStatus = h('div', { class: 'notice', role: 'status' });
  const backupAlert = h('div', { class: 'alert', role: 'alert' });
  const now = deps.now ?? (() => new Date());

  // Los formularios de creación se crean una vez para no perder lo escrito al repintar.
  const newBookForm = bookForm({
    h,
    label: 'Añadir libro',
    submitLabel: 'Guardar',
    initialReading: { today },
    onSubmit: async (values) => {
      const book = await client.createBook(toNewBook(values));
      newBookForm.reset();
      booksAlert.textContent = '';
      // Son dos pasos: si falla la lectura, el libro ya existe y se avisa de cómo completarlo.
      const reading = toInitialReading(values.initial);
      if (reading) {
        try {
          await client.addReading(book.id, reading);
        } catch (error) {
          booksAlert.textContent =
            `Se añadió «${book.title}», pero no se pudo registrar su lectura: ${userMessage(error)} ` +
            'Puedes registrarla desde «Lecturas».';
        }
      }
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
    const open = state.historyOpen.has(book.id);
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
          {
            type: 'button',
            'aria-label': `Lecturas de «${book.title}»`,
            'aria-expanded': open ? 'true' : 'false',
            onclick: () => toggleHistory(book),
          },
          'Lecturas',
        ),
        h(
          'button',
          { type: 'button', class: 'danger', 'aria-label': `Borrar «${book.title}»`, onclick: () => void deleteBook(book) },
          'Borrar',
        ),
      ),
      open ? historyPanel(book) : null,
    );
  }

  // ---------- Historial de lecturas ----------

  function toggleHistory(book: Book): void {
    if (state.historyOpen.has(book.id)) {
      state.historyOpen.delete(book.id);
      if (state.readingEdit?.bookId === book.id) state.readingEdit = null;
    } else {
      state.historyOpen.add(book.id);
    }
    render();
  }

  const READING_FORM_TEXT: Record<ReadingFormMode, { label: string; submit: string }> = {
    start: { label: 'Empezar a leer', submit: 'Empezar' },
    finish: { label: 'Terminar la lectura', submit: 'Guardar' },
    past: { label: 'Registrar lectura anterior', submit: 'Guardar' },
    edit: { label: 'Editar la lectura', submit: 'Guardar cambios' },
  };

  /** Abre el formulario de lectura de un libro (solo uno a la vez en toda la página). */
  function openReadingForm(book: Book, mode: ReadingFormMode, reading?: Reading): void {
    const text = READING_FORM_TEXT[mode];
    const form = readingForm({
      h,
      mode,
      reading,
      today,
      label: `${text.label}: «${book.title}»`,
      submitLabel: text.submit,
      onSubmit: async (values) => {
        try {
          await saveReading(book, mode, values, reading);
        } catch (error) {
          if (errorCode(error) === 'NOT_FOUND') {
            state.readingEdit = null;
            await refresh();
            booksAlert.textContent = userMessage(error);
            return;
          }
          throw error;
        }
        state.readingEdit = null;
        await refresh();
      },
      onCancel: () => {
        state.readingEdit = null;
        render();
      },
    });
    state.readingEdit = { bookId: book.id, readingId: reading?.id ?? null, form };
    render();
  }

  async function saveReading(book: Book, mode: ReadingFormMode, v: ReadingFormValues, reading?: Reading): Promise<void> {
    if (mode === 'start') {
      await client.addReading(book.id, v.startedAt ? { startedAt: v.startedAt } : {});
    } else if (mode === 'past') {
      await client.addReading(book.id, { ...v, finished: true });
    } else if (reading && mode === 'finish') {
      await client.updateReading(book.id, reading.id, {
        finished: true,
        finishedAt: v.finishedAt,
        rating: v.rating,
        review: v.review,
      });
    } else if (reading) {
      // Corregir: solo lo que ha cambiado.
      const changes: Partial<ReadingFormValues> = {};
      for (const key of ['startedAt', 'finishedAt', 'rating', 'review'] as const) {
        if (reading.finished || key === 'startedAt') {
          if (v[key] !== reading[key]) Object.assign(changes, { [key]: v[key] });
        }
      }
      if (Object.keys(changes).length > 0) await client.updateReading(book.id, reading.id, changes);
    }
  }

  async function deleteReading(book: Book, reading: Reading): Promise<void> {
    const what = readingLabel(reading).toLowerCase();
    if (!(await deps.confirm(`¿Borrar la lectura de «${book.title}» (${what})? Se perderán su nota y su reseña.`))) return;
    await act(booksAlert, () => client.deleteReading(book.id, reading.id));
  }

  function readingItem(book: Book, reading: Reading): HTMLElement {
    if (state.readingEdit?.readingId === reading.id) {
      return h('li', { class: 'reading' }, state.readingEdit.form.element);
    }
    const label = readingLabel(reading);
    return h(
      'li',
      { class: reading.finished ? 'reading' : 'reading current' },
      h('div', { class: 'reading-dates' }, label),
      reading.finished
        ? h('div', { class: 'item-meta' }, reading.rating !== null ? `Nota ${reading.rating}/10` : 'Sin nota')
        : null,
      reading.review !== null ? h('p', { class: 'review' }, reading.review) : null,
      h(
        'div',
        { class: 'actions' },
        reading.finished
          ? null
          : h(
              'button',
              { type: 'button', class: 'primary', 'aria-label': `Terminar la lectura de «${book.title}»`, onclick: () => openReadingForm(book, 'finish', reading) },
              'Terminar',
            ),
        h(
          'button',
          { type: 'button', 'aria-label': `Editar la lectura: ${label}`, onclick: () => openReadingForm(book, 'edit', reading) },
          'Editar',
        ),
        h(
          'button',
          { type: 'button', class: 'danger', 'aria-label': `Borrar la lectura: ${label}`, onclick: () => void deleteReading(book, reading) },
          'Borrar',
        ),
      ),
    );
  }

  function historyPanel(book: Book): HTMLElement {
    const inProgress = book.readings.some((r) => !r.finished);
    const newForm = state.readingEdit?.bookId === book.id && state.readingEdit.readingId === null ? state.readingEdit.form : null;
    return h(
      'div',
      { class: 'box', role: 'group', 'aria-label': `Lecturas de «${book.title}»` },
      book.readings.length === 0
        ? h('p', { class: 'empty' }, 'Todavía no hay lecturas. Registra la primera.')
        : h('ol', { class: 'readings', 'aria-label': `Historial de «${book.title}»` }, ...book.readings.map((r) => readingItem(book, r))),
      newForm
        ? newForm.element
        : h(
            'div',
            { class: 'actions' },
            inProgress
              ? null
              : h(
                  'button',
                  { type: 'button', class: 'primary', onclick: () => openReadingForm(book, 'start') },
                  book.readings.length === 0 ? 'Empezar a leer' : 'Releer',
                ),
            h('button', { type: 'button', onclick: () => openReadingForm(book, 'past') }, 'Registrar lectura anterior'),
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
        : h('ul', { class: 'list', 'aria-label': 'Lista de libros' }, ...booksForList(state.books).map(bookItem)),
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
        // Sin conexión o sin poder guardar, los siguientes fallarían igual.
        if (errorCode(error) === 'NETWORK_ERROR' || errorCode(error) === 'STORAGE_ERROR') break;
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

  function backupMessage(kind: 'ok' | 'error', text: string, problems: string[] = []): void {
    backupStatus.replaceChildren();
    backupAlert.replaceChildren();
    if (kind === 'ok') {
      backupStatus.textContent = text;
      return;
    }
    backupAlert.append(text);
    if (problems.length > 0) backupAlert.append(h('ul', { class: 'problems' }, ...problems.map((p) => h('li', {}, p))));
  }

  async function withBackupBusy(task: () => Promise<void>): Promise<void> {
    if (state.backupBusy) return;
    state.backupBusy = true;
    render();
    try {
      await task();
    } finally {
      state.backupBusy = false;
      render();
    }
  }

  function exportBackup(backup: LibraryBackup, download: (fileName: string, text: string) => void): Promise<void> {
    return withBackupBusy(async () => {
      backupMessage('ok', '');
      try {
        const data = await backup.exportData();
        const at = now();
        const fileName = backupFileName(at);
        download(fileName, serializeBackup(data, at));
        backupMessage('ok', `Se descargó la copia «${fileName}» con ${countLibrary(data.books.length, data.sagas.length)}.`);
      } catch (error) {
        backupMessage('error', `No se pudo hacer la copia. ${userMessage(error)}`);
      }
    });
  }

  async function importBackup(
    backup: LibraryBackup,
    download: (fileName: string, text: string) => void,
    pickFile: () => Promise<{ name: string; text: string } | null>,
  ): Promise<void> {
    // El selector queda fuera del bloqueo: no todos los navegadores avisan si se cancela.
    let file: { name: string; text: string } | null;
    try {
      file = await pickFile();
    } catch {
      backupMessage('error', 'No se pudo leer el fichero elegido.');
      return;
    }
    if (!file) return;
    const chosen = file;
    await withBackupBusy(async () => {
      backupMessage('ok', '');
      const file = chosen;

      let incoming: Awaited<ReturnType<typeof parseBackup>>;
      try {
        incoming = parseBackup(file.text);
      } catch (error) {
        if (error instanceof BackupError) backupMessage('error', error.message, error.problems);
        else backupMessage('error', userMessage(error));
        return;
      }

      let current: Awaited<ReturnType<LibraryBackup['exportData']>>;
      try {
        current = await backup.exportData();
      } catch (error) {
        backupMessage('error', `No se pudieron leer tus datos actuales; no se ha importado nada. ${userMessage(error)}`);
        return;
      }
      const incomingCount = countLibrary(incoming.books.length, incoming.sagas.length);
      const currentEmpty = current.books.length === 0 && current.sagas.length === 0;
      const question = currentEmpty
        ? `¿Importar «${file.name}» (${incomingCount})? Ahora no tienes libros ni sagas.`
        : `¿Reemplazar tus datos actuales (${countLibrary(current.books.length, current.sagas.length)}) por los de «${file.name}» (${incomingCount})? ` +
          'Antes se descargará un respaldo de tus datos actuales.';
      if (!(await deps.confirm(question))) return;

      // Lectura nueva justo antes de reemplazar: lo que se respalda es lo que se va a sustituir.
      let before: typeof current;
      try {
        before = await backup.exportData();
      } catch (error) {
        backupMessage('error', `No se pudo hacer el respaldo de tus datos actuales; no se ha importado nada. ${userMessage(error)}`);
        return;
      }
      let safetyName: string | null = null;
      if (before.books.length > 0 || before.sagas.length > 0) {
        const at = now();
        safetyName = safetyBackupFileName(at);
        download(safetyName, serializeBackup(before, at));
      }

      try {
        await backup.replaceData(incoming);
      } catch (error) {
        backupMessage('error', `No se pudo importar la copia. Tus datos anteriores siguen intactos. ${userMessage(error)}`);
        return;
      }
      await refresh();
      backupMessage(
        'ok',
        `Copia importada: ${incomingCount}.${safetyName ? ` Tus datos anteriores se descargaron en «${safetyName}».` : ''}`,
      );
    });
  }

  /** Apartado «Copia de seguridad», si la app tiene con qué exportar e importar. */
  function backupSection(): HTMLElement | null {
    const { backup, download, pickFile } = deps;
    if (!backup || !download || !pickFile) return null;
    const busy = state.backupBusy;
    return h(
      'section',
      { class: 'panel backup', 'aria-labelledby': 'backup-title' },
      h('h2', { id: 'backup-title' }, 'Copia de seguridad'),
      h(
        'p',
        { class: 'hint' },
        'La copia guarda en un fichero todos los libros, lecturas y sagas de este dispositivo. ' +
          'Importar una copia reemplaza los datos actuales; antes se descarga un respaldo de ellos.',
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'primary', disabled: busy, onclick: () => void exportBackup(backup, download) }, 'Exportar copia'),
        h('button', { type: 'button', disabled: busy, onclick: () => void importBackup(backup, download, pickFile) }, 'Importar copia'),
      ),
      backupStatus,
      backupAlert,
    );
  }

  function render(): void {
    // Lo que se estaba editando puede haber desaparecido (por ejemplo, borrado en otra pestaña).
    if (state.editingBook && !state.books.some((b) => b.id === state.editingBook?.id)) state.editingBook = null;
    if (state.editingSaga && !state.sagas.some((s) => s.id === state.editingSaga?.id)) state.editingSaga = null;
    if (state.adding && !state.sagas.some((s) => s.id === state.adding?.sagaId)) state.adding = null;
    for (const id of state.historyOpen) if (!state.books.some((b) => b.id === id)) state.historyOpen.delete(id);
    const edit = state.readingEdit;
    if (edit) {
      const book = state.books.find((b) => b.id === edit.bookId);
      if (!book || (edit.readingId !== null && !book.readings.some((r) => r.id === edit.readingId))) state.readingEdit = null;
    }

    globalAlert.replaceChildren();
    if (state.loadError) {
      globalAlert.append(
        `${state.loadError} `,
        h('button', { type: 'button', onclick: () => void refresh() }, 'Reintentar'),
      );
    }
    const banner = updateBanner();
    // Sin datos cargados no se muestran listas: "Todavía no hay libros" sería falso.
    if (!state.loaded) root.replaceChildren(...present(banner, globalAlert));
    else root.replaceChildren(...present(banner, globalAlert, booksSection(), sagasSection(), backupSection()));
  }

  /** Franja de versión nueva, si la hay. */
  function updateBanner(): HTMLElement | null {
    const apply = state.update;
    if (!apply) return null;
    const button = h('button', { type: 'button', class: 'primary' }, 'Actualizar');
    button.addEventListener('click', () => {
      button.disabled = true;
      apply();
    });
    return h('div', { class: 'update-banner', role: 'status' }, h('span', {}, 'Hay una versión nueva.'), button);
  }

  await refresh();
  return {
    refresh,
    notifyUpdate(apply) {
      state.update = apply;
      render();
    },
  };
}
