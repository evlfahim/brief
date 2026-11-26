import { describe, it, expect } from 'vitest';
import { computeTrend, formatDelta } from '../src/core/trend';
import type { WeeklyStats } from '../src/core/types';

function stats(weekStart: string, commits: number, focusMinutes: number, meetingCount: number, meetingMinutes: number): WeeklyStats {
  return { weekStart, weekEnd: weekStart, commits, focusMinutes, meetingCount, meetingMinutes, topRepos: [] };
}

describe('computeTrend', () => {
  it('computes deltas vs prior week, null for first point', () => {
    const series = computeTrend([
      stats('2026-11-02', 5, 120, 3, 90),
      stats('2026-11-09', 8, 180, 2, 60),
      stats('2026-11-16', 4, 150, 4, 120),
    ]);
    expect(series).toHaveLength(3);
    expect(series[0].deltas.commits).toBeNull();
    expect(series[1].deltas.commits).toBe(3);
    expect(series[1].deltas.focusMinutes).toBe(60);
    expect(series[1].deltas.meetingCount).toBe(-1);
    expect(series[2].deltas.commits).toBe(-4);
    expect(series[2].deltas.meetingMinutes).toBe(60);
  });

  it('sorts input ascending by weekStart', () => {
    const series = computeTrend([
      stats('2026-11-09', 8, 180, 2, 60),
      stats('2026-11-02', 5, 120, 3, 90),
    ]);
    expect(series[0].weekStart).toBe('2026-11-02');
    expect(series[1].weekStart).toBe('2026-11-09');
  });
});

describe('formatDelta', () => {
  it('formats counts and minutes', () => {
    expect(formatDelta(null)).toBe('—');
    expect(formatDelta(0)).toBe('±0');
    expect(formatDelta(3)).toBe('+3');
    expect(formatDelta(-2)).toBe('-2');
    expect(formatDelta(90, 'minutes')).toBe('+1h 30m');
    expect(formatDelta(-45, 'minutes')).toBe('-45m');
  });
});
