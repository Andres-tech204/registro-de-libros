import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** La interfaz solo accede a los datos a través del LibraryClient que recibe. */
const FORBIDDEN = /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );
}

describe('aislamiento de la interfaz', () => {
  const uiFiles = files('web/src/ui');

  it('hay ficheros de interfaz que comprobar', () => {
    expect(uiFiles.length).toBeGreaterThan(0);
  });

  it.each(uiFiles)('%s no usa fetch, XMLHttpRequest ni almacenamiento del navegador', (file) => {
    const code = readFileSync(file, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(code).not.toMatch(FORBIDDEN);
  });

  it.each(uiFiles)('%s no importa implementaciones concretas del cliente', (file) => {
    const imports = [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    for (const path of imports) expect(path).not.toMatch(/http-client|memory-client|local-client|indexeddb-storage/);
  });
});

describe('punto único de elección del cliente', () => {
  it('solo web/src/main.ts elige la implementación del cliente', () => {
    const users = files('web/src').filter((file) => /HttpLibraryClient|MemoryLibraryClient/.test(readFileSync(file, 'utf8')));
    expect(users.map((f) => f.replaceAll('\\', '/'))).toEqual(['web/src/main.ts']);
  });
});
