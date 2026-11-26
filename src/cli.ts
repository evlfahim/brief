#!/usr/bin/env node
// CLI entry point: `weekly-review generate` and `weekly-review open`.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { loadConfig } from './server/config';
import { ingestWeek } from './server/ingest';
import { generateReview } from './core/review';
import { openDb, saveReview } from './core/db';
import { currentWeekStart } from './server/week';
import { startServer } from './server/server';

interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): Args {
  const _: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { flags[key] = next; i++; }
      else flags[key] = true;
    } else _.push(a);
  }
  return { _, flags };
}

function usage(): never {
  console.error(`Usage:
  weekly-review generate [--week YYYY-MM-DD] [--config path] [--out file] [--no-save]
  weekly-review open [--port N] [--host H] [--config path] [--no-browser]
  weekly-review help`);
  process.exit(2);
}

async function cmdGenerate(args: Args): Promise<void> {
  const weekStart = (args.flags.week as string) ?? currentWeekStart();
  const configPath = args.flags.config as string | undefined;
  const out = args.flags.out as string | undefined;
  const noSave = args.flags['no-save'] === true;
  const config = loadConfig(configPath);
  const { win, commits, events, focusLogs } = await ingestWeek(config, weekStart);
  const draft = generateReview(commits, events, focusLogs, win.weekStart, win.weekEnd);
  if (!noSave) {
    const db = openDb(path.resolve(process.cwd(), config.dbPath));
    try {
      saveReview(db, { weekStart: win.weekStart, weekEnd: win.weekEnd, markdown: draft.markdown, status: 'draft', createdAt: '', updatedAt: '' });
    } finally {
      db.close();
    }
  }
  if (out) {
    fs.writeFileSync(out, draft.markdown, 'utf8');
    console.error(`Review saved to ${out}`);
  }
  console.log(draft.markdown);
}

function openBrowser(url: string): void {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  try {
    const child = spawn(cmd, [url], { detached: true, stdio: 'ignore', shell: process.platform === 'win32' });
    child.unref();
  } catch {
    console.error(`Could not open browser automatically. Visit ${url}`);
  }
}

function cmdOpen(args: Args): void {
  const port = args.flags.port ? Number(args.flags.port) : Number(process.env.PORT ?? 4317);
  const host = (args.flags.host as string) ?? '127.0.0.1';
  const configPath = args.flags.config as string | undefined;
  const noBrowser = args.flags['no-browser'] === true;
  const server = startServer({ configPath, port, host });
  const url = `http://${host}:${port}`;
  if (!noBrowser) {
    server.on('listening', () => openBrowser(url));
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (cmd === 'generate') return cmdGenerate(args);
  if (cmd === 'open') return cmdOpen(args);
  if (cmd === 'help' || cmd === '--help' || cmd === '-h' || cmd === undefined) return usage();
  console.error(`Unknown command: ${cmd}`);
  usage();
}

main().catch((err) => {
  console.error(`Error: ${err?.message ?? err}`);
  process.exit(1);
});
