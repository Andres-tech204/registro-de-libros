import { describe, expect, it } from 'vitest';
import { sortReadings, summarize } from '../src/domain/readings.js';
import type { Reading } from '../src/domain/types.js';

let seq = 0;
function reading(fields: Partial<Reading> = {}): Reading {
  seq += 1;
  return { id: `r${seq}`, startedAt: null, finishedAt: null, finished: true, rating: null, review: null, ...fields };
}

describe('Orden del historial', () => {
  it('lectura antigua registrada después: la de 2026 primero', () => {
    const r2026 = reading({ finishedAt: '2026-11-20' });
    const r2024 = reading({ finishedAt: '2024-03-10' });
    // Las nuevas se insertan al principio antes de ordenar.
    expect(sortReadings([r2024, r2026]).map((r) => r.id)).toEqual([r2026.id, r2024.id]);
  });

  it('lectura en curso primero, sin fechas al final', () => {
    const undated = reading();
    const dated = reading({ finishedAt: '2025-01-05' });
    const open = reading({ finished: false, startedAt: '2026-12-22' });
    expect(sortReadings([undated, dated, open]).map((r) => r.id)).toEqual([open.id, dated.id, undated.id]);
  });

  it('la lectura en curso va primero aunque no tenga fecha', () => {
    const dated = reading({ finishedAt: '2026-12-01' });
    const open = reading({ finished: false });
    expect(sortReadings([dated, open])[0]).toBe(open);
  });

  it('usa la fecha de inicio si no hay fecha de fin', () => {
    const byStart = reading({ startedAt: '2025-06-01' });
    const byEnd = reading({ finishedAt: '2025-03-01' });
    expect(sortReadings([byEnd, byStart]).map((r) => r.id)).toEqual([byStart.id, byEnd.id]);
  });

  it('misma fecha: se conserva el orden de entrada (la registrada más tarde va delante)', () => {
    const first = reading({ finishedAt: '2025-01-05' });
    const later = reading({ finishedAt: '2025-01-05' });
    expect(sortReadings([later, first]).map((r) => r.id)).toEqual([later.id, first.id]);
    const u1 = reading();
    const u2 = reading();
    expect(sortReadings([u2, u1]).map((r) => r.id)).toEqual([u2.id, u1.id]);
  });

  it('no modifica el array recibido', () => {
    const list = [reading({ finishedAt: '2020-01-01' }), reading({ finishedAt: '2021-01-01' })];
    const copy = [...list];
    sortReadings(list);
    expect(list).toEqual(copy);
  });
});

describe('Estado del libro calculado a partir de sus lecturas', () => {
  it('sin lecturas: por leer y sin nota', () => {
    expect(summarize([])).toEqual({ status: 'por_leer', rating: null });
  });

  it('con una lectura en curso: leyendo', () => {
    expect(summarize([reading({ finished: false })]).status).toBe('leyendo');
  });

  it('con todas terminadas: leído', () => {
    expect(summarize([reading(), reading()]).status).toBe('leido');
  });
});

describe('Nota actual del libro', () => {
  it('la nota sube en la relectura', () => {
    const history = sortReadings([reading({ finishedAt: '2026-12-30', rating: 9 }), reading({ finishedAt: '2024-03-10', rating: 7 })]);
    expect(summarize(history)).toEqual({ status: 'leido', rating: 9 });
  });

  it('releyendo conserva la nota anterior', () => {
    const history = sortReadings([reading({ finished: false }), reading({ rating: 7 })]);
    expect(summarize(history)).toEqual({ status: 'leyendo', rating: 7 });
  });

  it('relectura terminada sin nota: se mantiene la anterior', () => {
    const history = sortReadings([reading({ finishedAt: '2026-12-30' }), reading({ finishedAt: '2024-03-10', rating: 7 })]);
    expect(summarize(history).rating).toBe(7);
  });

  it('ninguna lectura con nota: null', () => {
    expect(summarize([reading(), reading({ finished: false })]).rating).toBeNull();
  });
});
