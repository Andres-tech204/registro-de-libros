import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const build = (outdir: string, srcdir = 'web') =>
  execFileSync(process.execPath, ['scripts/build-web.mjs'], { env: { ...process.env, WEB_OUTDIR: outdir, WEB_SRCDIR: srcdir }, stdio: 'pipe' });

/** Lista de ficheros y versión que la compilación metió en sw.js. */
function swInfo(sw: string): { assets: string[]; version: string } {
  const assets = JSON.parse(sw.match(/\[("\.\/"[^\]]*)\]/)?.[0] ?? '[]') as string[];
  const version = sw.match(/^\/\/ Mis libros y sagas: versión ([0-9a-f]{16})/)?.[1] ?? '';
  return { assets, version };
}

/** Ancho y alto de un PNG, leídos de su cabecera. */
const pngSize = (png: Buffer) => `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;

let tmp: string;
beforeAll(async () => {
  tmp = await mkdtemp(join('dist', 'pwa-test-'));
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe('manifiesto e iconos', () => {
  it('Manifiesto válido: campos del requisito, rutas relativas e iconos con su tamaño', async () => {
    const { http } = setup();
    const html = (await http().get('/')).text;
    expect(html).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    expect(html).toContain('<meta name="theme-color" content="#2f6f4e" />');
    const res = await http().get('/manifest.webmanifest');
    expect(res.status).toBe(200);
    const manifest = JSON.parse(res.text);
    expect(manifest).toMatchObject({
      name: 'Mis libros y sagas',
      short_name: 'Mis libros',
      lang: 'es',
      display: 'standalone',
      start_url: './',
      scope: './',
    });
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
      expect(icon.src).not.toMatch(/^\/|:\/\//);
      const file = await http().get(`/${icon.src}`).buffer(true);
      expect(file.status, icon.src).toBe(200);
      if (icon.type === 'image/png') expect(pngSize(file.body as Buffer), icon.src).toBe(icon.sizes);
    }
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });
});

describe('service worker compilado', () => {
  it('contiene la lista de ficheros de la app y una versión', async () => {
    const sw = await readFile('dist/web/sw.js', 'utf8');
    const { assets, version } = swInfo(sw);
    expect(assets).toEqual(
      expect.arrayContaining(['./', 'index.html', 'app.js', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png']),
    );
    expect(assets).not.toContain('app.js.map');
    expect(version).toMatch(/^[0-9a-f]{16}$/);
  });

  it('Sin cambios: dos compilaciones dan el mismo sw.js; un cambio en styles.css cambia la versión', async () => {
    build(join(tmp, 'a'));
    build(join(tmp, 'b'));
    const a = await readFile(join(tmp, 'a', 'sw.js'), 'utf8');
    expect(await readFile(join(tmp, 'b', 'sw.js'), 'utf8')).toBe(a);

    // Copia de web/ junto a la original, para que sus imports relativos a src/ sigan valiendo.
    const copy = `web-pwa-test-${process.pid}`;
    try {
      await cp('web', copy, { recursive: true });
      await writeFile(join(copy, 'styles.css'), `${await readFile('web/styles.css', 'utf8')}\n/* cambio */\n`);
      build(join(tmp, 'c'), copy);
    } finally {
      await rm(copy, { recursive: true, force: true });
    }
    const changed = swInfo(await readFile(join(tmp, 'c', 'sw.js'), 'utf8'));
    expect(changed.version).not.toBe(swInfo(a).version);
  }, 60_000);

  it('en npm run dev (--watch) sw.js se da de baja a sí mismo', async () => {
    const off = await readFile('scripts/build-web.mjs', 'utf8');
    expect(off).toContain('self.registration.unregister()');
  });
});

describe('qué se publica', () => {
  it('la compilación de producción contiene solo la página, sin mapas de código fuente', async () => {
    const files = (await readdir('dist/web', { recursive: true })).map((f) => f.replaceAll('\\', '/')).sort();
    expect(files).toEqual([
      'app.js',
      'icons',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/icon-maskable-512.png',
      'icons/icon.svg',
      'index.html',
      'manifest.webmanifest',
      'styles.css',
      'sw.js',
    ]);
    expect(await readFile('dist/web/app.js', 'utf8')).not.toContain('sourceMappingURL');
  });
});

describe('publicable en una subcarpeta', () => {
  it('Sin rutas absolutas en index.html, manifiesto y sw.js', async () => {
    const html = await readFile('dist/web/index.html', 'utf8');
    const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(ref).not.toMatch(/^\/|:\/\//);
    const manifest = JSON.parse(await readFile('dist/web/manifest.webmanifest', 'utf8'));
    for (const ref of [manifest.start_url, manifest.scope, ...manifest.icons.map((i: { src: string }) => i.src)]) {
      expect(ref).not.toMatch(/^\/|:\/\//);
    }
    for (const ref of swInfo(await readFile('dist/web/sw.js', 'utf8')).assets) expect(ref).not.toMatch(/^\/|:\/\//);
    const app = await readFile('dist/web/app.js', 'utf8');
    expect(app).toContain('"./sw.js"');
  });

  it('Servida en una subcarpeta: todos sus recursos responden 200', async () => {
    const server = express();
    server.use('/repo', express.static('dist/web'));
    const http = request(server);
    const page = await http.get('/repo/');
    expect(page.status).toBe(200);
    const { assets } = swInfo(await readFile('dist/web/sw.js', 'utf8'));
    for (const asset of [...assets, 'sw.js']) {
      expect((await http.get(new URL(asset, 'http://x/repo/').pathname)).status, asset).toBe(200);
    }
  });
});
