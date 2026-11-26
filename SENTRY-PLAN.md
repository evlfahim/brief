# Brief

> A local-first weekly review app that auto-pulls git commits, calendar events and focus logs into one structured review, so you spend minutes reflecting instead of reconstructing the week by hand.

Task: WeeklyReview: local-first weekly review app that pulls git commits, calendar events and focus logs into one review; better than generic journaling by auto-filling from your tools. #productivity #web #vscode _(idea from Jarvis)_

## Why it is better than what exists
- Generic journaling apps that require manual entry
- WBR-style dashboards that only show metrics, not personal narrative
- Chess-Review-style one-click tools that lack a persistent personal history

## Features
- One-click 'Generate review' that aggregates git log, calendar events and focus logs for the past 7 days
- Auto-filled review template: wins, blockers, focus time, calendar load, and a 'next week's top 3' prompt
- Local-first storage (SQLite or JSON files) with no accounts or cloud services
- Editable review draft with markdown export and copy-to-clipboard
- Week-over-week trend view (commits, focus hours, meeting load)
- Pluggable source adapters (git, calendar, focus log) so new tools can be added
- VS Code extension wrapper for in-editor review generation

## Stack
TypeScript/Node with a small local web UI (Vite + React or plain HTML/JS), SQLite via better-sqlite3, git via simple-git, calendar via local .ics files, focus logs as local JSON/markdown files

## Becoming a plugin
Core logic (ingestion, aggregation, review generation) lives in a framework-agnostic TypeScript package with a CLI; the web UI and a VS Code extension both consume it. To turn it into a plugin: package the core as an npm library, expose a CLI entry point, and add a thin VS Code extension (commands: 'Weekly Review: Generate', 'Weekly Review: Open') that calls the core and renders the result in a webview.

## Steps
- [x] 1. Scaffold the project: npm init, install TypeScript, Vite, React, better-sqlite3, simple-git; add vitest and a sample test
- [x] 2. Define the core data model (Review, Commit, CalendarEvent, FocusLog) and a SQLite schema with migrations
- [x] 3. Implement the git adapter: parse `git log --since` for the last 7 days into structured commit entries
- [x] 4. Implement the calendar adapter: parse local .ics files for events in the review window
- [x] 5. Implement the focus-log adapter: read local focus log files (JSON/markdown) into timed entries
- [x] 6. Build the aggregation engine: merge sources, compute weekly stats (commits, focus hours, meeting load, top repos)
- [x] 7. Build the review generator: produce a markdown draft with auto-filled sections (wins, blockers, focus, calendar, next-week top 3)
- [x] 8. Build the local web UI: dashboard with week selector, generated review editor, markdown export, and trend view
- [x] 9. Add week-over-week trend view comparing commits, focus hours and meeting load
- [x] 10. Add CLI entry point (`weekly-review generate`, `weekly-review open`) wrapping the core
- [x] 11. Write tests for adapters and aggregation with fixture data; run them
- [x] 12. Add VS Code extension skeleton (package.json, commands, webview) that calls the core package
- [x] 13. Write README: how to run locally, how to configure sources, and how to turn it into a plugin
- [ ] 14. Add an error handler to the CLI/server listen call so EADDRINUSE prints a clean message instead of a stack trace
- [ ] 15. Auto-generate/aggregate on first /api/week load (or clearly prompt to generate) instead of showing an empty review
- [ ] 16. Create the dbPath parent directory (or show a friendly error) in openDb/ingest instead of the raw better-sqlite3 message
- [ ] 17. Add automated tests for the HTTP server endpoints and verify the VS Code extension in a real host
