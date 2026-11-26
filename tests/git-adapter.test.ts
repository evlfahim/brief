import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { simpleGit } from 'simple-git';
import { parseGitLog, fetchGitCommits } from '../src/core/adapters/git';

describe('parseGitLog', () => {
  it('parses raw git log output into commits', () => {
    const raw = 'abc123\x1fAlice\x1ffeat: add thing\x1f2026-11-20T10:00:00+00:00\x1edef456\x1fBob\x1ffix: bug\x1f2026-11-21T11:00:00+00:00\x1e';
    const commits = parseGitLog(raw, 'myrepo');
    expect(commits).toHaveLength(2);
    expect(commits[0]).toMatchObject({ hash: 'abc123', author: 'Alice', message: 'feat: add thing', repo: 'myrepo' });
    expect(commits[1].hash).toBe('def456');
  });

  it('skips empty records', () => {
    expect(parseGitLog('\x1e\x1e', 'r')).toEqual([]);
  });
});

describe('fetchGitCommits', () => {
  let dir: string;
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'wr-git-'));
    const git = simpleGit(dir);
    await git.init();
    await git.addConfig('user.name', 'Tester');
    await git.addConfig('user.email', 'tester@example.com');
    writeFileSync(path.join(dir, 'a.txt'), 'one');
    await git.add('.');
    await git.commit('feat: initial');
    writeFileSync(path.join(dir, 'a.txt'), 'two');
    await git.add('.');
    await git.commit('fix: second');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('fetches commits within the window', async () => {
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const commits = await fetchGitCommits({ repoPath: dir, since });
    expect(commits.length).toBe(2);
    expect(commits[0].repo).toBe(path.basename(dir));
    expect(commits.every((c) => c.hash.length === 40)).toBe(true);
  });

  it('returns empty for a window in the future', async () => {
    const since = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const commits = await fetchGitCommits({ repoPath: dir, since });
    expect(commits).toEqual([]);
  });

  it('throws for a non-repo path', async () => {
    await expect(fetchGitCommits({ repoPath: dir + '/nope', since: '2020-01-01' })).rejects.toThrow();
  });
});
