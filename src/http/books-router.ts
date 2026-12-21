import { Router } from 'express';
import type { BookService } from '../domain/book-service.js';
import { assignSagaSchema, createBookSchema, updateBookSchema } from './schemas.js';

export function booksRouter(books: BookService): Router {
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

  return router;
}
