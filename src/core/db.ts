// SQLite storage layer with versioned migrations.
import * as fs from 'node:fs';
import * as path from 'node:path';
import Database from 'better-sqlite3';
import type { Review, Commit, CalendarEvent, FocusLog } from './types';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS commits (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          hash TEXT NOT NULL,
          message TEXT NOT NULL,
          author TEXT NOT NULL,
          repo TEXT NOT NULL,
          committed_at TEXT NOT NULL,
          UNIQUE(hash, repo)
        );
        CREATE TABLE IF NOT EXISTS calendar_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          uid TEXT NOT NULL,
          title TEXT NOT NULL,
          start TEXT NOT NULL,
          end TEXT NOT NULL,
          location TEXT,
          source TEXT NOT NULL,
          UNIQUE(uid, source)
        );
        CREATE TABLE IF NOT EXISTS focus_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          start TEXT NOT NULL,
          end TEXT NOT NULL,
          duration_minutes INTEGER NOT NULL,
          task TEXT NOT NULL,
          source TEXT NOT NULL,
          UNIQUE(start, end, task, source)
        );
        CREATE TABLE IF NOT EXISTS reviews (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          week_start TEXT NOT NULL UNIQUE,
          week_end TEXT NOT NULL,
          markdown TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'draft',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TEXT NOT NULL
        );
      `);
    },
  },
];

export function openDb(dbPath: string): Database.Database {
  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  } catch (err) {
    throw new Error(`Cannot create database directory for "${dbPath}": ${(err as Error).message}`);
  }
  let db: Database.Database;
  try {
    db = new Database(dbPath);
  } catch (err) {
    throw new Error(`Cannot open database at "${dbPath}": ${(err as Error).message}`);
  }
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

export function migrate(db: Database.Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`);
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((r) => r.version)
  );
  const insert = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
  for (const m of migrations.sort((a, b) => a.version - b.version)) {
    if (applied.has(m.version)) continue;
    const run = db.transaction(() => {
      m.up(db);
      insert.run(m.version, m.name, new Date().toISOString());
    });
    run();
  }
}

// ---- typed helpers ----

export function upsertCommits(db: Database.Database, commits: Commit[]): void {
  const stmt = db.prepare(`INSERT OR REPLACE INTO commits (hash, message, author, repo, committed_at)
    VALUES (@hash, @message, @author, @repo, @committedAt)`);
  const tx = db.transaction((rows: Commit[]) => {
    for (const c of rows) stmt.run(c);
  });
  tx(commits);
}

export function upsertEvents(db: Database.Database, events: CalendarEvent[]): void {
  const stmt = db.prepare(`INSERT OR REPLACE INTO calendar_events (uid, title, start, end, location, source)
    VALUES (@uid, @title, @start, @end, @location, @source)`);
  const tx = db.transaction((rows: CalendarEvent[]) => {
    for (const e of rows) stmt.run({ ...e, location: e.location ?? null });
  });
  tx(events);
}

export function upsertFocusLogs(db: Database.Database, logs: FocusLog[]): void {
  const stmt = db.prepare(`INSERT OR REPLACE INTO focus_logs (start, end, duration_minutes, task, source)
    VALUES (@start, @end, @durationMinutes, @task, @source)`);
  const tx = db.transaction((rows: FocusLog[]) => {
    for (const l of rows) stmt.run(l);
  });
  tx(logs);
}

export function getCommits(db: Database.Database, weekStart: string, weekEnd: string): Commit[] {
  return db.prepare(`SELECT hash, message, author, repo, committed_at AS committedAt FROM commits
    WHERE committed_at >= ? AND committed_at < ? ORDER BY committed_at DESC`)
    .all(weekStart, weekEnd) as Commit[];
}

export function getEvents(db: Database.Database, weekStart: string, weekEnd: string): CalendarEvent[] {
  return db.prepare(`SELECT uid, title, start, end, location, source FROM calendar_events
    WHERE start >= ? AND start < ? ORDER BY start ASC`)
    .all(weekStart, weekEnd) as CalendarEvent[];
}

export function getFocusLogs(db: Database.Database, weekStart: string, weekEnd: string): FocusLog[] {
  return db.prepare(`SELECT start, end, duration_minutes AS durationMinutes, task, source FROM focus_logs
    WHERE start >= ? AND start < ? ORDER BY start ASC`)
    .all(weekStart, weekEnd) as FocusLog[];
}

export function saveReview(db: Database.Database, review: Review): Review {
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM reviews WHERE week_start = ?').get(review.weekStart) as { id: number } | undefined;
  if (existing) {
    db.prepare(`UPDATE reviews SET week_end = ?, markdown = ?, status = ?, updated_at = ? WHERE id = ?`)
      .run(review.weekEnd, review.markdown, review.status, now, existing.id);
    return { ...review, id: existing.id, updatedAt: now };
  }
  const info = db.prepare(`INSERT INTO reviews (week_start, week_end, markdown, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(review.weekStart, review.weekEnd, review.markdown, review.status, now, now);
  return { ...review, id: Number(info.lastInsertRowid), createdAt: now, updatedAt: now };
}

export function getReview(db: Database.Database, weekStart: string): Review | undefined {
  const row = db.prepare(`SELECT id, week_start AS weekStart, week_end AS weekEnd, markdown, status,
    created_at AS createdAt, updated_at AS updatedAt FROM reviews WHERE week_start = ?`).get(weekStart) as Review | undefined;
  return row;
}

export function listReviews(db: Database.Database): Review[] {
  return db.prepare(`SELECT id, week_start AS weekStart, week_end AS weekEnd, markdown, status,
    created_at AS createdAt, updated_at AS updatedAt FROM reviews ORDER BY week_start DESC`).all() as Review[];
}
