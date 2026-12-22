import type { Book, Saga, Status } from '../../../src/client/library-client.js';
import type { H } from './dom.js';
import { detailsOf, fieldMessage, userMessage } from './errors.js';
import { STATUS_LABELS } from './format.js';

export interface BookFormValues {
  title: string;
  author: string;
  year: number | null;
  status: Status;
  rating: number | null;
  standalone: boolean;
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
  parts.alert.textContent =
    details.length > 0 && unmatched.length === 0 ? 'Revisa los campos marcados.' : userMessage(error);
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
  onSubmit(values: BookFormValues): Promise<void>;
  onCancel?: () => void;
}

/** Formulario de libro, para crear o editar. */
export function bookForm(options: BookFormOptions): FormHandle<BookFormValues> {
  const { h, book } = options;
  const parts = setupForm(h, options.label);
  const title = h('input', { type: 'text', name: 'title', autocomplete: 'off', value: book?.title ?? '' });
  const author = h('input', { type: 'text', name: 'author', autocomplete: 'off', value: book?.author ?? '' });
  const year = h('input', { type: 'number', name: 'year', step: '1', inputmode: 'numeric', value: book?.year ?? '' });
  const status = h(
    'select',
    { name: 'status', value: book?.status ?? 'por_leer' },
    ...(Object.entries(STATUS_LABELS) as [Status, string][]).map(([value, text]) => h('option', { value }, text)),
  );
  const rating = h('input', { type: 'number', name: 'rating', min: '1', max: '10', step: '1', value: book?.rating ?? '' });
  const standalone = h('input', { type: 'checkbox', name: 'standalone', checked: book?.standalone ?? false });

  const ratingNote = h('span', { class: 'hint', 'aria-live': 'polite' });
  /** Nota escrita antes de cambiar a un estado sin nota: se recupera si se vuelve a "Leído". */
  let keptRating = '';

  /** La nota solo se puede rellenar con estado "Leído"; avisa de lo que pasará con la que había. */
  function syncRating(): void {
    const read = status.value === 'leido';
    if (read) {
      if (rating.value === '' && keptRating !== '') rating.value = keptRating;
      keptRating = '';
    } else if (rating.value !== '') {
      keptRating = rating.value;
      rating.value = '';
    }
    rating.disabled = !read;
    const savedRating = book?.status === 'leido' ? book.rating : null;
    if (read || keptRating === '') ratingNote.textContent = '';
    else if (savedRating !== null) ratingNote.textContent = `Al guardar se borrará la nota (${savedRating}).`;
    else ratingNote.textContent = `La nota (${keptRating}) solo se guarda con el estado «Leído».`;
  }
  status.addEventListener('change', syncRating);
  syncRating();

  const { row, submit } = buttons(h, options.submitLabel, options.onCancel);
  const standaloneError = h('span', { class: 'field-error' });
  parts.errors.set('standalone', standaloneError);
  parts.form.append(
    parts.alert,
    field(parts, 'title', 'Título', title, true),
    field(parts, 'author', 'Autor', author, true),
    field(parts, 'year', 'Año', year),
    field(parts, 'status', 'Estado', status),
    field(parts, 'rating', 'Nota (1 a 10, solo si está leído)', rating, false, ratingNote),
    h('div', { class: 'field' }, h('label', { class: 'inline' }, standalone, 'Independiente (no pertenece a ninguna saga)'), standaloneError),
    row,
  );

  const values = (): BookFormValues => ({
    title: title.value.trim(),
    author: author.value.trim(),
    year: year.value === '' ? null : Number(year.value),
    status: status.value as Status,
    rating: status.value === 'leido' && rating.value !== '' ? Number(rating.value) : null,
    standalone: standalone.checked,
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
      keptRating = '';
      status.value = 'por_leer';
      syncRating();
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
