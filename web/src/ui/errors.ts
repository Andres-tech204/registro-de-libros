import { STATUS_LABELS } from './format.js';

interface ErrorLike {
  code: string;
  message: string;
  details?: { field: string; message: string }[];
}

function isClientError(error: unknown): error is ErrorLike {
  return typeof error === 'object' && error !== null && typeof (error as ErrorLike).code === 'string';
}

export function errorCode(error: unknown): string | undefined {
  return isClientError(error) ? error.code : undefined;
}

/** Mensaje de un campo, sin el nombre técnico del campo y con los estados en lenguaje normal. */
export function fieldMessage(field: string, message: string): string {
  let text = message.startsWith(`${field} `) ? message.slice(field.length + 1) : message;
  for (const [status, label] of Object.entries(STATUS_LABELS)) text = text.replaceAll(`"${status}"`, `«${label}»`);
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** Nombre de cada campo en lenguaje normal, para los errores que no van junto a un campo. */
export const FIELD_LABELS: Record<string, string> = {
  title: 'Título',
  author: 'Autor',
  year: 'Año',
  standalone: 'Independiente',
  name: 'Nombre',
  sagaId: 'Saga',
  order: 'Orden',
  status: 'Estado',
  rating: 'Nota',
  review: 'Reseña',
  startedAt: 'Fecha de inicio',
  finishedAt: 'Fecha de fin',
  finished: 'Terminada',
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;
const isUnrecognized = (d: { field: string; message: string }) => d.message === `El campo «${d.field}» no se reconoce`;

/** Errores de campos que no se ven en el formulario, cada uno con el nombre de su campo. */
export function labeledMessages(details: { field: string; message: string }[]): string {
  const texts = details.map((d) =>
    isUnrecognized(d) ? `El campo «${fieldLabel(d.field)}» no se reconoce.` : `${fieldLabel(d.field)}: ${lowerFirst(fieldMessage(d.field, d.message))}`,
  );
  if (details.some(isUnrecognized)) texts.push('Recarga la página por si está desactualizada.');
  return texts.join(' ');
}

/** Mensaje para el usuario, sin códigos técnicos ni identificadores. */
export function userMessage(error: unknown): string {
  if (!isClientError(error)) return 'Ha ocurrido un error inesperado. Vuelve a intentarlo.';
  switch (error.code) {
    case 'NOT_FOUND':
      return 'Ese libro, saga o lectura ya no existe. La lista se ha actualizado.';
    case 'READING_IN_PROGRESS':
      return 'Este libro ya tiene una lectura en curso: termínala o bórrala antes de empezar otra.';
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON': {
      const details = error.details ?? [];
      if (details.length === 0) return 'Hay datos no válidos. Revísalos y vuelve a intentarlo.';
      return labeledMessages(details);
    }
    default:
      return fieldMessage('', error.message);
  }
}

export function detailsOf(error: unknown): { field: string; message: string }[] {
  return isClientError(error) ? (error.details ?? []) : [];
}
