import type { Book, Reading, Saga } from '../../../src/client/library-client.js';
import type { H } from './dom.js';
import { detailsOf, fieldMessage, labeledMessages, userMessage } from './errors.js';

/** Lectura que se registra al crear un libro. */
export type InitialReading =
  | { kind: 'none' }
  | { kind: 'start'; startedAt: string | null }
  | { kind: 'read'; finishedAt: string | null; rating: number | null; review: string | null };

export interface BookFormValues {
  title: string;
  author: string;
  year: number | null;
  standalone: boolean;
  /** Solo al crear: "Por leer", "Empezar a leer" o "Ya lo leí". */
  initial: InitialReading;
}

export interface ReadingFormValues {
  startedAt: string | null;
  finishedAt: string | null;
  rating: number | null;
  review: string | null;
}

export interface SagaFormValues {
  name: string;
  author: string;
}

export interface FormHandle<T> {
  element: HTMLFormElement;
  reset(): void;
  /** Muestra un error de la operación junto a los campos afectados, sin perder lo escrito. */
  showError(error: unknown): void;
  readonly values: () => T;
}

interface FormParts {
  h: H;
  form: HTMLFormElement;
  alert: HTMLElement;
  errors: Map<string, HTMLElement>;
}

function setupForm(h: H, label: string): FormParts {
  const alert = h('div', { class: 'alert', role: 'alert' });
  const form = h('form', { novalidate: true, 'aria-label': label });
  return { h, form, alert, errors: new Map() };
}

function field(
  parts: FormParts,
  name: string,
  text: string,
  input: HTMLElement,
  required = false,
  note?: HTMLElement,
): HTMLElement {
  const { h } = parts;
  const error = h('span', { class: 'field-error' });
  parts.errors.set(name, error);
  return h(
    'div',
    { class: 'field' },
    h('label', {}, h('span', { class: required ? 'required' : undefined }, text), input),
    note,
    error,
  );
}

const ratingInput = (h: H, value: number | null = null) =>
  h('input', { type: 'number', name: 'rating', min: '1', max: '10', step: '1', inputmode: 'numeric', value: value ?? '' });
const reviewInput = (h: H, value: string | null = null) =>
  h('textarea', { name: 'review', rows: '3', maxlength: '10000', value: value ?? '' });
const dateInput = (h: H, name: string, value: string | null = null) => h('input', { type: 'date', name, value: value ?? '' });

/** Nota del formulario: vacía → null; fuera de 1–10 o con decimales → error para el campo. */
function readRating(input: HTMLInputElement): { value: number | null; error?: string } {
  if (input.value.trim() === '') return { value: null };
  const n = Number(input.value);
  if (!Number.isInteger(n) || n < 1 || n > 10) return { value: null, error: 'La nota debe ser un número entero del 1 al 10.' };
  return { value: n };
}

/** Nodos presentes, sin los campos que no aplican (null). */
export const present = (...nodes: (Node | null)[]): Node[] => nodes.filter((n): n is Node => n !== null);

const textOrNull = (value: string) => (value.trim() === '' ? null : value.trim());
const dateOrNull = (value: string) => (value === '' ? null : value);

function clearErrors(parts: FormParts): void {
  parts.alert.textContent = '';
  for (const el of parts.errors.values()) el.textContent = '';
}

function showErrorIn(parts: FormParts, error: unknown): void {
  const details = detailsOf(error);
  const unmatched = details.filter((d) => {
    const el = parts.errors.get(d.field);
    if (el) el.textContent = fieldMessage(d.field, d.message);
    return !el;
  });
  if (details.length === 0) parts.alert.textContent = userMessage(error);
  else if (unmatched.length === 0) parts.alert.textContent = 'Revisa los campos marcados.';
  else if (unmatched.length === details.length) parts.alert.textContent = labeledMessages(unmatched);
  else parts.alert.textContent = `Revisa los campos marcados. ${labeledMessages(unmatched)}`;
}

function buttons(
  h: H,
  submitLabel: string,
  onCancel?: () => void,
): { row: HTMLElement; submit: HTMLButtonElement } {
  const submit = h('button', { type: 'submit', class: 'primary' }, submitLabel);
  const cancel = onCancel ? h('button', { type: 'button', onclick: onCancel }, 'Cancelar') : null;
  return { row: h('div', { class: 'actions' }, submit, cancel), submit };
}

async function submitWith<T>(submit: HTMLButtonElement, parts: FormParts, values: T, onSubmit: (v: T) => Promise<void>) {
  submit.disabled = true;
  try {
    await onSubmit(values);
  } catch (error) {
    showErrorIn(parts, error);
  } finally {
    submit.disabled = false;
  }
}

export interface BookFormOptions {
  h: H;
  label: string;
  submitLabel: string;
  book?: Book;
  /** Al crear: ofrece registrar a la vez la lectura inicial. `today` rellena las fechas. */
  initialReading?: { today: () => string };
  onSubmit(values: BookFormValues): Promise<void>;
  onCancel?: () => void;
}

const INITIAL_OPTIONS: [InitialReading['kind'], string][] = [
  ['none', 'Por leer'],
  ['start', 'Empezar a leer'],
  ['read', 'Ya lo leí'],
];

/** Formulario de libro, para crear o editar. El estado y la nota se gestionan con las lecturas. */
export function bookForm(options: BookFormOptions): FormHandle<BookFormValues> {
  const { h, book } = options;
  const parts = setupForm(h, options.label);
  const title = h('input', { type: 'text', name: 'title', autocomplete: 'off', value: book?.title ?? '' });
  const author = h('input', { type: 'text', name: 'author', autocomplete: 'off', value: book?.author ?? '' });
  const year = h('input', { type: 'number', name: 'year', step: '1', inputmode: 'numeric', value: book?.year ?? '' });
  const standalone = h('input', { type: 'checkbox', name: 'standalone', checked: book?.standalone ?? false });
  const standaloneError = h('span', { class: 'field-error' });
  parts.errors.set('standalone', standaloneError);

  // Lectura inicial (solo al crear): los campos de cada opción se muestran solo con esa opción.
  const initial = options.initialReading;
  const kind = h(
    'select',
    { name: 'initial', value: 'none' },
    ...INITIAL_OPTIONS.map(([value, text]) => h('option', { value }, text)),
  );
  const startedAt = dateInput(h, 'startedAt');
  const finishedAt = dateInput(h, 'finishedAt');
  const rating = ratingInput(h);
  const review = reviewInput(h);
  const startFields = h('div', { class: 'subfields' }, field(parts, 'startedAt', 'Fecha de inicio', startedAt));
  const readFields = h(
    'div',
    { class: 'subfields' },
    field(parts, 'finishedAt', 'Fecha de fin', finishedAt, false, h('span', { class: 'hint muted' }, 'Déjala vacía si no recuerdas cuándo.')),
    field(parts, 'rating', 'Nota (1 a 10)', rating),
    field(parts, 'review', 'Reseña', review),
  );
  function syncInitial(): void {
    startFields.hidden = kind.value !== 'start';
    readFields.hidden = kind.value !== 'read';
    if (kind.value === 'start' && startedAt.value === '' && initial) startedAt.value = initial.today();
  }
  kind.addEventListener('change', syncInitial);
  syncInitial();

  const { row, submit } = buttons(h, options.submitLabel, options.onCancel);
  parts.form.append(
    ...present(
      parts.alert,
      field(parts, 'title', 'Título', title, true),
      field(parts, 'author', 'Autor', author, true),
      field(parts, 'year', 'Año', year),
      h('div', { class: 'field' }, h('label', { class: 'inline' }, standalone, 'Independiente (no pertenece a ninguna saga)'), standaloneError),
      initial ? field(parts, 'initial', 'Lectura', kind) : null,
      initial ? startFields : null,
      initial ? readFields : null,
      row,
    ),
  );

  function initialValue(): InitialReading {
    if (!initial || kind.value === 'none') return { kind: 'none' };
    if (kind.value === 'start') return { kind: 'start', startedAt: dateOrNull(startedAt.value) };
    return {
      kind: 'read',
      finishedAt: dateOrNull(finishedAt.value),
      rating: readRating(rating).value,
      review: textOrNull(review.value),
    };
  }

  const values = (): BookFormValues => ({
    title: title.value.trim(),
    author: author.value.trim(),
    year: year.value === '' ? null : Number(year.value),
    standalone: standalone.checked,
    initial: initialValue(),
  });

  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(parts);
    const v = values();
    let missing = false;
    if (!v.title) {
      parts.errors.get('title')?.replaceChildren('El título es obligatorio.');
      missing = true;
    }
    if (!v.author) {
      parts.errors.get('author')?.replaceChildren('El autor es obligatorio.');
      missing = true;
    }
    // La nota se comprueba antes de crear el libro, para no dejarlo a medias.
    const ratingError = v.initial.kind === 'read' ? readRating(rating).error : undefined;
    if (ratingError) {
      parts.errors.get('rating')?.replaceChildren(ratingError);
      missing = true;
    }
    if (missing) {
      parts.alert.textContent = 'Revisa los campos marcados.';
      return;
    }
    void submitWith(submit, parts, v, options.onSubmit);
  });

  return {
    element: parts.form,
    values,
    showError: (error) => showErrorIn(parts, error),
    reset() {
      parts.form.reset();
      kind.value = 'none';
      syncInitial();
      clearErrors(parts);
    },
  };
}

export type ReadingFormMode = 'start' | 'finish' | 'past' | 'edit';

export interface ReadingFormOptions {
  h: H;
  label: string;
  submitLabel: string;
  mode: ReadingFormMode;
  /** Lectura que se termina o corrige. */
  reading?: Reading;
  today: () => string;
  onSubmit(values: ReadingFormValues): Promise<void>;
  onCancel(): void;
}

/**
 * Formulario de una lectura: empezar (fecha de inicio), terminar (fin, nota y reseña),
 * registrar una lectura anterior (fechas opcionales, nota y reseña) o corregir una existente.
 * Nota y reseña solo aparecen para lecturas terminadas.
 */
export function readingForm(options: ReadingFormOptions): FormHandle<ReadingFormValues> {
  const { h, mode, reading } = options;
  const parts = setupForm(h, options.label);
  const finished = mode === 'finish' || mode === 'past' || (mode === 'edit' && reading?.finished === true);
  const showStart = mode !== 'finish';
  const startDefault = mode === 'start' ? options.today() : (reading?.startedAt ?? null);
  const finishDefault = mode === 'finish' ? options.today() : (reading?.finishedAt ?? null);

  const startedAt = dateInput(h, 'startedAt', startDefault);
  const finishedAt = dateInput(h, 'finishedAt', finishDefault);
  const rating = ratingInput(h, reading?.rating ?? null);
  const review = reviewInput(h, reading?.review ?? null);
  const { row, submit } = buttons(h, options.submitLabel, options.onCancel);
  const emptyDateHint = h('span', { class: 'hint muted' }, 'Déjala vacía si no recuerdas cuándo.');
  parts.form.append(
    ...present(
      parts.alert,
      showStart ? field(parts, 'startedAt', 'Fecha de inicio', startedAt) : null,
      finished ? field(parts, 'finishedAt', 'Fecha de fin', finishedAt, false, emptyDateHint) : null,
      finished ? field(parts, 'rating', 'Nota (1 a 10)', rating) : null,
      finished ? field(parts, 'review', 'Reseña', review) : null,
      row,
    ),
  );

  const values = (): ReadingFormValues => ({
    startedAt: showStart ? dateOrNull(startedAt.value) : (reading?.startedAt ?? null),
    finishedAt: finished ? dateOrNull(finishedAt.value) : null,
    rating: finished ? readRating(rating).value : null,
    review: finished ? textOrNull(review.value) : null,
  });

  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(parts);
    const ratingError = finished ? readRating(rating).error : undefined;
    if (ratingError) {
      parts.errors.get('rating')?.replaceChildren(ratingError);
      parts.alert.textContent = 'Revisa los campos marcados.';
      return;
    }
    void submitWith(submit, parts, values(), options.onSubmit);
  });

  return {
    element: parts.form,
    values,
    showError: (error) => showErrorIn(parts, error),
    reset() {
      parts.form.reset();
      clearErrors(parts);
    },
  };
}

export interface SagaFormOptions {
  h: H;
  label: string;
  submitLabel: string;
  saga?: Saga;
  onSubmit(values: SagaFormValues): Promise<void>;
  onCancel?: () => void;
}

/** Formulario de saga, para crear o editar. */
export function sagaForm(options: SagaFormOptions): FormHandle<SagaFormValues> {
  const { h, saga } = options;
  const parts = setupForm(h, options.label);
  const name = h('input', { type: 'text', name: 'name', autocomplete: 'off', value: saga?.name ?? '' });
  const author = h('input', { type: 'text', name: 'author', autocomplete: 'off', value: saga?.author ?? '' });
  const { row, submit } = buttons(h, options.submitLabel, options.onCancel);
  parts.form.append(parts.alert, field(parts, 'name', 'Nombre', name, true), field(parts, 'author', 'Autor', author, true), row);

  const values = (): SagaFormValues => ({ name: name.value.trim(), author: author.value.trim() });

  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(parts);
    const v = values();
    if (!v.name) parts.errors.get('name')?.replaceChildren('El nombre es obligatorio.');
    if (!v.author) parts.errors.get('author')?.replaceChildren('El autor es obligatorio.');
    if (!v.name || !v.author) {
      parts.alert.textContent = 'Revisa los campos marcados.';
      return;
    }
    void submitWith(submit, parts, v, options.onSubmit);
  });

  return {
    element: parts.form,
    values,
    showError: (error) => showErrorIn(parts, error),
    reset() {
      parts.form.reset();
      clearErrors(parts);
    },
  };
}
