import { execFileSync } from 'node:child_process';

/** Compila la página web una vez antes de los tests, para poder servirla desde dist/web. */
export default function setup(): void {
  execFileSync(process.execPath, ['scripts/build-web.mjs'], { stdio: 'inherit' });
}
