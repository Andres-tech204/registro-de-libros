import { ZodError } from 'zod';
import { DomainError } from '../domain/errors.js';
import { validationErrorFromZod } from '../http/zod-errors.js';
import { ClientError } from './library-client.js';

/** Traduce los errores del dominio y de validación igual que lo hace la API. */
export function toClientError(error: unknown): ClientError {
  if (error instanceof ClientError) return error;
  const domain = error instanceof ZodError ? validationErrorFromZod(error) : error;
  if (domain instanceof DomainError) return new ClientError(domain.code, domain.message, domain.details);
  return new ClientError('UNKNOWN_ERROR', 'Ha ocurrido un error inesperado.');
}
