import { useEffect, useMemo, useState, useCallback } from 'react';

interface WeekStats {
  weekStart: string;
  weekEnd: string;
  commits: number;
  focusMinutes: number;
  meetingCount: number;
  meetingMinutes: number;
  topRepos: { repo: string; count: number }[];
}

interface WeekData {
  weekStart: string;
  weekEnd: string;
  stats: WeekStats;
  commits: any[];
  events: any[];
  focusLogs: any[];
  markdown: string;
  generatedMarkdown: string;
  savedReview: any | null;
}

interface TrendDelta {
  commits: number | null;
  focusMinutes: number | null;
  meetingCount: number | null;
  meetingMinutes: number | null;
}

interface TrendPoint {
  weekStart: string;
  weekEnd: string;
  stats: WeekStats;
  deltas: TrendDelta;
}

function fmtDelta(v: number | null, unit: 'count' | 'minutes' = 'count'): string {
  if (v === null) return '—';
  if (v === 0) return '±0';
  if (unit === 'minutes') {
    const abs = Math.abs(v);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${v > 0 ? '+' : '-'}${h > 0 ? `${h}h ${m}m` : `${m}m`}`;
  }
  return `${v > 0 ? '+' : ''}${v}`;
}

function fmtHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function addWeeks(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n * 7);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function currentWeekStart(): string {
  const d = new Date();
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, init);
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { error: text }; }
  if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
  return data;
}

export default function App() {
  const [weekStart, setWeekStart] = useState(currentWeekStart());
  const [data, setData] = useState<WeekData | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async (ws: string) => {
    setLoading(true);
    setError(null);
    try {
      const [week, trendData] = await Promise.all([
        api(`/api/week?weekStart=${encodeURIComponent(ws)}`),
        api(`/api/trend?weekStart=${encodeURIComponent(ws)}&weeks=6`),
      ]);
      setData(week);
      setMarkdown(week.markdown);
      setTrend(trendData.series ?? []);
      setDirty(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(weekStart); }, [weekStart, load]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const week = await api('/api/week/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart }),
      });
      setData(week);
      setMarkdown(week.markdown);
      setDirty(false);
      const trendData = await api(`/api/trend?weekStart=${encodeURIComponent(weekStart)}&weeks=6`);
      setTrend(trendData.series ?? []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setGenerating(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart, markdown, status: 'draft' }),
      });
      setData((d) => (d ? { ...d, savedReview: res.savedReview } : d));
      setDirty(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Clipboard unavailable — use Export instead');
    }
  };

  const exportMarkdown = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-review-${weekStart}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stats = data?.stats;
  const maxCommits = Math.max(1, ...trend.map((t) => t.stats.commits));
  const maxFocus = Math.max(1, ...trend.map((t) => t.stats.focusMinutes));
  const maxMeetings = Math.max(1, ...trend.map((t) => t.stats.meetingCount));

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Weekly Review</h1>
          <p className="subtitle">Local-first · git + calendar + focus</p>
        </div>
        <div className="week-picker">
          <button onClick={() => setWeekStart(addWeeks(weekStart, -1))} aria-label="Previous week">‹</button>
          <input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
          <button onClick={() => setWeekStart(addWeeks(weekStart, 1))} aria-label="Next week">›</button>
          <button className="ghost" onClick={() => setWeekStart(currentWeekStart())}>This week</button>
        </div>
      </header>

      {error && <div className="banner error">{error}</div>}

      <section className="actions">
        <button className="primary" onClick={generate} disabled={generating}>
          {generating ? 'Generating…' : 'Generate review'}
        </button>
        <button onClick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save draft'}</button>
        <button onClick={copyMarkdown}>{copied ? 'Copied!' : 'Copy markdown'}</button>
        <button onClick={exportMarkdown}>Export .md</button>
      </section>

      {loading && <div className="muted">Loading…</div>}

      {stats && (
        <section className="stats-grid">
          <Stat label="Commits" value={String(stats.commits)} />
          <Stat label="Focus time" value={fmtHours(stats.focusMinutes)} />
          <Stat label="Meetings" value={String(stats.meetingCount)} sub={fmtHours(stats.meetingMinutes)} />
          <Stat label="Top repo" value={stats.topRepos[0]?.repo ?? '—'} sub={stats.topRepos[0] ? `${stats.topRepos[0].count} commits` : undefined} />
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Review editor</h2>
          <span className="muted">{data?.savedReview ? `Saved · ${data.savedReview.status}` : 'Not saved'}</span>
        </div>
        <textarea
          className="editor"
          value={markdown}
          onChange={(e) => { setMarkdown(e.target.value); setDirty(true); }}
          spellCheck={false}
        />
      </section>

      <section className="panel">
        <h2>Sources</h2>
        <div className="sources">
          <div>
            <h3>Commits ({data?.commits.length ?? 0})</h3>
            <ul>
              {(data?.commits ?? []).slice(0, 12).map((c: any) => (
                <li key={c.hash}><span className="mono">{c.hash?.slice(0, 7)}</span> {c.message} <span className="muted">· {c.repo} · {fmtDate(c.committedAt)}</span></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Events ({data?.events.length ?? 0})</h3>
            <ul>
              {(data?.events ?? []).slice(0, 12).map((e: any) => (
                <li key={e.uid}>{fmtDate(e.start)} — {e.title}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Focus ({data?.focusLogs.length ?? 0})</h3>
            <ul>
              {(data?.focusLogs ?? []).slice(0, 12).map((f: any, i: number) => (
                <li key={i}>{fmtDate(f.start)} · {f.task} <span className="muted">({fmtHours(f.durationMinutes)})</span></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Trend (last {trend.length} weeks)</h2>
        <div className="trend">
          {trend.map((t) => (
            <div className="trend-col" key={t.weekStart}>
              <div className="trend-deltas">
                <span className={`delta ${(t.deltas.commits ?? 0) >= 0 ? 'up' : 'down'}`} title="Commits vs prior week">{fmtDelta(t.deltas.commits)}</span>
                <span className={`delta ${(t.deltas.focusMinutes ?? 0) >= 0 ? 'up' : 'down'}`} title="Focus vs prior week">{fmtDelta(t.deltas.focusMinutes, 'minutes')}</span>
                <span className={`delta ${(t.deltas.meetingCount ?? 0) <= 0 ? 'up' : 'down'}`} title="Meetings vs prior week">{fmtDelta(t.deltas.meetingCount)}</span>
              </div>
              <div className="trend-bars">
                <div className="bar commits" style={{ height: `${(t.stats.commits / maxCommits) * 100}%` }} title={`${t.stats.commits} commits`} />
                <div className="bar focus" style={{ height: `${(t.stats.focusMinutes / maxFocus) * 100}%` }} title={`${fmtHours(t.stats.focusMinutes)} focus`} />
                <div className="bar meetings" style={{ height: `${(t.stats.meetingCount / maxMeetings) * 100}%` }} title={`${t.stats.meetingCount} meetings`} />
              </div>
              <div className="trend-label">{fmtDate(t.weekStart)}</div>
            </div>
          ))}
        </div>
        <div className="legend">
          <span><i className="dot commits" /> Commits</span>
          <span><i className="dot focus" /> Focus</span>
          <span><i className="dot meetings" /> Meetings</span>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}
