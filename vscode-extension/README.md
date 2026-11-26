# Weekly Review — VS Code extension

Thin wrapper around the core WeeklyReview package. Commands:

- `Weekly Review: Generate` — aggregates this week's git commits, calendar events and focus logs (from `weekly-review.config.json` in the opened folder) and renders the markdown draft in a webview.
- `Weekly Review: Open` — shows a help/status panel.

## Build

```sh
npm install
npm run build   # bundles src/extension.ts -> out/extension.js
```

## Package

```sh
npm run package  # requires @vscode/vsce
```

## Config

Place `weekly-review.config.json` in the workspace root:

```json
{
  "gitRepos": [{ "path": ".", "name": "my-repo" }],
  "calendarFiles": ["calendar.ics"],
  "focusFiles": ["focus.md"],
  "dbPath": "./weekly-review.db"
}
```

## Test in a real VS Code host

```sh
npm install
npm run build
npm run test:vscode
```

This launches a real VS Code instance (via `@vscode/test-electron`, under `xvfb-run` on headless Linux), activates the extension, verifies both commands are registered, and executes `weekly-review.open` and `weekly-review.generate` against a temporary workspace (created automatically, or override with `WR_WORKSPACE`). Requires a VS Code executable; set `VSCODE_EXECUTABLE` to point at one (defaults to `/tmp/VSCode-linux-x64/code`).
