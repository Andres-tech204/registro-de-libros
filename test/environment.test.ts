import { existsSync, readFileSync } from 'node:fs';
import semver from 'semver';
import { describe, expect, it } from 'vitest';

interface LockEntry {
  version?: string;
  optional?: boolean;
  engines?: { node?: string };
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { engines: { node: string } };
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, LockEntry> };

/** Dependencias instaladas (no opcionales) que declaran versión de Node. */
const constrained = Object.entries(lock.packages).flatMap(([path, entry]) => {
  const range = entry.engines?.node;
  if (path === '' || entry.optional || !range) return [];
  return [{ name: path.replace(/^.*node_modules\//, ''), range }];
});

describe('entorno de Node', () => {
  it('la versión mínima admitida por engines.node cumple los engines de todas las dependencias', () => {
    const min = semver.minVersion(pkg.engines.node);
    if (!min) throw new Error(`engines.node inválido: ${pkg.engines.node}`);
    const incompatible = constrained
      .filter(({ range }) => !semver.satisfies(min, range))
      .map(({ name, range }) => `${name} (${range})`);
    expect(incompatible, `Node ${min.version} no cumple`).toEqual([]);
  });

  it('.nvmrc fija una versión de Node que cumple engines.node', () => {
    expect(existsSync('.nvmrc'), 'falta .nvmrc').toBe(true);
    const pinned = semver.coerce(readFileSync('.nvmrc', 'utf8').trim());
    if (!pinned) throw new Error('.nvmrc no contiene una versión');
    expect(semver.satisfies(pinned, pkg.engines.node)).toBe(true);
  });
});
