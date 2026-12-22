import { describe, expect, it } from 'vitest';
import {
  createBookSchema,
  createReadingSchema,
  updateBookSchema,
  updateReadingSchema,
} from '../src/http/schemas.js';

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

  it.each([{ status: 'leido' }, { status: 'abandonado' }, { rating: 8 }, { rating: 11 }, { readings: [] }])(
    'rechaza estado, nota o lecturas en el libro %j',
    (body) => {
      const r = createBookSchema.safeParse({ ...valid, ...body });
      expect(r.success).toBe(false);
      expect(fieldsOf(r)).toEqual(Object.keys(body));
    },
  );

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
    expect(updateBookSchema.parse({ year: null, standalone: true })).toEqual({ year: null, standalone: true });
  });

  it.each([{ status: 'leyendo' }, { rating: null }, { readings: [] }])('rechaza estado, nota o lecturas %j', (body) => {
    expect(fieldsOf(updateBookSchema.safeParse(body))).toEqual(Object.keys(body));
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

describe('createReadingSchema', () => {
  it('todos los campos son opcionales', () => {
    expect(createReadingSchema.parse({})).toEqual({});
  });

  it('acepta una lectura terminada completa', () => {
    const body = { startedAt: '2024-02-01', finishedAt: '2024-03-10', finished: true, rating: 8, review: 'Muy buena' };
    expect(createReadingSchema.parse(body)).toEqual(body);
  });

  it.each(['2026-02-30', '22/12/2026', '2026-13-01', 20261222])('rechaza la fecha %j', (startedAt) => {
    expect(fieldsOf(createReadingSchema.safeParse({ startedAt }))).toContain('startedAt');
  });

  it('acepta el 29 de febrero de un año bisiesto', () => {
    expect(createReadingSchema.safeParse({ finishedAt: '2024-02-29' }).success).toBe(true);
  });

  it.each([0, 11, 7.5, '8'])('rechaza rating %j', (rating) => {
    expect(fieldsOf(createReadingSchema.safeParse({ finished: true, rating }))).toContain('rating');
  });

  it('recorta la reseña y la deja en null si está en blanco', () => {
    expect(createReadingSchema.parse({ review: '  Bien  ' }).review).toBe('Bien');
    expect(createReadingSchema.parse({ review: '   ' }).review).toBeNull();
  });

  it('limita la reseña a 10000 caracteres', () => {
    expect(createReadingSchema.safeParse({ review: 'a'.repeat(10000) }).success).toBe(true);
    expect(fieldsOf(createReadingSchema.safeParse({ review: 'a'.repeat(10001) }))).toContain('review');
  });

  it('rechaza finished false junto a finishedAt', () => {
    expect(fieldsOf(createReadingSchema.safeParse({ finished: false, finishedAt: '2026-01-01' }))).toContain('finished');
    expect(createReadingSchema.safeParse({ finished: false, finishedAt: null }).success).toBe(true);
  });

  it('rechaza campos no reconocidos', () => {
    expect(fieldsOf(createReadingSchema.safeParse({ nota: 8 }))).toContain('nota');
  });
});

describe('updateReadingSchema', () => {
  it('acepta null para vaciar campos', () => {
    expect(updateReadingSchema.parse({ finishedAt: null, rating: null, review: null })).toEqual({
      finishedAt: null,
      rating: null,
      review: null,
    });
  });

  it('finished solo admite true', () => {
    expect(updateReadingSchema.safeParse({ finished: true }).success).toBe(true);
    expect(fieldsOf(updateReadingSchema.safeParse({ finished: false }))).toContain('finished');
  });

  it('rechaza campos no reconocidos', () => {
    expect(fieldsOf(updateReadingSchema.safeParse({ id: 'x' }))).toContain('id');
  });
});
