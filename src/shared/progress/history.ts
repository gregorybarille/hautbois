// Practice history persisted in localStorage. Each finished round/attempt is
// stored as a session so we can chart accuracy over time, compute streaks,
// and surface daily goals.

export type ExerciseId = "score" | "ear" | "rhythm" | "review";

export interface Session {
  exercise: ExerciseId;
  at: number; // epoch ms
  correct: number;
  total: number;
}

const KEY = "hautbois-progress";
const MAX_SESSIONS = 10_000; // about 600 kB, years of practice
const CHART_SESSIONS = 500;

export function loadHistory(): Session[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const data: unknown = raw ? JSON.parse(raw) : [];
    // Skip anything damaged rather than crash every time the app opens.
    return Array.isArray(data)
      ? data.filter((s) => typeof s?.at === "number")
      : [];
  } catch {
    return [];
  }
}

// Log a session and return its timestamp. Passing that timestamp back as
// `replaceAt` updates the same session instead of adding one.
export function recordSession(
  exercise: ExerciseId,
  correct: number,
  total: number,
  replaceAt?: number,
): number | undefined {
  if (total <= 0) return undefined;
  const at = Date.now();
  try {
    const history = loadHistory().filter(
      (s) => s.exercise !== exercise || s.at !== replaceAt,
    );
    history.push({ exercise, at, correct, total });
    const trimmed = history.slice(-MAX_SESSIONS);
    window.localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota / private mode
  }
  return at;
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function sessionsToday(history: Session[]): number {
  const today = dayKey(Date.now());
  return history.filter((s) => dayKey(s.at) === today).length;
}

// Number of consecutive days (ending today or yesterday) with >=1 session.
// Walks calendar days via Date#setDate rather than fixed 24h steps, so DST
// transitions (23h/25h days) can't skip or double-count a day.
export function currentStreak(history: Session[]): number {
  if (history.length === 0) return 0;
  const days = new Set(history.map((s) => dayKey(s.at)));

  const cursor = new Date();
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  // Streak is only "live" if there was activity today or yesterday.
  if (!days.has(dayKey(cursor.getTime()))) return 0;

  let streak = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface ExerciseStats {
  count: number;
  lastAccuracy: number | null; // 0..100
  series: number[]; // accuracy of the latest sessions (chronological)
}

export function statsFor(
  history: Session[],
  exercise: ExerciseId,
): ExerciseStats {
  const sessions = history.filter((s) => s.exercise === exercise);
  const series = sessions.slice(-CHART_SESSIONS).map((s) => Math.round((s.correct / s.total) * 100));
  return {
    count: sessions.length,
    lastAccuracy: series.length ? series[series.length - 1] : null,
    series,
  };
}
