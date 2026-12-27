import {
  buildLeetCodeCalendar,
  getUtcDateKey,
  type LeetCodeCalendarResult,
} from "./leetcodeCalendar.ts";
import { SITE_PROFILE } from "./siteConfig.ts";
import type { StreakDay } from "./streaks.ts";

export interface DifficultyProgress {
  /** Solved count for one difficulty, from `acSubmissionNum`. */
  solved: number;
  /** Total questions for that difficulty, from `allQuestionsCount`. */
  total: number;
}

export interface LeetCodeProgressData {
  username: string;
  currentStreak: number;
  totalSolved: number;
  totalQuestions: number;
  /** Per-difficulty counts, all parsed from the real API response. */
  easy: DifficultyProgress;
  medium: DifficultyProgress;
  hard: DifficultyProgress;
  /** Continuous submission calendar weeks (Sunday..Saturday columns). */
  weeks: StreakDay[][];
  /** Honest error message when the submission calendar cannot be read. */
  calendarError: string | null;
}

export type LeetCodeResult =
  | { ok: true; data: LeetCodeProgressData }
  | { ok: false; error: string };

export interface FetchLeetCodeOptions {
  fetchImpl?: typeof fetch;
  username?: string;
  /** Overrides today's UTC date (YYYY-MM-DD) for deterministic tests. */
  today?: string;
}

const LEETCODE_QUERY = `
  query getUserProgress($username: String!) {
    allQuestionsCount {
      difficulty
      count
    }
    matchedUser(username: $username) {
      username
      submitStatsGlobal {
        acSubmissionNum {
          difficulty
          count
        }
      }
      userCalendar {
        streak
        submissionCalendar
      }
    }
  }
`;

export async function fetchLeetCodeProgress(
  options: FetchLeetCodeOptions = {}
): Promise<LeetCodeResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const username = options.username ?? SITE_PROFILE.leetcodeUsername;
  const today = options.today ?? getUtcDateKey();

  try {
    const response = await fetchImpl("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com",
        Origin: "https://leetcode.com",
        "User-Agent": "Mozilla/5.0 (compatible; varish-sharma-portfolio/1.0)",
      },
      body: JSON.stringify({
        query: LEETCODE_QUERY,
        variables: { username },
      }),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `LeetCode returned status ${response.status}. Try again later.`,
      };
    }

    const json = (await response.json()) as {
      data?: {
        allQuestionsCount?: Array<{ difficulty: string; count: number }>;
        matchedUser?: {
          username: string;
          submitStatsGlobal?: {
            acSubmissionNum?: Array<{ difficulty: string; count: number }>;
          };
          userCalendar?: {
            streak?: number;
            submissionCalendar?: string;
          } | null;
        } | null;
      };
      errors?: Array<{ message: string }>;
    };

    if (json.errors && json.errors.length > 0) {
      return {
        ok: false,
        error: json.errors[0].message || "LeetCode GraphQL returned an error.",
      };
    }

    const user = json.data?.matchedUser;
    if (!user) {
      return {
        ok: false,
        error: `LeetCode user "${username}" was not found.`,
      };
    }

    const totalMap = new Map<string, number>();
    for (const item of json.data?.allQuestionsCount ?? []) {
      totalMap.set(item.difficulty, item.count);
    }

    const solvedMap = new Map<string, number>();
    for (const item of user.submitStatsGlobal?.acSubmissionNum ?? []) {
      solvedMap.set(item.difficulty, item.count);
    }

    const easy: DifficultyProgress = {
      solved: solvedMap.get("Easy") ?? 0,
      total: totalMap.get("Easy") ?? 0,
    };
    const medium: DifficultyProgress = {
      solved: solvedMap.get("Medium") ?? 0,
      total: totalMap.get("Medium") ?? 0,
    };
    const hard: DifficultyProgress = {
      solved: solvedMap.get("Hard") ?? 0,
      total: totalMap.get("Hard") ?? 0,
    };

    const totalSolved =
      solvedMap.get("All") ?? easy.solved + medium.solved + hard.solved;
    const totalQuestions =
      totalMap.get("All") ?? easy.total + medium.total + hard.total;

    const rawStreak = Number(user.userCalendar?.streak ?? 0);
    const currentStreak =
      Number.isFinite(rawStreak) && rawStreak > 0 ? Math.floor(rawStreak) : 0;

    const calendar: LeetCodeCalendarResult = buildLeetCodeCalendar(
      user.userCalendar?.submissionCalendar,
      today
    );

    return {
      ok: true,
      data: {
        username: user.username,
        currentStreak,
        totalSolved,
        totalQuestions,
        easy,
        medium,
        hard,
        weeks: calendar.weeks,
        calendarError: calendar.error,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not reach LeetCode: ${err.message}`
          : "Could not reach LeetCode.",
    };
  }
}
