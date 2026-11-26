import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseIcs, fetchCalendarEvents } from '../src/core/adapters/calendar';
import { parseFocusLogJson, parseFocusLogMarkdown, fetchFocusLogs } from '../src/core/adapters/focus';
import { parseGitLog } from '../src/core/adapters/git';
import { aggregateWeek } from '../src/core/aggregate';

const FIX = path.join(__dirname, 'fixtures');
const SINCE = '2026-11-16T00:00:00Z';
const UNTIL = '2026-11-23T00:00:00Z';

describe('fixture-based adapters', () => {
  it('parses the sample .ics fixture', () => {
    const text = fs.readFileSync(path.join(FIX, 'sample.ics'), 'utf8');
    const events = parseIcs(text, 'sample.ics');
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ uid: 'fix-1', title: 'Team standup', location: 'Room 1' });
  });

  it('fetchCalendarEvents filters fixture to the window', async () => {
    const events = await fetchCalendarEvents({ files: [path.join(FIX, 'sample.ics')], since: SINCE, until: UNTIL });
    expect(events.map(e => e.uid)).toEqual(['fix-1', 'fix-2']);
  });

  it('parses the JSON focus fixture', () => {
    const text = fs.readFileSync(path.join(FIX, 'focus.json'), 'utf8');
    const entries = parseFocusLogJson(text, 'focus.json');
    expect(entries).toHaveLength(2);
    expect(entries[0].durationMinutes).toBe(120);
    expect(entries[1].task).toBe('Review');
  });

  it('parses the markdown focus fixture', () => {
    const text = fs.readFileSync(path.join(FIX, 'focus.md'), 'utf8');
    const entries = parseFocusLogMarkdown(text, 'focus.md');
    expect(entries).toHaveLength(2);
    expect(entries[0].task).toBe('Planning');
    expect(entries[0].durationMinutes).toBe(120);
    expect(entries[1].task).toBe('Email triage');
  });

  it('fetchFocusLogs merges JSON + markdown fixtures, sorted', async () => {
    const entries = await fetchFocusLogs({
      files: [path.join(FIX, 'focus.json'), path.join(FIX, 'focus.md')],
      since: SINCE, until: UNTIL,
    });
    expect(entries).toHaveLength(4);
    const starts = entries.map(e => e.start);
    expect([...starts].sort()).toEqual(starts);
  });

  it('parses the git log fixture', () => {
    const raw = fs.readFileSync(path.join(FIX, 'git-log.txt'), 'utf8');
    const commits = parseGitLog(raw, 'fixture-repo');
    expect(commits).toHaveLength(2);
    expect(commits[0]).toMatchObject({ hash: 'aaa111', author: 'Alice', message: 'feat: add thing', repo: 'fixture-repo' });
  });
});

describe('fixture-based aggregation', () => {
  it('aggregates fixture sources into weekly stats', async () => {
    const commits = parseGitLog(fs.readFileSync(path.join(FIX, 'git-log.txt'), 'utf8'), 'fixture-repo');
    const events = await fetchCalendarEvents({ files: [path.join(FIX, 'sample.ics')], since: SINCE, until: UNTIL });
    const focus = await fetchFocusLogs({
      files: [path.join(FIX, 'focus.json'), path.join(FIX, 'focus.md')],
      since: SINCE, until: UNTIL,
    });
    const { stats, data } = aggregateWeek(commits, events, focus, '2026-11-16', '2026-11-22');
    expect(stats.commits).toBe(2);
    expect(stats.meetingCount).toBe(2);
    expect(stats.meetingMinutes).toBe(150); // 30 + 120
    expect(stats.focusMinutes).toBe(120 + 90 + 120 + 60);
    expect(stats.topRepos[0]).toEqual({ repo: 'fixture-repo', count: 2 });
    expect(data.commits).toHaveLength(2);
  });
});
