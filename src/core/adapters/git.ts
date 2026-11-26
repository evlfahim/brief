import { simpleGit } from 'simple-git';
import * as path from 'node:path';
import type { Commit } from '../types';

export interface GitAdapterOptions {
  repoPath: string;
  since: string; // ISO date/datetime
  until?: string; // ISO date/datetime (exclusive-ish)
  repoName?: string;
}

const FIELD_SEP = '\x1f';
const RECORD_SEP = '\x1e';

/** Parse raw `git log` output into structured commits. Exported for testing. */
export function parseGitLog(raw: string, repo: string): Commit[] {
  const commits: Commit[] = [];
  for (const record of raw.split(RECORD_SEP)) {
    const trimmed = record.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(FIELD_SEP);
    if (parts.length < 4) continue;
    const [hash, author, message, committedAt] = parts;
    if (!hash) continue;
    commits.push({ hash: hash.trim(), author: author.trim(), message: message.trim(), repo, committedAt: committedAt.trim() });
  }
  return commits;
}

/** Fetch commits from a local git repo for the window [since, until). */
export async function fetchGitCommits(opts: GitAdapterOptions): Promise<Commit[]> {
  const { repoPath, since, until } = opts;
  const repo = opts.repoName ?? path.basename(repoPath.replace(/[/\\]+$/, ''));
  const git = simpleGit(repoPath);

  const isRepo = await git.checkIsRepo().catch(() => false);
  if (!isRepo) throw new Error(`Not a git repository: ${repoPath}`);

  const args = ['log', `--since=${since}`];
  if (until) args.push(`--until=${until}`);
  args.push(`--pretty=format:%H${FIELD_SEP}%an${FIELD_SEP}%s${FIELD_SEP}%cI${RECORD_SEP}`);

  const raw = await git.raw(args);
  return parseGitLog(raw, repo);
}
