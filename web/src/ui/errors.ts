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

/** Mensaje para el usuario, sin códigos técnicos ni identificadores. */
export function userMessage(error: unknown): string {
  if (!isClientError(error)) return 'Ha ocurrido un error inesperado. Vuelve a intentarlo.';
  switch (error.code) {
    case 'NOT_FOUND':
      return 'Ese libro o saga ya no existe. La lista se ha actualizado.';
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON': {
      const details = error.details ?? [];
      if (details.length === 0) return 'Hay datos no válidos. Revísalos y vuelve a intentarlo.';
      return details.map((d) => fieldMessage(d.field, d.message)).join(' ');
    }
    default:
      return fieldMessage('', error.message);
  }
}

export function detailsOf(error: unknown): { field: string; message: string }[] {
  return isClientError(error) ? (error.details ?? []) : [];
}
