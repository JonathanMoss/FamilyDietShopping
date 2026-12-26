import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import path from "path";
import * as schema from "./schema";
import { initializeDatabase } from "./init";

const globalForDb = globalThis as unknown as {
  __familyDietSqlite?: Database.Database;
  __familyDietDb?: BetterSQLite3Database<typeof schema>;
};

export function getDatabasePath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), "data", "family-diet.db");
}

function createConnection() {
  const dbPath = getDatabasePath();
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const sqlite = new Database(dbPath);
  initializeDatabase(sqlite);
  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}

export function getSqlite(): Database.Database {
  if (!globalForDb.__familyDietSqlite) {
    const conn = createConnection();
    globalForDb.__familyDietSqlite = conn.sqlite;
    globalForDb.__familyDietDb = conn.db;
  }
  return globalForDb.__familyDietSqlite;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (!globalForDb.__familyDietDb) {
    const conn = createConnection();
    globalForDb.__familyDietSqlite = conn.sqlite;
    globalForDb.__familyDietDb = conn.db;
  }
  return globalForDb.__familyDietDb;
}
