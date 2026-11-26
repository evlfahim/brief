import * as vscode from 'vscode';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fetchGitCommits } from '../../src/core/adapters/git';
import { fetchCalendarEvents } from '../../src/core/adapters/calendar';
import { fetchFocusLogs } from '../../src/core/adapters/focus';
import { generateReview } from '../../src/core/review';
import { computeWeeklyStats, mergeSources } from '../../src/core/aggregate';

interface AppConfig {
  gitRepos: { path: string; name?: string }[];
  calendarFiles: string[];
  focusFiles: string[];
  dbPath: string;
}

function loadConfig(root: string): AppConfig {
  const p = path.join(root, 'weekly-review.config.json');
  if (!fs.existsSync(p)) return { gitRepos: [], calendarFiles: [], focusFiles: [], dbPath: './weekly-review.db' };
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  return {
    gitRepos: Array.isArray(raw.gitRepos) ? raw.gitRepos : [],
    calendarFiles: Array.isArray(raw.calendarFiles) ? raw.calendarFiles : [],
    focusFiles: Array.isArray(raw.focusFiles) ? raw.focusFiles : [],
    dbPath: typeof raw.dbPath === 'string' ? raw.dbPath : './weekly-review.db',
  };
}

function mondayOfThisWeek(): Date {
  const d = new Date();
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  d.setHours(0, 0, 0, 0);
  return d;
}

function fmt(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderMarkdown(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^### /.test(line)) out.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
    else if (/^## /.test(line)) out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
    else if (/^# /.test(line)) out.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
    else if (/^- /.test(line)) out.push(`<li>${escapeHtml(line.slice(2))}</li>`);
    else if (line.trim() === '') out.push('');
    else out.push(`<p>${escapeHtml(line)}</p>`);
  }
  return out.join('\n');
}

function webviewHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 24px 28px; max-width: 860px; line-height: 1.55; }
  h1 { font-size: 1.6em; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 8px; }
  h2 { font-size: 1.15em; margin-top: 1.4em; color: var(--vscode-textLink-foreground); }
  h3 { font-size: 1em; margin-top: 1.1em; }
  li { margin: 2px 0; }
  .stat { display: inline-block; background: var(--vscode-textCodeBlock-background); border: 1px solid var(--vscode-panel-border); border-radius: 6px; padding: 6px 12px; margin: 4px 6px 4px 0; font-size: 0.9em; }
  .muted { opacity: 0.7; font-size: 0.85em; }
</style></head><body>${body}</body></html>`;
}

async function buildReview(root: string): Promise<{ markdown: string; stats: ReturnType<typeof computeWeeklyStats>; weekStart: string; weekEnd: string }> {
  const config = loadConfig(root);
  const start = mondayOfThisWeek();
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const weekStart = fmt(start);
  const weekEnd = fmt(end);
  const since = new Date(start).toISOString();
  const until = new Date(start);
  until.setDate(until.getDate() + 7);
  const untilISO = until.toISOString();

  const commits = (await Promise.all(config.gitRepos.map((r) =>
    fetchGitCommits({ repoPath: path.resolve(root, r.path), since, until: untilISO, repoName: r.name }).catch(() => [])
  ))).flat();
  const events = await fetchCalendarEvents({ files: config.calendarFiles.map((f) => path.resolve(root, f)), since, until: untilISO }).catch(() => []);
  const focusLogs = await fetchFocusLogs({ files: config.focusFiles.map((f) => path.resolve(root, f)), since, until: untilISO }).catch(() => []);

  const data = mergeSources(commits, events, focusLogs);
  const stats = computeWeeklyStats(data, weekStart, weekEnd);
  const draft = generateReview(commits, events, focusLogs, weekStart, weekEnd);
  return { markdown: draft.markdown, stats, weekStart, weekEnd };
}

async function openPanel(context: vscode.ExtensionContext, title: string, body: string): Promise<void> {
  const panel = vscode.window.createWebviewPanel('weeklyReview', title, vscode.ViewColumn.One, { enableScripts: false });
  panel.webview.html = webviewHtml(title, body);
}

async function cmdGenerate(context: vscode.ExtensionContext): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) {
    vscode.window.showErrorMessage('Weekly Review: open a folder with a weekly-review.config.json first.');
    return;
  }
  try {
    const { markdown, stats, weekStart, weekEnd } = await buildReview(folder.uri.fsPath);
    const body = `<h1>Weekly Review</h1>
<p class="muted">${escapeHtml(weekStart)} → ${escapeHtml(weekEnd)}</p>
<div>
  <span class="stat">${stats.commits} commits</span>
  <span class="stat">${stats.focusMinutes} min focus</span>
  <span class="stat">${stats.meetingCount} meetings</span>
  <span class="stat">${stats.meetingMinutes} min meetings</span>
</div>
${renderMarkdown(markdown)}`;
    await openPanel(context, 'Weekly Review', body);
  } catch (err) {
    vscode.window.showErrorMessage(`Weekly Review: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function cmdOpen(context: vscode.ExtensionContext): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  const root = folder?.uri.fsPath ?? '';
  const body = `<h1>Weekly Review</h1>
<p>Local-first weekly review. Run <strong>Weekly Review: Generate</strong> to build this week's review from your git commits, calendar events and focus logs.</p>
<p class="muted">Config: ${escapeHtml(root ? path.join(root, 'weekly-review.config.json') : '(no folder open)')}</p>
<h2>Commands</h2>
<ul>
  <li><strong>Weekly Review: Generate</strong> — aggregate this week and render the draft in a webview</li>
  <li><strong>Weekly Review: Open</strong> — show this help panel</li>
</ul>`;
  await openPanel(context, 'Weekly Review', body);
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('weekly-review.generate', () => cmdGenerate(context)),
    vscode.commands.registerCommand('weekly-review.open', () => cmdOpen(context)),
  );
}

export function deactivate(): void {}
