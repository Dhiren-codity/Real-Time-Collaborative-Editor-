import { Router } from 'express';
import { DocumentStore } from '../services/documentStore';

export const createDocumentsRouter = (store: DocumentStore): Router => {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(store.list());
  });

  router.post('/', (req, res) => {
    const title = String(req.body?.title ?? 'Untitled Document').trim();
    if (!title) {
      return res.status(400).json({ message: 'Title cannot be empty' });
    }

    const document = store.create(title);
    return res.status(201).json(document);
  });

  router.get('/:id', (req, res) => {
    const doc = store.get(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: 'Document not found' });
    }
    return res.json(doc);
  });

  router.patch('/:id', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      return res.status(400).json({ message: 'Title cannot be empty' });
    }
    try {
      const doc = store.rename(req.params.id, title);
      return res.json(doc);
    } catch {
      return res.status(404).json({ message: 'Document not found' });
    }
  });

  return router;
};

