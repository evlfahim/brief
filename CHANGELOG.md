# Changelog

## 0.1.0

Initial release.

- One-click review generation aggregating git commits, calendar events and focus logs for the past 7 days
- Auto-filled markdown review template (wins, blockers, focus time, calendar load, next-week top 3)
- Local-first SQLite storage with migrations
- Editable review draft with markdown export and copy-to-clipboard
- Week-over-week trend view (commits, focus hours, meeting load) with per-week deltas
- Pluggable source adapters (git, calendar, focus log)
- CLI (`weekly-review generate`, `weekly-review open`) and local web UI
- VS Code extension wrapper (`Weekly Review: Generate`, `Weekly Review: Open`)
- Auto-ingest on first `/api/week` load; clean CLI error handling (EADDRINUSE, EACCES)
