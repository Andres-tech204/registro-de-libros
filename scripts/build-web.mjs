// Empaqueta la página web (web/) en dist/web. Uso: node scripts/build-web.mjs [--watch]
import { watch as watchFiles } from 'node:fs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');
const outdir = 'dist/web';
const STATIC_FILES = ['index.html', 'styles.css'];

async function copyStatic() {
  await mkdir(outdir, { recursive: true });
  await Promise.all(STATIC_FILES.map((file) => cp(`web/${file}`, `${outdir}/${file}`)));
}

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['web/src/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: `${outdir}/app.js`,
  sourcemap: true,
  minify: !watch,
  logLevel: watch ? 'info' : 'warning',
};

await rm(outdir, { recursive: true, force: true });
await copyStatic();

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  watchFiles('web', (_event, file) => {
    if (file && STATIC_FILES.includes(file)) copyStatic().catch((error) => console.error(error));
  });
  console.log('Vigilando web/ para recompilar la página…');
} else {
  await build(options);
}
