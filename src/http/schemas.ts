import * as z from 'zod';

z.config(z.locales.es());

const requiredText = (field: string) =>
  z
    .string({ error: `${field} es obligatorio y debe ser texto` })
    .trim()
    .min(1, { error: `${field} no puede estar vacío`, abort: true });

const LETTER = /\p{L}/u;
const DIGIT = /\p{Nd}/u;
/** Título o nombre: admite cifras y signos, pero necesita al menos una letra. */
export const titleText = (field: string) =>
  requiredText(field).refine((text) => LETTER.test(text), { error: `${field} debe contener al menos una letra` });
/** Nombre de persona (autor): al menos una letra y ninguna cifra; admite signos como . , ' -. */
export const personText = (field: string) =>
  requiredText(field)
    .refine((text) => !DIGIT.test(text), { error: `${field} no puede contener cifras`, abort: true })
    .refine((text) => LETTER.test(text), { error: `${field} debe contener al menos una letra` });

export const year = z.int({ error: 'year debe ser un número entero' });
export const rating = z.int({ error: 'rating debe ser un número entero' }).min(1, { error: 'rating debe estar entre 1 y 10' }).max(10, { error: 'rating debe estar entre 1 y 10' });
export const standalone = z.boolean({ error: 'standalone debe ser true o false' });
export const sagaId = z.string({ error: 'sagaId debe ser texto' }).min(1, { error: 'sagaId no puede estar vacío' });
export const order = z.number({ error: 'order debe ser un número' }).positive({ error: 'order debe ser mayor que 0' });
const managedBySagaEndpoints = (field: string) =>
  z.never({ error: `${field} no se puede cambiar aquí: usa PUT o DELETE /books/{id}/saga` }).optional();

export const createBookSchema = z
  .strictObject({
    title: titleText('title'),
    author: personText('author'),
    year: year.nullable().optional(),
    standalone: standalone.optional(),
    sagaId: sagaId.nullable().optional(),
    order: order.nullable().optional(),
  })
  .refine((b) => (b.sagaId == null) === (b.order == null), {
    error: 'sagaId y order deben enviarse juntos',
    path: ['order'],
  });

export const updateBookSchema = z.strictObject({
  title: titleText('title').optional(),
  author: personText('author').optional(),
  year: year.nullable().optional(),
  standalone: standalone.optional(),
  sagaId: managedBySagaEndpoints('sagaId'),
  order: managedBySagaEndpoints('order'),
});

export const assignSagaSchema = z.strictObject({
  sagaId,
  order: z.number({ error: 'order es obligatorio y debe ser un número' }).positive({ error: 'order debe ser mayor que 0' }),
});

export const REVIEW_MAX_LENGTH = 10000;

export const date = (field: string) =>
  z.iso.date({ error: `${field} debe ser una fecha real con formato AAAA-MM-DD` });
/** Reseña recortada; en blanco se guarda como null. */
export const review = z
  .string({ error: 'review debe ser texto' })
  .trim()
  .max(REVIEW_MAX_LENGTH, { error: `review no puede superar ${REVIEW_MAX_LENGTH} caracteres` })
  .transform((text) => (text === '' ? null : text));

const readingFields = {
  startedAt: date('startedAt').nullable().optional(),
  finishedAt: date('finishedAt').nullable().optional(),
  rating: rating.nullable().optional(),
  review: review.nullable().optional(),
};

export const createReadingSchema = z
  .strictObject({
    ...readingFields,
    finished: z.boolean({ error: 'finished debe ser true o false' }).optional(),
  })
  .refine((r) => !(r.finished === false && r.finishedAt != null), {
    error: 'Una lectura con finishedAt está terminada: finished no puede ser false',
    path: ['finished'],
  });

export const updateReadingSchema = z.strictObject({
  ...readingFields,
  finished: z
    .literal(true, { error: 'finished solo admite true: una lectura terminada no se puede reabrir' })
    .optional(),
});

export const createSagaSchema = z.strictObject({
  name: titleText('name'),
  author: personText('author'),
});

export const updateSagaSchema = z.strictObject({
  name: titleText('name').optional(),
  author: personText('author').optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;
export type AssignSagaInput = z.infer<typeof assignSagaSchema>;
export type CreateReadingInput = z.infer<typeof createReadingSchema>;
export type UpdateReadingInput = z.infer<typeof updateReadingSchema>;
export type CreateSagaInput = z.infer<typeof createSagaSchema>;
export type UpdateSagaInput = z.infer<typeof updateSagaSchema>;
