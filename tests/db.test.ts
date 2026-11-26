import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { openDb, saveReview, getReview, listReviews, upsertCommits, getCommits, upsertEvents, getEvents, upsertFocusLogs, getFocusLogs } from '../src/core/db';
import type Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dir: string; let db: Database.Database;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'wr-')); db = openDb(join(dir, 'test.db')); });
afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

describe('db', () => {
  it('applies migrations idempotently', () => {
    const rows = db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[];
    expect(rows.map(r => r.version)).toContain(1);
    openDb(join(dir, 'test.db')).close(); // re-open, no duplicate
    const rows2 = db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[];
    expect(rows2.length).toBe(1);
  });
  it('round-trips commits, events, focus logs', () => {
    upsertCommits(db, [{ hash: 'abc', message: 'fix', author: 'a', repo: 'r', committedAt: '2026-11-20T10:00:00Z' }]);
    upsertEvents(db, [{ uid: 'u1', title: 'Standup', start: '2026-11-20T09:00:00Z', end: '2026-11-20T09:30:00Z', source: 'cal.ics' }]);
    upsertFocusLogs(db, [{ start: '2026-11-20T10:00:00Z', end: '2026-11-20T11:30:00Z', durationMinutes: 90, task: 'deep work', source: 'log.md' }]);
    expect(getCommits(db, '2026-11-16', '2026-11-23')).toHaveLength(1);
    expect(getEvents(db, '2026-11-16', '2026-11-23')).toHaveLength(1);
    expect(getFocusLogs(db, '2026-11-16', '2026-11-23')).toHaveLength(1);
  });
  it('saves and updates a review', () => {
    const r = saveReview(db, { weekStart: '2026-11-16', weekEnd: '2026-11-22', markdown: '# draft', status: 'draft', createdAt: '', updatedAt: '' });
    expect(r.id).toBeDefined();
    const r2 = saveReview(db, { ...r, markdown: '# final', status: 'final' });
    expect(r2.id).toBe(r.id);
    expect(getReview(db, '2026-11-16')?.markdown).toBe('# final');
    expect(listReviews(db)).toHaveLength(1);
  });
});

describe('openDb parent directory handling', () => {
  it('creates missing parent directories', () => {
    const nested = join(dir, 'a', 'b', 'c', 'nested.db');
    const nestedDb = openDb(nested);
    nestedDb.close();
    expect(require('node:fs').existsSync(nested)).toBe(true);
  });
  it('throws a friendly error when the path is not a file', () => {
    // a directory exists at the db path
    const dirAsDb = join(dir, 'adir');
    require('node:fs').mkdirSync(dirAsDb);
    expect(() => openDb(dirAsDb)).toThrow(/Cannot open database at/);
  });
});
