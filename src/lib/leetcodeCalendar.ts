import type { StreakDay } from "./streaks.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_UNIX_SECONDS = 4102444800; // 2100-01-01T00:00:00Z
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const CALENDAR_UNAVAILABLE_MESSAGE =
  "LeetCode submission calendar is unavailable right now.";

export interface LeetCodeCalendarResult {
  weeks: StreakDay[][];
  error: string | null;
}

export function getUtcDateKey(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

function parseUtcDateKey(value: string): Date | null {
  if (!DATE_KEY_PATTERN.test(value)) {
    return null;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  if (parsed.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return parsed;
}

/**
 * LeetCode returns `userCalendar.submissionCalendar` as a JSON string mapping
 * UTC midnight unix timestamps (seconds) to submission counts. Returns null if
 * the payload cannot be trusted, so callers can show an honest error state.
 */
export function parseSubmissionCalendar(
  raw: unknown
): Map<string, number> | null {
  let source: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    try {
      source = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return null;
  }

  const counts = new Map<string, number>();
  for (const [key, value] of Object.entries(
    source as Record<string, unknown>
  )) {
    if (!/^\d{1,12}$/.test(key)) {
      return null;
    }
    const seconds = Number(key);
    const count = Number(value);
    if (
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      seconds > MAX_UNIX_SECONDS ||
      !Number.isFinite(count) ||
      count < 0
    ) {
      return null;
    }
    const wholeCount = Math.floor(count);
    if (wholeCount === 0) {
      continue;
    }
    const date = new Date(seconds * 1000).toISOString().slice(0, 10);
    counts.set(date, (counts.get(date) ?? 0) + wholeCount);
  }
  return counts;
}

function buildLevelAssigner(
  counts: number[]
): (count: number) => 0 | 1 | 2 | 3 | 4 {
  const positive = counts.filter((count) => count > 0).sort((a, b) => a - b);
  if (positive.length === 0) {
    return () => 0;
  }
  const min = positive[0];
  const max = positive[positive.length - 1];
  if (min === max) {
    return (count) => (count > 0 ? 4 : 0);
  }
  const quantile = (fraction: number) =>
    positive[Math.floor((positive.length - 1) * fraction)];
  const q1 = quantile(0.25);
  const q2 = quantile(0.5);
  const q3 = quantile(0.75);

  return (count) => {
    if (count <= 0) {
      return 0;
    }
    if (count <= q1) {
      return 1;
    }
    if (count <= q2) {
      return 2;
    }
    if (count <= q3) {
      return 3;
    }
    return 4;
  };
}

/**
 * Builds a continuous GitHub-style calendar (columns are Sunday..Saturday
 * weeks ending with today) from LeetCode's real submission calendar. Empty
 * days are kept with zero counts; no data is invented.
 */
export function buildLeetCodeCalendar(
  rawSubmissionCalendar: unknown,
  todayKey: string = getUtcDateKey()
): LeetCodeCalendarResult {
  const today = parseUtcDateKey(todayKey);
  if (!today) {
    return { weeks: [], error: CALENDAR_UNAVAILABLE_MESSAGE };
  }
  const counts = parseSubmissionCalendar(rawSubmissionCalendar);
  if (!counts) {
    return { weeks: [], error: CALENDAR_UNAVAILABLE_MESSAGE };
  }

  // Start on the Sunday on/before 364 days ago so every column is a full
  // Sunday..Saturday week (matching GitHub's calendar shape).
  const candidateStart = new Date(today.getTime() - 364 * DAY_MS);
  const start = new Date(
    candidateStart.getTime() - candidateStart.getUTCDay() * DAY_MS
  );

  const dates: string[] = [];
  for (let time = start.getTime(); time <= today.getTime(); time += DAY_MS) {
    dates.push(new Date(time).toISOString().slice(0, 10));
  }

  const dayCounts = dates.map((date) => counts.get(date) ?? 0);
  const levelFor = buildLevelAssigner(dayCounts);
  const days: StreakDay[] = dates.map((date, index) => ({
    date,
    count: dayCounts[index],
    level: levelFor(dayCounts[index]),
  }));

  const weeks: StreakDay[][] = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }
  return { weeks, error: null };
}
