import { Router } from 'express';
import type { SagaService } from '../domain/saga-service.js';
import { createSagaSchema, updateSagaSchema } from './schemas.js';

export function sagasRouter(sagas: SagaService): Router {
  const router = Router();

  router.post('/', (req, res) => {
    res.status(201).json(sagas.create(createSagaSchema.parse(req.body)));
  });

  router.get('/', (_req, res) => {
    res.json(sagas.list());
  });

  router.get('/:id', (req, res) => {
    res.json(sagas.get(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    res.json(sagas.update(req.params.id, updateSagaSchema.parse(req.body)));
  });

  router.delete('/:id', (req, res) => {
    sagas.delete(req.params.id);
    res.status(204).end();
  });

  router.get('/:id/books', (req, res) => {
    res.json(sagas.listBooks(req.params.id));
  });

  return router;
}
