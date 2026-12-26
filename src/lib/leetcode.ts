import { SITE_PROFILE } from "@/lib/siteConfig";

export interface DifficultyProgress {
  solved: number;
  total: number;
}

export interface ActivityCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface RecentSubmission {
  id: string;
  title: string;
  titleSlug: string;
  url: string;
  submittedAt: string;
}

export interface LeetCodeProgressData {
  username: string;
  currentStreak: number;
  activeDays: number;
  totalSolved: number;
  totalQuestions: number;
  easy: DifficultyProgress;
  medium: DifficultyProgress;
  hard: DifficultyProgress;
  weeks: ActivityCell[][];
  recentSubmissions: RecentSubmission[];
}

export type LeetCodeResult =
  | { ok: true; data: LeetCodeProgressData }
  | { ok: false; error: string };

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
        totalActiveDays
        submissionCalendar
      }
    }
    recentAcSubmissionList(username: $username, limit: 15) {
      id
      title
      titleSlug
      timestamp
    }
  }
`;

function levelFromCount(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  if (count <= 7) return 3;
  return 4;
}

function buildYearGridFromCalendar(submissionCalendarRaw: string | null | undefined): ActivityCell[][] {
  let countsByDayKey: Record<string, number> = {};

  if (submissionCalendarRaw) {
    try {
      const parsed = JSON.parse(submissionCalendarRaw) as Record<string, number>;
      for (const [epochSecStr, count] of Object.entries(parsed)) {
        const sec = Number(epochSecStr);
        if (!Number.isFinite(sec)) continue;
        const isoDate = new Date(sec * 1000).toISOString().slice(0, 10);
        countsByDayKey[isoDate] = (countsByDayKey[isoDate] ?? 0) + Number(count || 0);
      }
    } catch {
      countsByDayKey = {};
    }
  }

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const start = new Date(todayUtc);
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());

  const weeks: ActivityCell[][] = [];
  let currentWeek: ActivityCell[] = [];
  const cursor = new Date(start);

  while (cursor <= todayUtc) {
    const dateKey = cursor.toISOString().slice(0, 10);
    const count = countsByDayKey[dateKey] ?? 0;
    currentWeek.push({
      date: dateKey,
      count,
      level: levelFromCount(count),
    });

    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  if (currentWeek.length > 0) {
    weeks.push(currentWeek);
  }

  return weeks;
}

export async function fetchLeetCodeProgress(): Promise<LeetCodeResult> {
  try {
    const response = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com",
        Origin: "https://leetcode.com",
        "User-Agent": "Mozilla/5.0 (compatible; varish-sharma-portfolio/1.0)",
      },
      body: JSON.stringify({
        query: LEETCODE_QUERY,
        variables: { username: SITE_PROFILE.leetcodeUsername },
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
            totalActiveDays?: number;
            submissionCalendar?: string;
          };
        } | null;
        recentAcSubmissionList?: Array<{
          id: string;
          title: string;
          titleSlug: string;
          timestamp: string;
        }>;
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
        error: `LeetCode user "${SITE_PROFILE.leetcodeUsername}" was not found.`,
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

    const recentSubmissions: RecentSubmission[] = (
      json.data?.recentAcSubmissionList ?? []
    ).map((item) => {
      const epochSec = Number(item.timestamp);
      const submittedAt = Number.isFinite(epochSec)
        ? new Date(epochSec * 1000).toISOString()
        : new Date().toISOString();

      return {
        id: item.id,
        title: item.title,
        titleSlug: item.titleSlug,
        url: `https://leetcode.com/problems/${encodeURIComponent(item.titleSlug)}/`,
        submittedAt,
      };
    });

    return {
      ok: true,
      data: {
        username: user.username,
        currentStreak: user.userCalendar?.streak ?? 0,
        activeDays: user.userCalendar?.totalActiveDays ?? 0,
        totalSolved,
        totalQuestions,
        easy,
        medium,
        hard,
        weeks: buildYearGridFromCalendar(user.userCalendar?.submissionCalendar),
        recentSubmissions,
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
