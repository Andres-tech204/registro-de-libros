// Empaqueta la página web (web/) en dist/web. Uso: node scripts/build-web.mjs [--watch]
// En producción genera además el service worker (sw.js) con la lista de ficheros y su versión.
// En --watch (npm run dev) no se registra el service worker y sw.js se da de baja a sí mismo.
import { createHash } from 'node:crypto';
import { watch as watchFiles } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');
const outdir = process.env.WEB_OUTDIR ?? 'dist/web';
/** Carpeta de origen (los tests usan una copia junto a web/ para probar cambios). */
const srcdir = process.env.WEB_SRCDIR ?? 'web';
const STATIC_FILES = ['index.html', 'styles.css', 'manifest.webmanifest'];

/** sw.js de autodesactivación: borra las cachés de la app y se da de baja. */
const SW_OFF = `// Desarrollo: sin service worker. Borra las copias guardadas y se da de baja.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mis-libros-')).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  );
});
`;

async function copyStatic() {
  await mkdir(outdir, { recursive: true });
  await Promise.all(STATIC_FILES.map((file) => cp(`${srcdir}/${file}`, `${outdir}/${file}`)));
  await cp(`${srcdir}/icons`, `${outdir}/icons`, { recursive: true });
}

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: [`${srcdir}/src/main.ts`],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: `${outdir}/app.js`,
  // Mapa de código solo en desarrollo: la versión publicada no incluye el código fuente.
  sourcemap: watch,
  minify: !watch,
  logLevel: watch ? 'info' : 'warning',
  define: { __PWA_ENABLED__: String(!watch) },
};

/** Ficheros que la app guarda para funcionar sin conexión, relativos a su carpeta. */
async function assetList() {
  const icons = (await readdir(`${outdir}/icons`)).sort().map((name) => `icons/${name}`);
  return ['index.html', 'app.js', 'styles.css', 'manifest.webmanifest', ...icons];
}

async function buildServiceWorker() {
  const files = await assetList();
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update('\0').update(await readFile(`${outdir}/${file}`));
  const version = hash.digest('hex').slice(0, 16);
  await build({
    entryPoints: [`${srcdir}/src/sw.ts`],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    outfile: `${outdir}/sw.js`,
    minify: true,
    logLevel: 'warning',
    banner: { js: `// Mis libros y sagas: versión ${version}` },
    define: { __ASSETS__: JSON.stringify(['./', ...files]), __VERSION__: JSON.stringify(version) },
  });
}

await rm(outdir, { recursive: true, force: true });
await copyStatic();

if (watch) {
  await writeFile(`${outdir}/sw.js`, SW_OFF);
  const ctx = await context(options);
  await ctx.watch();
  watchFiles(srcdir, (_event, file) => {
    if (file && STATIC_FILES.includes(file)) copyStatic().catch((error) => console.error(error));
  });
  console.log('Vigilando web/ para recompilar la página…');
} else {
  await build(options);
  await buildServiceWorker();
}
