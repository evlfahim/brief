import type { Commit, CalendarEvent, FocusLog, ReviewDraft, WeeklyStats } from './types';
import { aggregateWeek, type SourceData } from './aggregate';

function fmtHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Pick "wins": top commits/repos as notable highlights. */
function buildWins(commits: Commit[], topRepos: { repo: string; count: number }[]): string[] {
  const wins: string[] = [];
  const top = commits.slice(-5).reverse(); // most recent first
  for (const c of top) {
    wins.push(`- ${c.message} (${c.repo})`);
  }
  if (topRepos.length > 0) {
    const topRepo = topRepos[0];
    wins.push(`- Most active repo: ${topRepo.repo} (${topRepo.count} commits)`);
  }
  if (wins.length === 0) wins.push('- (No commits this week — add your wins here)');
  return wins;
}

function buildFocusSection(focusLogs: FocusLog[], focusMinutes: number): string[] {
  const lines: string[] = [`- Total focus time: ${fmtHours(focusMinutes)} across ${focusLogs.length} session(s)`];
  const byTask = new Map<string, number>();
  for (const f of focusLogs) {
    byTask.set(f.task, (byTask.get(f.task) ?? 0) + (f.durationMinutes || 0));
  }
  const top = [...byTask.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [task, mins] of top) lines.push(`- ${task}: ${fmtHours(mins)}`);
  if (focusLogs.length === 0) lines.push('- (No focus logs found — add your focus sessions here)');
  return lines;
}

function buildCalendarSection(events: CalendarEvent[], meetingMinutes: number): string[] {
  const lines: string[] = [`- ${events.length} event(s), ${fmtHours(meetingMinutes)} total`];
  for (const e of events.slice(0, 10)) {
    lines.push(`- ${fmtDate(e.start)} — ${e.title}`);
  }
  if (events.length > 10) lines.push(`- …and ${events.length - 10} more`);
  if (events.length === 0) lines.push('- (No calendar events this week)');
  return lines;
}

/** Generate a markdown review draft from merged source data. */
export function generateReviewMarkdown(stats: WeeklyStats, data: SourceData): string {
  const { commits, events, focusLogs } = data;
  const wins = buildWins(commits, stats.topRepos);
  const focus = buildFocusSection(focusLogs, stats.focusMinutes);
  const calendar = buildCalendarSection(events, stats.meetingMinutes);

  const lines: string[] = [
    `# Weekly Review — ${stats.weekStart} to ${stats.weekEnd}`,
    '',
    '## Wins',
    ...wins,
    '',
    '## Blockers',
    '- (What got in the way? Add here)',
    '',
    '## Focus',
    ...focus,
    '',
    '## Calendar',
    ...calendar,
    '',
    '## Stats',
    `- Commits: ${stats.commits}`,
    `- Focus time: ${fmtHours(stats.focusMinutes)}`,
    `- Meetings: ${stats.meetingCount} (${fmtHours(stats.meetingMinutes)})`,
    `- Top repos: ${stats.topRepos.map((r) => `${r.repo} (${r.count})`).join(', ') || 'none'}`,
    '',
    "## Next week's top 3",
    '1. ',
    '2. ',
    '3. ',
    '',
  ];
  return lines.join('\n');
}

/** Full pipeline: merge sources, compute stats, generate markdown draft. */
export function generateReview(commits: Commit[], events: CalendarEvent[], focusLogs: FocusLog[], weekStart: string, weekEnd: string): ReviewDraft {
  const { stats, data } = aggregateWeek(commits, events, focusLogs, weekStart, weekEnd);
  const markdown = generateReviewMarkdown(stats, data);
  return { weekStart, weekEnd, stats, commits: data.commits, events: data.events, focusLogs: data.focusLogs, markdown };
}
