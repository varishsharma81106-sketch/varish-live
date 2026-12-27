import { SITE_PROFILE } from "./siteConfig.ts";
import { computeGitHubStreaks, type StreakDay } from "./streaks.ts";

export type GitHubDay = StreakDay;

export interface GitHubRepo {
  id: string;
  name: string;
  description: string | null;
  url: string;
  updatedAt: string;
  language: string | null;
}

export interface GitHubProgressData {
  username: string;
  totalContributions: number;
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
  totalDays: number;
  weeks: GitHubDay[][];
  repositories: GitHubRepo[];
}

export type GitHubResult =
  | { ok: true; data: GitHubProgressData }
  | { ok: false; error: string };

export interface FetchGitHubOptions {
  /** Overrides process.env.GITHUB_TOKEN (pass null/empty to simulate a missing token). */
  token?: string | null;
  fetchImpl?: typeof fetch;
  username?: string;
}

const LEVEL_MAP: Record<string, 0 | 1 | 2 | 3 | 4> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const GITHUB_QUERY = `
  query ($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 12
        privacy: PUBLIC
        ownerAffiliations: OWNER
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        nodes {
          id
          name
          description
          url
          updatedAt
          primaryLanguage {
            name
          }
        }
      }
    }
  }
`;

export async function fetchGitHubProgress(
  options: FetchGitHubOptions = {}
): Promise<GitHubResult> {
  const token =
    options.token === undefined
      ? process.env.GITHUB_TOKEN?.trim()
      : options.token?.trim();
  if (!token) {
    return {
      ok: false,
      error:
        "GitHub contributions are unavailable: GITHUB_TOKEN is not configured on the server.",
    };
  }

  const username = options.username ?? SITE_PROFILE.githubUsername;
  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const response = await fetchImpl("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "varish-sharma-portfolio",
      },
      body: JSON.stringify({
        query: GITHUB_QUERY,
        variables: { login: username },
      }),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `GitHub API returned status ${response.status}. Check that GITHUB_TOKEN is valid.`,
      };
    }

    const json = (await response.json()) as {
      data?: {
        user?: {
          contributionsCollection?: {
            contributionCalendar?: {
              totalContributions: number;
              weeks: Array<{
                contributionDays: Array<{
                  date: string;
                  contributionCount: number;
                  contributionLevel: string;
                }>;
              }>;
            };
          };
          repositories?: {
            nodes?: Array<{
              id: string;
              name: string;
              description: string | null;
              url: string;
              updatedAt: string;
              primaryLanguage?: { name: string } | null;
            } | null>;
          };
        };
      };
      errors?: Array<{ message: string }>;
    };

    if (json.errors && json.errors.length > 0) {
      return {
        ok: false,
        error: json.errors[0].message || "GitHub GraphQL query returned an error.",
      };
    }

    const user = json.data?.user;
    const calendar = user?.contributionsCollection?.contributionCalendar;
    if (!user || !calendar || !Array.isArray(calendar.weeks)) {
      return {
        ok: false,
        error: `GitHub user "${username}" was not found or returned incomplete data.`,
      };
    }

    if (
      calendar.weeks.some(
        (week) => !week || !Array.isArray(week.contributionDays)
      )
    ) {
      return {
        ok: false,
        error: "GitHub returned an incomplete contribution calendar.",
      };
    }

    const weeks: GitHubDay[][] = calendar.weeks.map((week) =>
      week.contributionDays.map((day) => ({
        date: day.date,
        count: day.contributionCount,
        level: LEVEL_MAP[day.contributionLevel] ?? 0,
      }))
    );

    const flatDays = weeks.flat();
    const { currentStreak, longestStreak, activeDays } =
      computeGitHubStreaks(flatDays);

    const repositories: GitHubRepo[] = (user.repositories?.nodes ?? [])
      .filter((repo): repo is NonNullable<typeof repo> => repo !== null)
      .map((repo) => ({
        id: repo.id,
        name: repo.name,
        description: repo.description,
        url: repo.url,
        updatedAt: repo.updatedAt,
        language: repo.primaryLanguage?.name ?? null,
      }));

    return {
      ok: true,
      data: {
        username,
        totalContributions: Number(calendar.totalContributions),
        currentStreak,
        longestStreak,
        activeDays,
        totalDays: flatDays.length,
        weeks,
        repositories,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not reach GitHub: ${err.message}`
          : "Could not reach GitHub API.",
    };
  }
}
