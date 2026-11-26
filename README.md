# Weekly Review

**Local-first weekly review app: auto-pulls git commits, calendar events and focus logs into one structured review — so you spend minutes reflecting instead of reconstructing the week by hand.**

![Desktop dashboard](docs/screenshots/desktop.png)

![Mobile view](docs/screenshots/mobile.png)

No accounts, no cloud — everything stays on your machine (SQLite + local files).

## Why it's better

| | Weekly Review | Generic journaling apps | WBR-style dashboards | One-click review tools |
|---|---|---|---|---|
| Auto-fills from your tools | ✅ git + calendar + focus logs | ❌ manual entry | ✅ metrics only | ⚠️ one-off |
| Personal narrative | ✅ editable markdown draft | ✅ | ❌ | ❌ |
| Persistent history | ✅ SQLite, week-over-week trends | ✅ | ⚠️ metrics only | ❌ |
| Local-first / no accounts | ✅ | ⚠️ varies | ⚠️ varies | ⚠️ varies |

## Features

- One-click **Generate review** that aggregates git log, calendar events and focus logs for the past 7 days
- Auto-filled review template: wins, blockers, focus time, calendar load, and a "next week's top 3" prompt
- Local-first storage (SQLite via better-sqlite3)
- Editable review draft with markdown export and copy-to-clipboard
- Week-over-week trend view (commits, focus hours, meeting load) with per-week deltas
- Pluggable source adapters (git, calendar, focus log) so new tools can be added
- CLI entry point and a VS Code extension wrapper

## Install & run

Requirements: Node.js 20+ and git (for the git adapter).

```sh
npm install
npm start          # build, then serve at http://127.0.0.1:4317
```

Development with hot reload:

```sh
npm run server     # API server on :4317 (tsx)
npm run dev        # Vite dev server (proxies /api to :4317)
```

### CLI

```sh
weekly-review generate [--week YYYY-MM-DD] [--config path] [--out file] [--no-save]
weekly-review open [--port N] [--host H] [--config path] [--no-browser]
```

From a checkout: `npm run cli -- generate`.

## Configuration

Create `weekly-review.config.json` in the working directory (all paths relative to where you run the app):

```json
{
  "gitRepos": [{ "path": ".", "name": "my-repo" }],
  "calendarFiles": ["calendar.ics"],
  "focusFiles": ["focus.md", "focus.json"],
  "dbPath": "./weekly-review.db"
}
```

- `gitRepos` — repositories to scan (`path`, optional `name`).
- `calendarFiles` — local `.ics` files; events overlapping the review window are parsed.
- `focusFiles` — local focus log files (`.json` or `.md`).
- `dbPath` — SQLite database file (default `./weekly-review.db`).

If the config file is missing, the app runs with empty sources (you can still generate an empty review).

### Focus log formats

JSON (`.json`) — an array of entries (or `{ "entries": [...] }` / `{ "logs": [...] }`):

```json
[{ "start": "2026-11-24T09:00:00", "end": "2026-11-24T10:30:00", "task": "deep work" }]
```

Markdown (`.md`) — one entry per line:

```md
- 2026-11-24 09:00 - 10:30 | Deep work
- 2026-11-25 14:00 - 15:30 | Review PRs (90 min)
```

## Tests

```sh
npm test                                  # vitest: unit + HTTP endpoint tests
npm run typecheck                         # tsc --noEmit
cd vscode-extension && npm run test:vscode   # launch real VS Code and exercise the extension
```

Tests use fixture data in `tests/fixtures/` and write temporary databases/files only in the OS temp folder.

## Project layout

```
src/core/            framework-agnostic core (types, adapters, aggregation, review, trend, db)
src/server/          local HTTP server, config loading, ingest pipeline
src/cli.ts           CLI entry point
src/App.tsx          React dashboard
vscode-extension/    VS Code extension wrapper (thin layer over the core)
tests/               vitest suite (unit + fixture-based)
```

## Turning it into a plugin

The core logic (ingestion, aggregation, review generation) lives in `src/core/` and is framework-agnostic. To package it:

1. **Publish the core as an npm library.** The `main` entry is `dist/core/index.js`; add a build step (e.g. `tsc` emitting to `dist/`) and an `exports` map in `package.json`. Export the public API from `src/core/index.ts` (types, adapters, `aggregateWeek`, `generateReview`, `computeTrend`, db helpers).
2. **Expose the CLI.** The `bin` entry (`bin/weekly-review.js`) already wraps `src/cli.ts`; point it at the built output and ship it with the package.
3. **VS Code extension.** `vscode-extension/` is a thin wrapper: it reads `weekly-review.config.json` from the workspace, calls the core package, and renders the draft in a webview. Commands: `Weekly Review: Generate` and `Weekly Review: Open`. Build with `npm run build` there and package with `vsce package`. Verified in a real VS Code host via `npm run test:vscode`.
