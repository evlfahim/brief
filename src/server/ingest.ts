// Shared ingest pipeline: pull sources for a week, persist to DB, return merged data.
import * as path from 'node:path';
import { openDb, upsertCommits, upsertEvents, upsertFocusLogs } from '../core/db';
import { fetchGitCommits } from '../core/adapters/git';
import { fetchCalendarEvents } from '../core/adapters/calendar';
import { fetchFocusLogs } from '../core/adapters/focus';
import { weekWindow, type WeekWindow } from './week';
import type { AppConfig } from './config';
import type { Commit, CalendarEvent, FocusLog } from '../core/types';

export interface IngestResult {
  win: WeekWindow;
  commits: Commit[];
  events: CalendarEvent[];
  focusLogs: FocusLog[];
}

export async function ingestWeek(config: AppConfig, weekStartISO: string, cwd: string = process.cwd()): Promise<IngestResult> {
  const win = weekWindow(weekStartISO);
  const db = openDb(path.resolve(cwd, config.dbPath));
  try {
    const [commitsArr, eventsArr, focusArr] = await Promise.all([
      Promise.all(config.gitRepos.map((r) => fetchGitCommits({ repoPath: path.resolve(cwd, r.path), since: win.since, until: win.until, repoName: r.name }).catch(() => []))),
      fetchCalendarEvents({ files: config.calendarFiles.map((f) => path.resolve(cwd, f)), since: win.since, until: win.until }).catch(() => []),
      fetchFocusLogs({ files: config.focusFiles.map((f) => path.resolve(cwd, f)), since: win.since, until: win.until }).catch(() => []),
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
