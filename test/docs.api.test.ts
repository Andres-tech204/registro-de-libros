import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

describe('GET /openapi.json', () => {
  it('devuelve el documento OpenAPI 3.1 como JSON', async () => {
    const { http } = setup();
    const res = await http().get('/openapi.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body.openapi).toMatch(/^3\.1/);
    expect(res.body.servers).toEqual([{ url: '/' }]);
  });

  it('no documenta sus propias rutas de documentación', async () => {
    const { http } = setup();
    const paths = Object.keys((await http().get('/openapi.json')).body.paths);
    expect(paths.filter((p) => p.startsWith('/docs') || p.startsWith('/openapi'))).toEqual([]);
  });

  it('toda operación documentada existe en el servidor', async () => {
    const { http } = setup();
    const doc = (await http().get('/openapi.json')).body as { paths: Record<string, Record<string, unknown>> };
    for (const [path, ops] of Object.entries(doc.paths)) {
      for (const method of Object.keys(ops)) {
        const url = path.replaceAll(/\{\w+\}/g, 'id-inexistente');
        const res = await http()[method as 'get'](url).send({});
        expect(res.body?.error?.message ?? '', `${method.toUpperCase()} ${path}`).not.toMatch(/Ruta no encontrada/);
      }
    }
  });

  it('las rutas desconocidas siguen respondiendo 404 con el formato de error', async () => {
    const { http } = setup();
    const res = await http().get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /docs', () => {
  it('redirige /docs a /docs/ y sirve la página de Swagger UI', async () => {
    const { http } = setup();
    const redirect = await http().get('/docs');
    expect([200, 301, 302]).toContain(redirect.status);
    const res = await http().get('/docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toContain('swagger-ui');
  });

  it('carga /openapi.json', async () => {
    const { http } = setup();
    const init = await http().get('/docs/swagger-ui-init.js');
    expect(init.status).toBe(200);
    expect(init.text).toContain('/openapi.json');
  });

  it('sirve todos sus recursos desde el propio servidor', async () => {
    const { http } = setup();
    const html = (await http().get('/docs/')).text;
    const urls = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(urls.length).toBeGreaterThanOrEqual(3);
    for (const url of urls) {
      expect(url, url).not.toMatch(/^(https?:)?\/\//);
      const res = await http().get(new URL(url, 'http://local/docs/').pathname);
      expect(res.status, url).toBe(200);
    }
  });
});
