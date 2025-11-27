import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { LeveldbPersistence } from 'y-leveldb';
import { setupWSConnection } from 'y-websocket/bin/utils';
import { config } from './config';
import { DocumentStore } from './services/documentStore';
import { createDocumentsRouter } from './routes/documents';
import { createUsersRouter } from './routes/users';

const app = express();
const allowList = (process.env.CORS_ALLOWLIST ?? '*')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions =
  allowList.length === 0 || allowList.includes('*')
    ? { origin: true, credentials: true }
    : { origin: allowList, credentials: true };

app.use(cors(corsOptions));
app.use(express.json());

const documentStore = new DocumentStore();
const persistence = new LeveldbPersistence(path.join(config.storageRoot, 'yjs'));

persistence.on('synced', (documentName: unknown) => {
  if (typeof documentName === 'string') {
    documentStore.touch(documentName);
  }
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/docs', createDocumentsRouter(documentStore));
app.use('/api/users', createUsersRouter());
app.use('/uploads', express.static(path.join(config.storageRoot, 'uploads')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: config.wsPath });

wss.on('connection', (ws, req) => {
  try {
    const url = new URL(req.url ?? '', `http://${req.headers.host}`);
    const docId = url.searchParams.get('docId') ?? url.pathname.replace(config.wsPath, '').slice(1);
    if (!docId) {
      ws.close(1008, 'Missing document identifier');
      return;
    }

    const doc = documentStore.get(docId);
    if (!doc) {
      ws.close(1008, 'Document does not exist');
      return;
    }

    setupWSConnection(ws, req, {
      docName: doc.id,
      persistence,
      gc: false,
    });
  } catch {
    ws.close(1011, 'Unable to parse connection request');
  }
});

server.listen(config.port, config.host, () => {
  console.log(`API listening on http://${config.host}:${config.port}`);
});

