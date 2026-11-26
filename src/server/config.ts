// Config loading for the local web UI / CLI.
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface GitRepoConfig {
  path: string;
  name?: string;
}

export interface AppConfig {
  gitRepos: GitRepoConfig[];
  calendarFiles: string[];
  focusFiles: string[];
  dbPath: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  gitRepos: [],
  calendarFiles: [],
  focusFiles: [],
  dbPath: './weekly-review.db',
};

export function loadConfig(configPath?: string): AppConfig {
  const p = configPath ?? path.resolve(process.cwd(), 'weekly-review.config.json');
  if (!fs.existsSync(p)) return { ...DEFAULT_CONFIG };
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  return {
    gitRepos: Array.isArray(raw.gitRepos) ? raw.gitRepos : [],
    calendarFiles: Array.isArray(raw.calendarFiles) ? raw.calendarFiles : [],
    focusFiles: Array.isArray(raw.focusFiles) ? raw.focusFiles : [],
    dbPath: typeof raw.dbPath === 'string' ? raw.dbPath : DEFAULT_CONFIG.dbPath,
  };
}
