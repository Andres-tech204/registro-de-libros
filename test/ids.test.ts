import { describe, expect, it } from 'vitest';
import { newId } from '../src/domain/ids.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  it('usa crypto.randomUUID cuando existe', () => {
    const id = newId({ randomUUID: () => 'id-fijo', getRandomValues: (a: Uint8Array<ArrayBuffer>) => a });
    expect(id).toBe('id-fijo');
  });

  it('sin randomUUID (HTTP en la red local) genera un UUID v4 con getRandomValues', () => {
    const source = { getRandomValues: (a: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(a) };
    const ids = new Set(Array.from({ length: 200 }, () => newId(source)));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });

  it('con bytes fijos fija versión y variante', () => {
    const source = { getRandomValues: (a: Uint8Array<ArrayBuffer>) => a.fill(0xff) };
    expect(newId(source)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });
});
