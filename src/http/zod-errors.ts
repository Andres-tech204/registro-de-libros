import type { ZodError } from 'zod';
import { type ErrorDetail, ValidationError } from '../domain/errors.js';

/** Convierte los fallos de Zod en detalles por campo. */
export function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ field: key, message: `El campo «${key}» no se reconoce` }));
    }
    const field = issue.path.length > 0 ? issue.path.join('.') : '(cuerpo)';
    return [{ field, message: issue.message }];
  });
}

/** Error de validación equivalente a un fallo de Zod, con el mismo mensaje en la API y en los clientes. */
export function validationErrorFromZod(error: ZodError): ValidationError {
  const details = zodDetails(error);
  const summary = details.map((d) => `${d.field}: ${d.message}`).join('; ');
  return new ValidationError(`Datos inválidos (${summary})`, details);
}
