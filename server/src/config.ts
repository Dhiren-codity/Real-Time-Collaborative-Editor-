import path from 'path';
import { config as loadEnv } from 'dotenv';

loadEnv();

const storageRoot =
  process.env.DATA_DIR ?? path.resolve(__dirname, '..', '..', 'storage');

export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 4000),
  wsPath: process.env.WS_PATH ?? '/collab',
  storageRoot,
  sqlitePath: process.env.SQLITE_PATH ?? path.join(storageRoot, 'documents.db'),
};

