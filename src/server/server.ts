// Local API server wrapping the core. No external deps (node:http).
import * as http from 'node:http';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb, upsertCommits, upsertEvents, upsertFocusLogs, getCommits, getEvents, getFocusLogs, saveReview, getReview, listReviews } from '../core/db';
import { fetchGitCommits } from '../core/adapters/git';
import { fetchCalendarEvents } from '../core/adapters/calendar';
import { fetchFocusLogs } from '../core/adapters/focus';
import { generateReview } from '../core/review';
import { computeTrend } from '../core/trend';
import { weekWindow, currentWeekStart, addWeeks, toISODate, startOfWeek } from './week';
import { loadConfig, type AppConfig } from './config';
import type { Review } from '../core/types';

export interface ServerOptions {
  configPath?: string;
  port?: number;
  host?: string;
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(text);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 5_000_000) reject(new Error('body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function ingestWeek(config: AppConfig, weekStartISO: string) {
  const win = weekWindow(weekStartISO);
  const db = openDb(path.resolve(process.cwd(), config.dbPath));
  try {
    const [commitsArr, eventsArr, focusArr] = await Promise.all([
      Promise.all(config.gitRepos.map((r) => fetchGitCommits({ repoPath: path.resolve(process.cwd(), r.path), since: win.since, until: win.until, repoName: r.name }).catch(() => []))),
      fetchCalendarEvents({ files: config.calendarFiles.map((f) => path.resolve(process.cwd(), f)), since: win.since, until: win.until }).catch(() => []),
      fetchFocusLogs({ files: config.focusFiles.map((f) => path.resolve(process.cwd(), f)), since: win.since, until: win.until }).catch(() => []),
    ]);
    const commits = commitsArr.flat();
    upsertCommits(db, commits);
    upsertEvents(db, eventsArr);
    upsertFocusLogs(db, focusArr);
    return { win, commits, events: eventsArr, focusLogs: focusArr };
  } finally {
    db.close();
  }
}

export function createServer(opts: ServerOptions = {}): http.Server {
  const config = loadConfig(opts.configPath);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const p = url.pathname;
      const method = req.method ?? 'GET';

      if (p === '/api/config' && method === 'GET') {
        return json(res, 200, { ...config, dbPath: undefined });
      }

      if (p === '/api/week' && method === 'GET') {
        const weekStart = url.searchParams.get('weekStart') ?? currentWeekStart();
        const win = weekWindow(weekStart);
        const db = openDb(path.resolve(process.cwd(), config.dbPath));
        try {
          const commits = getCommits(db, win.since, win.until);
          const events = getEvents(db, win.since, win.until);
          const focusLogs = getFocusLogs(db, win.since, win.until);
          const review = getReview(db, win.weekStart);
          const draft = generateReview(commits, events, focusLogs, win.weekStart, win.weekEnd);
          return json(res, 200, {
            weekStart: win.weekStart,
            weekEnd: win.weekEnd,
            stats: draft.stats,
            commits: draft.commits,
            events: draft.events,
            focusLogs: draft.focusLogs,
            markdown: review?.markdown ?? draft.markdown,
            savedReview: review ?? null,
            generatedMarkdown: draft.markdown,
          });
        } finally {
          db.close();
        }
      }

      if (p === '/api/week/generate' && method === 'POST') {
        const body = await readBody(req);
        const { weekStart } = JSON.parse(body || '{}');
        const ws = weekStart ?? currentWeekStart();
        const { win, commits, events, focusLogs } = await ingestWeek(config, ws);
        const draft = generateReview(commits, events, focusLogs, win.weekStart, win.weekEnd);
        const db = openDb(path.resolve(process.cwd(), config.dbPath));
        try {
          const review = saveReview(db, { weekStart: win.weekStart, weekEnd: win.weekEnd, markdown: draft.markdown, status: 'draft', createdAt: '', updatedAt: '' });
          return json(res, 200, {
            weekStart: win.weekStart,
            weekEnd: win.weekEnd,
            stats: draft.stats,
            commits: draft.commits,
            events: draft.events,
            focusLogs: draft.focusLogs,
            markdown: review.markdown,
            savedReview: review,
            generatedMarkdown: draft.markdown,
          });
        } finally {
          db.close();
        }
      }

      if (p === '/api/review' && method === 'POST') {
        const body = await readBody(req);
        const { weekStart, markdown, status } = JSON.parse(body || '{}');
        if (!weekStart) return json(res, 400, { error: 'weekStart required' });
        const win = weekWindow(weekStart);
        const db = openDb(path.resolve(process.cwd(), config.dbPath));
        try {
          const existing = getReview(db, win.weekStart);
          const review = saveReview(db, {
            weekStart: win.weekStart,
            weekEnd: win.weekEnd,
            markdown: typeof markdown === 'string' ? markdown : (existing?.markdown ?? ''),
            status: status === 'final' ? 'final' : 'draft',
            createdAt: existing?.createdAt ?? '',
            updatedAt: '',
          });
          return json(res, 200, { savedReview: review });
        } finally {
          db.close();
        }
      }

      if (p === '/api/trend' && method === 'GET') {
        const weeks = Math.min(12, Math.max(2, parseInt(url.searchParams.get('weeks') ?? '6', 10) || 6));
        const anchor = url.searchParams.get('weekStart') ?? currentWeekStart();
        const anchorStart = new Date(anchor + 'T00:00:00');
        const db = openDb(path.resolve(process.cwd(), config.dbPath));
        try {
          const statsSeries = [];
          for (let i = weeks - 1; i >= 0; i--) {
            const ws = toISODate(addWeeks(startOfWeek(anchorStart), -i));
            const win = weekWindow(ws);
            const commits = getCommits(db, win.since, win.until);
            const events = getEvents(db, win.since, win.until);
            const focusLogs = getFocusLogs(db, win.since, win.until);
            const draft = generateReview(commits, events, focusLogs, win.weekStart, win.weekEnd);
            statsSeries.push(draft.stats);
          }
          const series = computeTrend(statsSeries);
          return json(res, 200, { series });
        } finally {
          db.close();
        }
      }

      if (p === '/api/reviews' && method === 'GET') {
        const db = openDb(path.resolve(process.cwd(), config.dbPath));
        try {
          return json(res, 200, { reviews: listReviews(db) });
        } finally {
          db.close();
        }
      }

      // Static files (production build)
      const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
      const rel = p === '/' ? '/index.html' : p;
      const filePath = path.join(dist, rel);
      if (filePath.startsWith(dist) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
        res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream' });
        return res.end(fs.readFileSync(filePath));
      }
      // SPA fallback
      const indexPath = path.join(dist, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(fs.readFileSync(indexPath));
      }
      return json(res, 404, { error: 'Not found' });
    } catch (err: any) {
      return json(res, 500, { error: String(err?.message ?? err) });
    }
  });

  return server;
}

export function startServer(opts: ServerOptions = {}): http.Server {
  const port = opts.port ?? Number(process.env.PORT ?? 4317);
  const host = opts.host ?? '127.0.0.1';
  const server = createServer(opts);
  server.listen(port, host, () => {
    console.log(`Weekly Review server running at http://${host}:${port}`);
  });
  return server;
}

// Run directly
if (process.argv[1] && process.argv[1].endsWith('server.ts')) {
  startServer();
}
