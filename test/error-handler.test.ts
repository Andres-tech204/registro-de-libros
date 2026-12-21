import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { ConflictError, NotFoundError, ValidationError } from '../src/domain/errors.js';
import { errorHandler } from '../src/http/error-handler.js';
import { setup } from './helpers.js';

function appThrowing(error: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('middleware de errores', () => {
  it('traduce ValidationError a 400 con details', async () => {
    const res = await request(appThrowing(new ValidationError('mal', [{ field: 'x', message: 'y' }]))).get('/boom');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'mal', details: [{ field: 'x', message: 'y' }] } });
  });

  it('traduce NotFoundError a 404', async () => {
    const res = await request(appThrowing(new NotFoundError('no está'))).get('/boom');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'no está' } });
  });

  it('traduce ConflictError a 409 conservando su código', async () => {
    const res = await request(appThrowing(new ConflictError('ORDER_TAKEN', 'ocupado'))).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'ORDER_TAKEN', message: 'ocupado' } });
  });

  it('traduce ZodError a 400 VALIDATION_ERROR identificando los campos', async () => {
    const result = z.strictObject({ title: z.string() }).safeParse({ extra: 1 });
    const res = await request(appThrowing(result.error)).get('/boom');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['extra', 'title']);
  });

  it('responde 400 INVALID_JSON a un cuerpo JSON mal formado', async () => {
    const { http } = setup();
    const res = await http().post('/books').set('Content-Type', 'application/json').send('{"title": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('responde 500 sin filtrar detalles a errores desconocidos', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(appThrowing(new Error('secreto interno'))).get('/boom');
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } });
    expect(JSON.stringify(res.body)).not.toContain('secreto');
  });
});
