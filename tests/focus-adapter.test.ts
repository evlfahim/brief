import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseFocusLogJson, parseFocusLogMarkdown, fetchFocusLogs } from '../src/core/adapters/focus';

describe('parseFocusLogJson', () => {
  it('parses an array of entries', () => {
    const text = JSON.stringify([
      { start: '2026-11-20T09:00:00Z', end: '2026-11-20T10:30:00Z', task: 'Deep work' },
      { start: '2026-11-21T14:00:00Z', end: '2026-11-21T15:00:00Z', task: 'Review', durationMinutes: 60 },
    ]);
    const entries = parseFocusLogJson(text, 'f.json');
    expect(entries).toHaveLength(2);
    expect(entries[0].durationMinutes).toBe(90);
    expect(entries[0].task).toBe('Deep work');
    expect(entries[1].durationMinutes).toBe(60);
  });

  it('parses wrapped objects and skips invalid entries', () => {
    const text = JSON.stringify({ entries: [{ start: '2026-11-20T09:00:00Z', end: '2026-11-20T10:00:00Z', task: 'A' }, { start: 'bad', end: 'also-bad' }] });
    const entries = parseFocusLogJson(text, 'f.json');
    expect(entries).toHaveLength(1);
    expect(entries[0].task).toBe('A');
  });
});

describe('parseFocusLogMarkdown', () => {
  it('parses bullet lines with time ranges', () => {
    const text = [
      '# Focus',
      '- 2026-11-20 09:00 - 10:30 | Deep work',
      '- 2026-11-21 14:00 - 15:00 | Review (60 min)',
      'not a focus line',
    ].join('\n');
    const entries = parseFocusLogMarkdown(text, 'f.md');
    expect(entries).toHaveLength(2);
    expect(entries[0].task).toBe('Deep work');
    expect(entries[0].durationMinutes).toBe(90);
    expect(entries[1].task).toBe('Review');
    expect(entries[1].durationMinutes).toBe(60);
  });
});

describe('fetchFocusLogs', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-test-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it('loads JSON and markdown files, filters to window, sorts by start', async () => {
    const jsonFile = path.join(dir, 'a.json');
    const mdFile = path.join(dir, 'b.md');
    fs.writeFileSync(jsonFile, JSON.stringify([
      { start: '2026-11-20T09:00:00Z', end: '2026-11-20T10:00:00Z', task: 'in-window' },
      { start: '2026-10-01T09:00:00Z', end: '2026-10-01T10:00:00Z', task: 'out-of-window' },
    ]));
    fs.writeFileSync(mdFile, '- 2026-11-22 08:00 - 09:30 | Morning run\n');
    const entries = await fetchFocusLogs({
      files: [jsonFile, mdFile],
      since: '2026-11-16T00:00:00Z',
      until: '2026-11-23T00:00:00Z',
    });
    expect(entries).toHaveLength(2);
    expect(entries[0].task).toBe('in-window');
    expect(entries[1].task).toBe('Morning run');
  });
});
