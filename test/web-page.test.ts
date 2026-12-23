import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setup } from './helpers.js';

describe('página web en /', () => {
  it('sirve la página HTML en español con su título', async () => {
    const { http } = setup();
    const res = await http().get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toContain('<html lang="es">');
    expect(res.text).toContain('Mis libros y sagas');
    expect(res.text).toContain('name="viewport"');
  });

  it('todos sus scripts y estilos son locales y responden 200', async () => {
    const { http } = setup();
    const html = (await http().get('/')).text;
    const urls = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(urls.sort()).toEqual(['app.js', 'icons/icon-192.png', 'icons/icon.svg', 'manifest.webmanifest', 'styles.css']);
    for (const url of urls) {
      expect(url).not.toMatch(/^(https?:)?\/\//);
      expect((await http().get(`/${url}`)).status, url).toBe(200);
    }
  });

  it('no cambia la API, /docs ni /openapi.json', async () => {
    const { http } = setup();
    expect((await http().get('/books')).body).toEqual([]);
    expect((await http().get('/docs/')).text).toContain('swagger-ui');
    expect((await http().get('/openapi.json')).body.openapi).toMatch(/^3\.1/);
    expect((await http().get('/no-existe')).body.error.code).toBe('NOT_FOUND');
  });

  it('si la página no está compilada, / explica cómo compilarla y la API sigue funcionando', async () => {
    const app = createApp(undefined, { webRoot: 'carpeta-que-no-existe' });
    const res = await request(app).get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toContain('npm run build');
    expect((await request(app).get('/books')).status).toBe(200);
  });
});
