import { SITE_PROFILE } from "@/lib/siteConfig";

export interface DifficultyProgress {
  solved: number;
  total: number;
}

export interface LeetCodeProgressData {
  username: string;
  currentStreak: number;
  totalSolved: number;
  totalQuestions: number;
  easy: DifficultyProgress;
  medium: DifficultyProgress;
  hard: DifficultyProgress;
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
      }
    }
  }
`;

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
          };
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

    return {
      ok: true,
      data: {
        username: user.username,
        currentStreak: user.userCalendar?.streak ?? 0,
        totalSolved,
        totalQuestions,
        easy,
        medium,
        hard,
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
