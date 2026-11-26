import { describe, it, expect } from 'vitest';
import { generateReview, generateReviewMarkdown } from '../src/core/review';
import { aggregateWeek } from '../src/core/aggregate';

const commits = [
  { hash: 'a1', message: 'Add feature X', author: 'me', repo: 'app', committedAt: '2026-11-23T10:00:00Z' },
  { hash: 'a2', message: 'Fix bug Y', author: 'me', repo: 'app', committedAt: '2026-11-24T10:00:00Z' },
  { hash: 'a3', message: 'Docs update', author: 'me', repo: 'docs', committedAt: '2026-11-25T10:00:00Z' },
];
const events = [
  { uid: 'e1', title: 'Standup', start: '2026-11-23T09:00:00Z', end: '2026-11-23T09:30:00Z', source: 'cal.ics' },
  { uid: 'e2', title: 'Deep work', start: '2026-11-24T10:00:00Z', end: '2026-11-24T12:00:00Z', source: 'cal.ics' },
];
const focusLogs = [
  { start: '2026-11-23T08:00:00Z', end: '2026-11-23T10:00:00Z', durationMinutes: 120, task: 'Build feature', source: 'focus.json' },
  { start: '2026-11-24T08:00:00Z', end: '2026-11-24T09:00:00Z', durationMinutes: 60, task: 'Build feature', source: 'focus.json' },
];

describe('generateReview', () => {
  it('produces a draft with all sections', () => {
    const draft = generateReview(commits, events, focusLogs, '2026-11-23', '2026-11-29');
    expect(draft.weekStart).toBe('2026-11-23');
    expect(draft.stats.commits).toBe(3);
    expect(draft.stats.focusMinutes).toBe(180);
    expect(draft.stats.meetingCount).toBe(2);
    expect(draft.markdown).toContain('# Weekly Review');
    expect(draft.markdown).toContain('## Wins');
    expect(draft.markdown).toContain('## Blockers');
    expect(draft.markdown).toContain('## Focus');
    expect(draft.markdown).toContain('## Calendar');
    expect(draft.markdown).toContain("## Next week's top 3");
    expect(draft.markdown).toContain('Add feature X');
    expect(draft.markdown).toContain('Build feature');
    expect(draft.markdown).toContain('Standup');
  });

  it('handles empty sources gracefully', () => {
    const draft = generateReview([], [], [], '2026-11-23', '2026-11-29');
    expect(draft.markdown).toContain('No commits');
    expect(draft.markdown).toContain('No focus logs');
    expect(draft.markdown).toContain('No calendar events');
    expect(draft.stats.commits).toBe(0);
  });

  it('generateReviewMarkdown is deterministic given same input', () => {
    const { stats, data } = aggregateWeek(commits, events, focusLogs, '2026-11-23', '2026-11-29');
    expect(generateReviewMarkdown(stats, data)).toBe(generateReviewMarkdown(stats, data));
  });
});
