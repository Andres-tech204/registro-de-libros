import { Router } from 'express';
import type { BookService } from '../domain/book-service.js';
import type { ReadingService } from '../domain/reading-service.js';
import {
  assignSagaSchema,
  createBookSchema,
  createReadingSchema,
  updateBookSchema,
  updateReadingSchema,
} from './schemas.js';

export function booksRouter(books: BookService, readings: ReadingService): Router {
  const router = Router();

  router.post('/', (req, res) => {
    res.status(201).json(books.create(createBookSchema.parse(req.body)));
  });

  router.get('/', (_req, res) => {
    res.json(books.list());
  });

  router.get('/:id', (req, res) => {
    res.json(books.get(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    const changes = updateBookSchema.parse(req.body);
    res.json(books.update(req.params.id, changes));
  });

  router.delete('/:id', (req, res) => {
    books.delete(req.params.id);
    res.status(204).end();
  });

  router.put('/:id/saga', (req, res) => {
    const { sagaId, order } = assignSagaSchema.parse(req.body);
    res.json(books.assignToSaga(req.params.id, sagaId, order));
  });

  router.delete('/:id/saga', (req, res) => {
    res.json(books.removeFromSaga(req.params.id));
  });

  // Las operaciones de lecturas responden con el libro completo (estado y nota recalculados).
  // Sin cuerpo equivale a `{}`: todos los campos de una lectura son opcionales.
  router.post('/:id/readings', (req, res) => {
    const input = createReadingSchema.parse(req.body ?? {});
    res.status(201).json(readings.add(req.params.id, input));
  });

  router.patch('/:id/readings/:readingId', (req, res) => {
    const changes = updateReadingSchema.parse(req.body ?? {});
    res.json(readings.update(req.params.id, req.params.readingId, changes));
  });

  router.delete('/:id/readings/:readingId', (req, res) => {
    res.json(readings.remove(req.params.id, req.params.readingId));
  });

  return router;
}
