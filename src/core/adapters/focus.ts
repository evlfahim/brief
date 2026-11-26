import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FocusLog } from '../types';

export interface FocusLogAdapterOptions {
  files: string[]; // .json or .md focus log files
  since: string; // ISO date/datetime (inclusive)
  until?: string; // ISO date/datetime (exclusive)
}

function durationMinutes(start: string, end: string): number {
  const ms = Date.parse(end) - Date.parse(start);
  if (Number.isNaN(ms) || ms < 0) return 0;
  return Math.round(ms / 60000);
}

function normalizeEntry(raw: any, source: string): FocusLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const start = raw.start ?? raw.from ?? raw.begin;
  const end = raw.end ?? raw.to ?? raw.finish;
  const task = raw.task ?? raw.title ?? raw.name ?? raw.note ?? '(untitled)';
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const dur = typeof raw.durationMinutes === 'number' && raw.durationMinutes >= 0
    ? raw.durationMinutes
    : durationMinutes(s.toISOString(), e.toISOString());
  return { start: s.toISOString(), end: e.toISOString(), durationMinutes: dur, task: String(task), source };
}

/** Parse a JSON focus log file's text into entries (unfiltered). Exported for testing. */
export function parseFocusLogJson(text: string, source: string): FocusLog[] {
  const data = JSON.parse(text);
  const arr = Array.isArray(data) ? data : Array.isArray(data?.entries) ? data.entries : Array.isArray(data?.logs) ? data.logs : [data];
  const out: FocusLog[] = [];
  for (const item of arr) {
    const e = normalizeEntry(item, source);
    if (e) out.push(e);
  }
  return out;
}

// Matches: "- 2026-11-20 09:00 - 10:30 | Deep work" or ISO variants
const MD_LINE = /^\s*[-*]\s+(.+)$/;
const TIME_RANGE = /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)\s*(?:-|–|—|to)\s*(\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?|\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)/i;

/** Parse a markdown focus log file's text into entries (unfiltered). Exported for testing. */
export function parseFocusLogMarkdown(text: string, source: string): FocusLog[] {
  const out: FocusLog[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const m = rawLine.match(MD_LINE);
    if (!m) continue;
    const body = m[1];
    const tm = body.match(TIME_RANGE);
    if (!tm) continue;
    const startStr = tm[1].replace(' ', 'T');
    let endStr = tm[2];
    // If end is a bare time, inherit the start date
    if (/^\d{2}:\d{2}/.test(endStr)) {
      const datePart = startStr.slice(0, 10);
      endStr = `${datePart}T${endStr}`;
    } else {
      endStr = endStr.replace(' ', 'T');
    }
    // Task: text after the range, after optional separators
    const after = body.slice(tm.index! + tm[0].length).replace(/^[\s|:\-–—]+/, '').trim();
    // Strip trailing duration like "| 90 min" or "(90 min)"
    const durMatch = after.match(/(?:\|\s*)?\(?(\d+)\s*(?:min|minutes?|h|hours?)\)?\s*$/i);
    let task = after;
    let durMin: number | undefined;
    if (durMatch) {
      const n = parseInt(durMatch[1], 10);
      const unit = durMatch[0].toLowerCase();
      durMin = unit.includes('h') ? n * 60 : n;
      task = after.slice(0, after.length - durMatch[0].length).replace(/[\s|:\-–—]+$/, '').trim();
    }
    const start = new Date(startStr);
    const end = new Date(endStr);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    if (end.getTime() < start.getTime()) end.setDate(end.getDate() + 1); // overnight
    out.push({
      start: start.toISOString(),
      end: end.toISOString(),
      durationMinutes: durMin ?? durationMinutes(start.toISOString(), end.toISOString()),
      task: task || '(untitled)',
      source,
    });
  }
  return out;
}

/** Load focus log files (.json/.md) and return entries overlapping the window [since, until). */
export async function fetchFocusLogs(opts: FocusLogAdapterOptions): Promise<FocusLog[]> {
  const { files, since, until } = opts;
  const sinceMs = Date.parse(since);
  const untilMs = until ? Date.parse(until) : Infinity;
  const out: FocusLog[] = [];
  for (const file of files) {
    const abs = path.resolve(file);
    const text = await fs.promises.readFile(abs, 'utf8');
    const source = path.basename(abs);
    const ext = path.extname(abs).toLowerCase();
    const entries = ext === '.json' ? parseFocusLogJson(text, source) : parseFocusLogMarkdown(text, source);
    for (const e of entries) {
      const s = Date.parse(e.start);
      const en = Date.parse(e.end);
      if (Number.isNaN(s) || Number.isNaN(en)) continue;
      if (s < untilMs && en > sinceMs) out.push(e);
    }
  }
  return out.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
