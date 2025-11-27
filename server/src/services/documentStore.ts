import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { config } from '../config';
import { DocumentRecord } from '../types';

type DocumentRow = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export class DocumentStore {
  private db: Database.Database;

  constructor(databasePath = config.sqlitePath) {
    if (!fs.existsSync(config.storageRoot)) {
      fs.mkdirSync(config.storageRoot, { recursive: true });
    }

    const directory = path.dirname(databasePath);
    if (!fs.existsSync(directory)) {
      fs.mkdirSync(directory, { recursive: true });
    }

    this.db = new Database(databasePath);
    this.bootstrap();
  }

  private bootstrap(): void {
    this.db
      .prepare(
        `CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      )
      .run();
  }

  public list(): DocumentRecord[] {
    const rows = this.db
      .prepare('SELECT id, title, created_at, updated_at FROM documents ORDER BY updated_at DESC')
      .all() as DocumentRow[];

    return rows.map((row) => this.mapRow(row));
  }

  public get(id: string): DocumentRecord | null {
    const row = this.db
      .prepare('SELECT id, title, created_at, updated_at FROM documents WHERE id = ?')
      .get(id) as DocumentRow | undefined;

    return row ? this.mapRow(row) : null;
  }

  public create(title: string): DocumentRecord {
    const id = randomUUID();
    const timestamp = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO documents (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run(id, title, timestamp, timestamp);

    return {
      id,
      title,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }

  public rename(id: string, title: string): DocumentRecord {
    const timestamp = new Date().toISOString();
    const result = this.db
      .prepare('UPDATE documents SET title = ?, updated_at = ? WHERE id = ?')
      .run(title, timestamp, id);

    if (result.changes === 0) {
      throw new Error('Document not found');
    }

    const updated = this.get(id);
    if (!updated) {
      throw new Error('Document not found after update');
    }
    return updated;
  }

  public touch(id: string): void {
    const timestamp = new Date().toISOString();
    this.db
      .prepare('UPDATE documents SET updated_at = ? WHERE id = ?')
      .run(timestamp, id);
  }

  private mapRow(row: DocumentRow): DocumentRecord {
    return {
      id: row.id,
      title: row.title,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

