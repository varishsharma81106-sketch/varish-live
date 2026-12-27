export interface StreakDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export type ActivityTone = "empty" | "missed" | 1 | 2 | 3 | 4;

export const MISSED_WINDOW_DAYS = 30;

/**
 * Commit days use green levels 1-4 (dark to bright). Empty days in the last
 * 30 calendar days are muted red ("missed"); older empty days stay dark.
 * `daysFromEnd` is 0 for the newest day in the calendar.
 */
export function getActivityTone(
  day: Pick<StreakDay, "count" | "level">,
  daysFromEnd: number
): ActivityTone {
  if (day.count > 0) {
    return Math.min(4, Math.max(1, day.level)) as 1 | 2 | 3 | 4;
  }
  return daysFromEnd >= 0 && daysFromEnd < MISSED_WINDOW_DAYS
    ? "missed"
    : "empty";
}

export function computeGitHubStreaks(days: StreakDay[]): {
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
} {
  let longestStreak = 0;
  let running = 0;
  let activeDays = 0;

  for (const day of days) {
    if (day.count > 0) {
      activeDays += 1;
      running += 1;
      if (running > longestStreak) {
        longestStreak = running;
      }
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  if (days.length > 0) {
    let startIndex = days.length - 1;
    if (
      days[startIndex].count === 0 &&
      startIndex > 0 &&
      days[startIndex - 1].count > 0
    ) {
      startIndex -= 1;
    }

    for (let i = startIndex; i >= 0; i -= 1) {
      if (days[i].count > 0) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }

  return { currentStreak, longestStreak, activeDays };
}
