import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { DomainError, type ErrorDetail } from '../domain/errors.js';

interface ErrorBody {
  error: { code: string; message: string; details?: ErrorDetail[] };
}

function body(code: string, message: string, details?: ErrorDetail[]): ErrorBody {
  return { error: details ? { code, message, details } : { code, message } };
}

export function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ field: key, message: 'Campo no reconocido' }));
    }
    const field = issue.path.length > 0 ? issue.path.join('.') : '(cuerpo)';
    return [{ field, message: issue.message }];
  });
}

function hasHttpStatus(err: unknown): err is { status: number; type?: string } {
  return typeof err === 'object' && err !== null && typeof (err as { status?: unknown }).status === 'number';
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json(body('NOT_FOUND', `Ruta no encontrada: ${req.method} ${req.path}`));
};

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof DomainError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  if (err instanceof ZodError) {
    const details = zodDetails(err);
    const summary = details.map((d) => `${d.field}: ${d.message}`).join('; ');
    res.status(400).json(body('VALIDATION_ERROR', `Datos inválidos (${summary})`, details));
    return;
  }
  // Errores del parser JSON de Express (cuerpo mal formado, demasiado grande...).
  if (hasHttpStatus(err) && err.status >= 400 && err.status < 500) {
    if (err.type === 'entity.parse.failed') {
      res.status(400).json(body('INVALID_JSON', 'El cuerpo de la petición no es JSON válido'));
    } else {
      res.status(err.status).json(body('BAD_REQUEST', 'Petición no válida'));
    }
    return;
  }
  console.error(err);
  res.status(500).json(body('INTERNAL_ERROR', 'Error interno del servidor'));
};
