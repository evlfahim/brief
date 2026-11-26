import * as fs from 'node:fs';
import * as path from 'node:path';
import type { CalendarEvent } from '../types';

export interface CalendarAdapterOptions {
  files: string[]; // .ics file paths
  since: string; // ISO date/datetime (inclusive)
  until?: string; // ISO date/datetime (exclusive)
}

/** Unfold continuation lines (RFC 5545: line starting with space/tab continues previous). */
function unfold(text: string): string[] {
  const raw = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

/** Parse a property line into { name, params, value }. */
function parseLine(line: string): { name: string; params: Record<string, string>; value: string } | null {
  const colon = line.indexOf(':');
  if (colon === -1) return null;
  const left = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = left.split(';');
  const name = parts[0].toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq === -1) continue;
    params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name, params, value };
}

/** Unescape TEXT values per RFC 5545. */
function unescapeText(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

/** Parse an ICS DATE/DATE-TIME value into an ISO string. */
function parseIcsDate(value: string, params: Record<string, string>): string | null {
  const v = value.trim();
  if (!v) return null;
  // Date-only: YYYYMMDD
  if (/^\d{8}$/.test(v)) {
    const iso = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    return params.TZID ? `${iso}T00:00:00` : `${iso}T00:00:00.000Z`;
  }
  // Date-time: YYYYMMDDTHHMMSS[Z] or with TZID param
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}`;
  return z === 'Z' ? `${iso}Z` : `${iso}`;
}

/** Parse a single .ics file's text into events (unfiltered). Exported for testing. */
export function parseIcs(text: string, source: string): CalendarEvent[] {
  const lines = unfold(text);
  const events: CalendarEvent[] = [];
  let inEvent = false;
  let uid = '';
  let summary = '';
  let dtstart: string | null = null;
  let dtend: string | null = null;
  let location: string | undefined;

  const flush = () => {
    if (inEvent && dtstart) {
      events.push({
        uid: uid || `${source}-${events.length}`,
        title: unescapeText(summary || '(untitled)'),
        start: dtstart,
        end: dtend ?? dtstart,
        location: location ? unescapeText(location) : undefined,
        source,
      });
    }
    inEvent = false;
    uid = '';
    summary = '';
    dtstart = null;
    dtend = null;
    location = undefined;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      continue;
    }
    if (trimmed === 'END:VEVENT') {
      flush();
      continue;
    }
    if (!inEvent) continue;
    const parsed = parseLine(trimmed);
    if (!parsed) continue;
    switch (parsed.name) {
      case 'UID':
        uid = parsed.value.trim();
        break;
      case 'SUMMARY':
        summary = parsed.value;
        break;
      case 'DTSTART':
        dtstart = parseIcsDate(parsed.value, parsed.params);
        break;
      case 'DTEND':
        dtend = parseIcsDate(parsed.value, parsed.params);
        break;
      case 'LOCATION':
        location = parsed.value;
        break;
    }
  }
  flush();
  return events;
}

/** Load .ics files and return events overlapping the window [since, until). */
export async function fetchCalendarEvents(opts: CalendarAdapterOptions): Promise<CalendarEvent[]> {
  const { files, since, until } = opts;
  const sinceMs = Date.parse(since);
  const untilMs = until ? Date.parse(until) : Infinity;
  const events: CalendarEvent[] = [];
  for (const file of files) {
    const abs = path.resolve(file);
    const text = await fs.promises.readFile(abs, 'utf8');
    const source = path.basename(abs);
    for (const ev of parseIcs(text, source)) {
      const startMs = Date.parse(ev.start);
      const endMs = Date.parse(ev.end);
      if (Number.isNaN(startMs)) continue;
      const end = Number.isNaN(endMs) ? startMs : endMs;
      // Overlap: event starts before until and ends after since
      if (startMs < untilMs && end > sinceMs) events.push(ev);
    }
  }
  return events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
