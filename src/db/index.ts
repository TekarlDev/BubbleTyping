import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

let dbInstance: AppDatabase | null = null;
let sqliteInstance: Database.Database | null = null;

function bootstrapSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_accounts (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      provider_account_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS oauth_provider_account_idx
      ON oauth_accounts(provider, provider_account_id);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scores (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      sub_mode TEXT NOT NULL,
      language TEXT NOT NULL,
      wpm REAL NOT NULL,
      raw_wpm REAL NOT NULL,
      accuracy REAL NOT NULL,
      consistency REAL NOT NULL,
      arcade_score INTEGER,
      arcade_wave INTEGER,
      duration_ms INTEGER NOT NULL,
      seed TEXT,
      is_daily INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS scores_user_client_idx
      ON scores(user_id, client_id)
      WHERE client_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS scores_leaderboard_idx
      ON scores(mode, sub_mode, language, created_at);

    CREATE TABLE IF NOT EXISTS shared_results (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      sub_mode TEXT NOT NULL,
      language TEXT NOT NULL,
      wpm REAL NOT NULL,
      raw_wpm REAL NOT NULL,
      accuracy REAL NOT NULL,
      consistency REAL NOT NULL,
      arcade_score INTEGER,
      arcade_wave INTEGER,
      seed TEXT,
      created_at INTEGER NOT NULL
    );
  `);
}

/**
 * Lazily initializes and returns the Drizzle SQLite database singleton.
 * Safe to import during `next build` without opening SQLite at module top-level.
 */
export function getDb(): AppDatabase {
  if (dbInstance) return dbInstance;

  const dbPath = process.env.DATABASE_PATH || "./data/bubbletyping.db";
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(/*turbopackIgnore: true*/ dbPath)), {
      recursive: true,
    });
  }

  const sqlite = new Database(dbPath);
  bootstrapSchema(sqlite);

  sqliteInstance = sqlite;
  dbInstance = drizzle(sqlite, { schema });
  return dbInstance;
}

export function getSqlite(): Database.Database {
  if (!sqliteInstance) {
    getDb();
  }
  return sqliteInstance!;
}
