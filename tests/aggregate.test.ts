import { describe, it, expect } from 'vitest';
import { mergeSources, computeWeeklyStats, aggregateWeek } from '../src/core/aggregate';
import type { Commit, CalendarEvent, FocusLog } from '../src/core/types';

const commits: Commit[] = [
  { hash: 'a1', message: 'x', author: 'me', repo: 'app', committedAt: '2026-11-23T10:00:00Z' },
  { hash: 'a2', message: 'y', author: 'me', repo: 'app', committedAt: '2026-11-24T10:00:00Z' },
  { hash: 'a3', message: 'z', author: 'me', repo: 'lib', committedAt: '2026-11-25T10:00:00Z' },
  { hash: 'a1', message: 'x', author: 'me', repo: 'app', committedAt: '2026-11-23T10:00:00Z' }, // dup
];
const events: CalendarEvent[] = [
  { uid: 'e1', title: 'standup', start: '2026-11-23T09:00:00Z', end: '2026-11-23T09:30:00Z', source: 'cal.ics' },
  { uid: 'e2', title: 'review', start: '2026-11-24T14:00:00Z', end: '2026-11-24T15:30:00Z', source: 'cal.ics' },
];
const focus: FocusLog[] = [
  { start: '2026-11-23T08:00:00Z', end: '2026-11-23T10:00:00Z', durationMinutes: 120, task: 'deep work', source: 'focus.md' },
  { start: '2026-11-25T08:00:00Z', end: '2026-11-25T09:30:00Z', durationMinutes: 90, task: 'review', source: 'focus.md' },
];

describe('mergeSources', () => {
  it('dedupes commits by hash and sorts by date', () => {
    const d = mergeSources(commits, events, focus);
    expect(d.commits).toHaveLength(3);
    expect(d.commits[0].hash).toBe('a1');
    expect(d.commits[2].hash).toBe('a3');
  });
  it('sorts events and focus logs by start', () => {
    const d = mergeSources(commits, [events[1], events[0]], [focus[1], focus[0]]);
    expect(d.events[0].uid).toBe('e1');
    expect(d.focusLogs[0].task).toBe('deep work');
  });
});

describe('computeWeeklyStats', () => {
  it('computes commits, focus minutes, meeting load and top repos', () => {
    const d = mergeSources(commits, events, focus);
    const s = computeWeeklyStats(d, '2026-11-23', '2026-11-29');
    expect(s.commits).toBe(3);
    expect(s.focusMinutes).toBe(210);
    expect(s.meetingCount).toBe(2);
    expect(s.meetingMinutes).toBe(120);
    expect(s.topRepos[0]).toEqual({ repo: 'app', count: 2 });
    expect(s.topRepos[1]).toEqual({ repo: 'lib', count: 1 });
  });
});

describe('aggregateWeek', () => {
  it('returns stats and merged data', () => {
    const { stats, data } = aggregateWeek(commits, events, focus, '2026-11-23', '2026-11-29');
    expect(stats.commits).toBe(3);
    expect(data.events).toHaveLength(2);
  });
});
