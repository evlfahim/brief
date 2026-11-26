// Core data model for WeeklyReview. Framework-agnostic, no I/O.

export interface Commit {
  id?: number;
  hash: string;
  message: string;
  author: string;
  repo: string;
  committedAt: string; // ISO 8601
}

export interface CalendarEvent {
  id?: number;
  uid: string;
  title: string;
  start: string; // ISO 8601
  end: string; // ISO 8601
  location?: string;
  source: string; // file/source name
}

export interface FocusLog {
  id?: number;
  start: string; // ISO 8601
  end: string; // ISO 8601
  durationMinutes: number;
  task: string;
  source: string; // file/source name
}

export interface Review {
  id?: number;
  weekStart: string; // ISO date (YYYY-MM-DD), Monday
  weekEnd: string; // ISO date (YYYY-MM-DD), Sunday
  markdown: string;
  status: 'draft' | 'final';
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyStats {
  weekStart: string;
  weekEnd: string;
  commits: number;
  focusMinutes: number;
  meetingCount: number;
  meetingMinutes: number;
  topRepos: { repo: string; count: number }[];
}

export interface ReviewDraft {
  weekStart: string;
  weekEnd: string;
  stats: WeeklyStats;
  commits: Commit[];
  events: CalendarEvent[];
  focusLogs: FocusLog[];
  markdown: string;
}
