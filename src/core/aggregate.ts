import type { Commit, CalendarEvent, FocusLog, WeeklyStats } from './types';

export interface SourceData {
  commits: Commit[];
  events: CalendarEvent[];
  focusLogs: FocusLog[];
}

function minutesBetween(start: string, end: string): number {
  const ms = Date.parse(end) - Date.parse(start);
  if (Number.isNaN(ms) || ms < 0) return 0;
  return Math.round(ms / 60000);
}

/** Merge raw source arrays into a single normalized SourceData (sorted, deduped by id/hash). */
export function mergeSources(commits: Commit[] = [], events: CalendarEvent[] = [], focusLogs: FocusLog[] = []): SourceData {
  const seenCommits = new Set<string>();
  const dedupedCommits = commits.filter((c) => {
    if (seenCommits.has(c.hash)) return false;
    seenCommits.add(c.hash);
    return true;
  }).sort((a, b) => Date.parse(a.committedAt) - Date.parse(b.committedAt));

  const seenEvents = new Set<string>();
  const dedupedEvents = events.filter((e) => {
    const key = e.uid || `${e.start}|${e.title}`;
    if (seenEvents.has(key)) return false;
    seenEvents.add(key);
    return true;
  }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  const dedupedFocus = [...focusLogs].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  return { commits: dedupedCommits, events: dedupedEvents, focusLogs: dedupedFocus };
}

/** Compute weekly stats from merged source data. */
export function computeWeeklyStats(data: SourceData, weekStart: string, weekEnd: string): WeeklyStats {
  const repoCounts = new Map<string, number>();
  for (const c of data.commits) repoCounts.set(c.repo, (repoCounts.get(c.repo) ?? 0) + 1);
  const topRepos = [...repoCounts.entries()]
    .map(([repo, count]) => ({ repo, count }))
    .sort((a, b) => b.count - a.count || a.repo.localeCompare(b.repo));

  const meetingMinutes = data.events.reduce((sum, e) => sum + minutesBetween(e.start, e.end), 0);
  const focusMinutes = data.focusLogs.reduce((sum, f) => sum + (f.durationMinutes || minutesBetween(f.start, f.end)), 0);

  return {
    weekStart,
    weekEnd,
    commits: data.commits.length,
    focusMinutes,
    meetingCount: data.events.length,
    meetingMinutes,
    topRepos,
  };
}

/** Convenience: merge + compute in one call. */
export function aggregateWeek(commits: Commit[], events: CalendarEvent[], focusLogs: FocusLog[], weekStart: string, weekEnd: string): { stats: WeeklyStats; data: SourceData } {
  const data = mergeSources(commits, events, focusLogs);
  return { stats: computeWeeklyStats(data, weekStart, weekEnd), data };
}
