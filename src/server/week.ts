// Week-window helpers (Monday-start weeks).

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfWeek(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (out.getDay() + 6) % 7; // Monday = 0
  out.setDate(out.getDate() - dow);
  return out;
}

export function endOfWeek(d: Date): Date {
  const start = startOfWeek(d);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return end;
}

export function addWeeks(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n * 7);
  return out;
}

export interface WeekWindow {
  weekStart: string; // YYYY-MM-DD (Monday)
  weekEnd: string; // YYYY-MM-DD (Sunday)
  since: string; // ISO datetime (Monday 00:00 local)
  until: string; // ISO datetime (next Monday 00:00 local)
}

export function weekWindow(weekStartISO: string): WeekWindow {
  const start = new Date(weekStartISO + 'T00:00:00');
  if (Number.isNaN(start.getTime())) throw new Error(`Invalid weekStart: ${weekStartISO}`);
  const monday = startOfWeek(start);
  const sunday = endOfWeek(monday);
  const nextMonday = new Date(monday);
  nextMonday.setDate(nextMonday.getDate() + 7);
  return {
    weekStart: toISODate(monday),
    weekEnd: toISODate(sunday),
    since: monday.toISOString(),
    until: nextMonday.toISOString(),
  };
}

export function currentWeekStart(): string {
  return toISODate(startOfWeek(new Date()));
}
