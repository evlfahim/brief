# Weekly Review

Local-first weekly review app. It auto-pulls git commits, calendar events and focus logs into one structured review, so you spend minutes reflecting instead of reconstructing the week by hand. No accounts, no cloud — everything stays on your machine (SQLite + local files).

## Features

- One-click **Generate review** that aggregates git log, calendar events and focus logs for the past 7 days
- Auto-filled review template: wins, blockers, focus time, calendar load, and a "next week's top 3" prompt
- Local-first storage (SQLite via better-sqlite3)
- Editable review draft with markdown export and copy-to-clipboard
- Week-over-week trend view (commits, focus hours, meeting load) with per-week deltas
- Pluggable source adapters (git, calendar, focus log)
- CLI entry point and a VS Code extension wrapper

## Requirements

- Node.js 20+
- git (for the git adapter)

## Quick start

```sh
npm install
npm test          # run the test suite
npm run build     # typecheck + build the web UI into dist/
npm start         # build, then serve the app at http://127.0.0.1:4317
```

Or for development with hot reload:

```sh
npm run server        # API server on :4317 (tsx)
npm run dev           # Vite dev server (proxies /api to :4317)
```

## Configuration

Create `weekly-review.config.json` in the working directory (all paths are relative to where you run the app):

```json
{
  "gitRepos": [{ "path": ".", "name": "my-repo" }],
  "calendarFiles": ["calendar.ics"],
  "focusFiles": ["focus.md", "focus.json"],
  "dbPath": "./weekly-review.db"
}
```

- `gitRepos` — list of git repositories to scan. `path` is the repo directory; `name` is an optional display label (defaults to the directory name).
- `calendarFiles` — local `.ics` files. Events overlapping the review window are parsed.
- `focusFiles` — local focus log files, `.json` or `.md`. See formats below.
- `dbPath` — SQLite database file (default `./weekly-review.db`).

If the config file is missing, the app runs with empty sources (you can still generate an empty review).

### Focus log formats

JSON (`.json`) — an array of entries (or `{ "entries": [...] }` / `{ "logs": [...] }`):

```json
[
  { "start": "2026-11-24T09:00:00", "end": "2026-11-24T10:30:00", "task": "deep work" }
]
```

Each entry needs `start` and `end` (or `from`/`to`); `durationMinutes`, `task`/`title`/`note` are optional.

Markdown (`.md`) — one entry per line:

```md
- 2026-11-24 09:00 - 10:30 | Deep work
- 2026-11-25 14:00 - 15:30 | Review PRs (90 min)
```

The parser is tolerant: lines with a date/time range (`-`, `–`, `—` or `to`) are picked up; a trailing duration like `(90 min)` or `| 1h` is read as the duration.

## CLI

```sh
weekly-review generate [--week YYYY-MM-DD] [--config path] [--out file] [--no-save]
weekly-review open [--port N] [--host H] [--config path] [--no-browser]
weekly-review help
```

- `generate` prints the markdown draft to stdout, saves it to the database (unless `--no-save`), and optionally writes it to a file (`--out`).
- `open` starts the local server and opens the browser.

From a checkout you can use `npm run cli -- generate` or `npm run generate`.

## Web UI

- Week selector (prev / next / this week)
- **Generate review** button — aggregates sources and fills the draft
- Editable markdown editor with save / copy-to-clipboard / export `.md`
- Stat cards (commits, focus time, meetings, top repos)
- 6-week trend chart with week-over-week deltas

## Project layout

```
src/core/            framework-agnostic core (types, adapters, aggregation, review, trend, db)
src/server/          local HTTP server, config loading, ingest pipeline
src/cli.ts           CLI entry point
src/App.tsx          React dashboard
vscode-extension/    VS Code extension skeleton (thin wrapper over the core)
tests/               vitest suite (unit + fixture-based)
```

## Turning it into a plugin

The core logic (ingestion, aggregation, review generation) lives in `src/core/` and is framework-agnostic. To package it:

1. **Publish the core as an npm library.** The `main` entry is `dist/core/index.js`; add a build step (e.g. `tsc` emitting to `dist/`) and an `exports` map in `package.json`. Export the public API from `src/core/index.ts` (types, adapters, `aggregateWeek`, `generateReview`, `computeTrend`, db helpers).
2. **Expose the CLI.** The `bin` entry (`bin/weekly-review.js`) already wraps `src/cli.ts`; point it at the built output and ship it with the package.
3. **VS Code extension.** `vscode-extension/` is a thin wrapper: it reads `weekly-review.config.json` from the workspace, calls the core package, and renders the draft in a webview. Build with `npm run build` there and package with `vsce package`. Commands: `Weekly Review: Generate` and `Weekly Review: Open`. Verified in a real VS Code host via `npm run test:vscode` (launches VS Code under xvfb, activates the extension, executes both commands).

## Development

```sh
npm test             # vitest (unit + HTTP endpoint tests)
cd vscode-extension && npm run test:vscode   # launch real VS Code and exercise the extension
npm run typecheck    # tsc --noEmit
npm run build        # typecheck + vite build
```

Tests use fixture data in `tests/fixtures/` and write temporary databases/files only in the OS temp folder.
