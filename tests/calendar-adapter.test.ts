import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseIcs, fetchCalendarEvents } from '../src/core/adapters/calendar';

const SAMPLE = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:evt-1
SUMMARY:Team standup
DTSTART:20261116T090000Z
DTEND:20261116T093000Z
LOCATION:Room 1
END:VEVENT
BEGIN:VEVENT
UID:evt-2
SUMMARY:Deep work
DTSTART;VALUE=DATE:20261117
DTEND;VALUE=DATE:20261118
END:VEVENT
BEGIN:VEVENT
UID:evt-3
SUMMARY:Long line that wraps
  across lines
DTSTART:20261118T100000Z
DTEND:20261118T110000Z
END:VEVENT
END:VCALENDAR
`;

describe('parseIcs', () => {
  it('parses events with uid, title, start/end', () => {
    const events = parseIcs(SAMPLE, 'test.ics');
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ uid: 'evt-1', title: 'Team standup', location: 'Room 1', source: 'test.ics' });
    expect(events[0].start).toBe('2026-11-16T09:00:00Z');
    expect(events[0].end).toBe('2026-11-16T09:30:00Z');
  });
  it('handles date-only events', () => {
    const events = parseIcs(SAMPLE, 'test.ics');
    expect(events[1].start).toBe('2026-11-17T00:00:00.000Z');
  });
  it('unfolds continuation lines', () => {
    const events = parseIcs(SAMPLE, 'test.ics');
    expect(events[2].title).toBe('Long line that wraps across lines');
  });
});

describe('fetchCalendarEvents', () => {
  let tmpDir: string;
  beforeAll(async () => {
    tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cal-test-'));
    await fs.promises.writeFile(path.join(tmpDir, 'a.ics'), SAMPLE);
  });
  afterAll(async () => {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  });

  it('filters events to the window', async () => {
    const events = await fetchCalendarEvents({
      files: [path.join(tmpDir, 'a.ics')],
      since: '2026-11-16T00:00:00Z',
      until: '2026-11-17T00:00:00Z',
    });
    expect(events.map(e => e.uid)).toEqual(['evt-1']);
  });

  it('returns all events when window covers all', async () => {
    const events = await fetchCalendarEvents({
      files: [path.join(tmpDir, 'a.ics')],
      since: '2026-11-01T00:00:00Z',
      until: '2026-12-01T00:00:00Z',
    });
    expect(events.length).toBe(3);
  });
});
