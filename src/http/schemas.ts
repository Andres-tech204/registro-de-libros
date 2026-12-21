import * as z from 'zod';
import { STATUSES } from '../domain/types.js';

z.config(z.locales.es());

const requiredText = (field: string) =>
  z
    .string({ error: `${field} es obligatorio y debe ser texto` })
    .trim()
    .min(1, { error: `${field} no puede estar vacío` });

const year = z.int({ error: 'year debe ser un número entero' });
const status = z.enum(STATUSES, { error: `status debe ser uno de: ${STATUSES.join(', ')}` });
const rating = z.int({ error: 'rating debe ser un número entero' }).min(1, { error: 'rating debe estar entre 1 y 10' }).max(10, { error: 'rating debe estar entre 1 y 10' });
const standalone = z.boolean({ error: 'standalone debe ser true o false' });
const sagaId = z.string({ error: 'sagaId debe ser texto' }).min(1, { error: 'sagaId no puede estar vacío' });
const order = z.number({ error: 'order debe ser un número' }).positive({ error: 'order debe ser mayor que 0' });
const managedBySagaEndpoints = (field: string) =>
  z.never({ error: `${field} no se puede cambiar aquí: usa PUT o DELETE /books/{id}/saga` }).optional();

export const createBookSchema = z
  .strictObject({
    title: requiredText('title'),
    author: requiredText('author'),
    year: year.nullable().optional(),
    status: status.optional(),
    rating: rating.nullable().optional(),
    standalone: standalone.optional(),
    sagaId: sagaId.nullable().optional(),
    order: order.nullable().optional(),
  })
  .refine((b) => (b.sagaId == null) === (b.order == null), {
    error: 'sagaId y order deben enviarse juntos',
    path: ['order'],
  });

export const updateBookSchema = z.strictObject({
  title: requiredText('title').optional(),
  author: requiredText('author').optional(),
  year: year.nullable().optional(),
  status: status.optional(),
  rating: rating.nullable().optional(),
  standalone: standalone.optional(),
  sagaId: managedBySagaEndpoints('sagaId'),
  order: managedBySagaEndpoints('order'),
});

export const assignSagaSchema = z.strictObject({
  sagaId,
  order: z.number({ error: 'order es obligatorio y debe ser un número' }).positive({ error: 'order debe ser mayor que 0' }),
});

export const createSagaSchema = z.strictObject({
  name: requiredText('name'),
  author: requiredText('author'),
});

export const updateSagaSchema = z.strictObject({
  name: requiredText('name').optional(),
  author: requiredText('author').optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;
export type AssignSagaInput = z.infer<typeof assignSagaSchema>;
export type CreateSagaInput = z.infer<typeof createSagaSchema>;
export type UpdateSagaInput = z.infer<typeof updateSagaSchema>;
