import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

describe('createApp', () => {
  it('responde 404 con el formato de error para rutas desconocidas', async () => {
    const { http } = setup();
    const res = await http().get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('cada app tiene su propio almacén', async () => {
    const a = setup();
    const b = setup();
    await a.createBook();
    expect((await b.http().get('/books')).body).toEqual([]);
  });
});
