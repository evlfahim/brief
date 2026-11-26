import type { WeeklyStats } from './types';

export interface TrendDelta {
  commits: number | null;
  focusMinutes: number | null;
  meetingCount: number | null;
  meetingMinutes: number | null;
}

export interface TrendPoint {
  weekStart: string;
  weekEnd: string;
  stats: WeeklyStats;
  deltas: TrendDelta; // vs previous week; null for the first point
}

/**
 * Build a week-over-week trend series from weekly stats.
 * Input should be sorted ascending by weekStart (oldest first).
 * Deltas are absolute changes vs the prior week (null for the first point).
 */
export function computeTrend(series: WeeklyStats[]): TrendPoint[] {
  const sorted = [...series].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  return sorted.map((stats, i) => {
    const prev = i > 0 ? sorted[i - 1] : null;
    const deltas: TrendDelta = prev
      ? {
          commits: stats.commits - prev.commits,
          focusMinutes: stats.focusMinutes - prev.focusMinutes,
          meetingCount: stats.meetingCount - prev.meetingCount,
          meetingMinutes: stats.meetingMinutes - prev.meetingMinutes,
        }
      : { commits: null, focusMinutes: null, meetingCount: null, meetingMinutes: null };
    return { weekStart: stats.weekStart, weekEnd: stats.weekEnd, stats, deltas };
  });
}

/** Format a signed delta for display, e.g. "+3", "-12m", "±0". */
export function formatDelta(value: number | null, unit: 'count' | 'minutes' = 'count'): string {
  if (value === null) return '—';
  if (value === 0) return '±0';
  if (unit === 'minutes') {
    const abs = Math.abs(value);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    const text = h > 0 ? `${h}h ${m}m` : `${m}m`;
    return `${value > 0 ? '+' : '-'}${text}`;
  }
  return `${value > 0 ? '+' : ''}${value}`;
}
