import { describe, expect, it } from 'vitest';
import { createBookSchema, updateBookSchema } from '../src/http/schemas.js';

const valid = { title: 'Dune', author: 'Frank Herbert' };
const fieldsOf = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; code: string; keys?: string[] }[] } }) =>
  (r.error?.issues ?? []).flatMap((i) => (i.code === 'unrecognized_keys' ? (i.keys ?? []) : [i.path.join('.')]));

describe('createBookSchema', () => {
  it('acepta título y autor, recortando espacios', () => {
    expect(createBookSchema.parse({ title: '  Dune ', author: 'Frank Herbert' }).title).toBe('Dune');
  });

  it.each([{}, { title: '' }, { title: '   ' }, { title: 3 }])('rechaza título inválido %j', (title) => {
    const r = createBookSchema.safeParse({ author: 'A', ...title });
    expect(r.success).toBe(false);
    expect(fieldsOf(r)).toContain('title');
  });

  it.each([{}, { author: '' }])('rechaza autor inválido %j', (author) => {
    expect(fieldsOf(createBookSchema.safeParse({ title: 'T', ...author }))).toContain('author');
  });

  it('rechaza un estado desconocido', () => {
    expect(fieldsOf(createBookSchema.safeParse({ ...valid, status: 'abandonado' }))).toContain('status');
  });

  it.each([11, 0, 7.5, '8'])('rechaza rating %j', (rating) => {
    expect(fieldsOf(createBookSchema.safeParse({ ...valid, status: 'leido', rating }))).toContain('rating');
  });

  it.each([1, 10])('acepta rating %j', (rating) => {
    expect(createBookSchema.safeParse({ ...valid, status: 'leido', rating }).success).toBe(true);
  });

  it.each(['mil novecientos', 1965.5])('rechaza year %j', (year) => {
    expect(fieldsOf(createBookSchema.safeParse({ ...valid, year }))).toContain('year');
  });

  it('rechaza standalone no booleano', () => {
    expect(fieldsOf(createBookSchema.safeParse({ ...valid, standalone: 'si' }))).toContain('standalone');
  });

  it('rechaza campos no reconocidos (nota en lugar de rating)', () => {
    expect(fieldsOf(createBookSchema.safeParse({ ...valid, nota: 8 }))).toContain('nota');
  });

  it('exige sagaId y order juntos', () => {
    expect(createBookSchema.safeParse({ ...valid, sagaId: 's1' }).success).toBe(false);
    expect(createBookSchema.safeParse({ ...valid, order: 1 }).success).toBe(false);
    expect(createBookSchema.safeParse({ ...valid, sagaId: 's1', order: 1 }).success).toBe(true);
  });

  it.each([0, -1, '1'])('rechaza order %j al crear', (order) => {
    expect(createBookSchema.safeParse({ ...valid, sagaId: 's1', order }).success).toBe(false);
  });
});

describe('updateBookSchema', () => {
  it('acepta un cuerpo parcial y null en campos opcionales', () => {
    expect(updateBookSchema.parse({ year: null, rating: null })).toEqual({ year: null, rating: null });
  });

  it.each([{ title: '' }, { title: null }, { author: null }])('no permite vaciar título o autor %j', (body) => {
    expect(updateBookSchema.safeParse(body).success).toBe(false);
  });

  it.each([{ sagaId: 's1' }, { order: 1 }, { sagaId: null }])('rechaza cambiar saga u orden %j', (body) => {
    const r = updateBookSchema.safeParse(body);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain('/books/{id}/saga');
  });
});
