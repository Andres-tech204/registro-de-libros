import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Código que también debe ejecutarse en el navegador (futura PWA). */
const BROWSER_SAFE = ['src/domain', 'src/store', 'src/client', 'src/http/schemas.ts', 'src/http/zod-errors.ts'];

function files(path: string): string[] {
  try {
    if (statSync(path).isFile()) return [path];
  } catch {
    return [];
  }
  return readdirSync(path).flatMap((name) => files(join(path, name)));
}

describe('código portable al navegador', () => {
  it('no importa módulos exclusivos de Node', () => {
    const offenders = BROWSER_SAFE.flatMap(files)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(/from\s+['"](node:[^'"]+|fs|path|crypto|os|http)['"]/g)].map((m) => `${f}: ${m[1]}`),
      );
    expect(offenders).toEqual([]);
  });
});
